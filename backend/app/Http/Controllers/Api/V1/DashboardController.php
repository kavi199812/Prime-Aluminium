<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\Money;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Company-wide financials. Gate 'view-financial-dashboard' => owner & accountant only; estimator gets 403.
 * Supports optional ?from=YYYY-MM-DD&to=YYYY-MM-DD filtering across sales, collections, expenses, and net profit.
 */
class DashboardController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        Gate::authorize('view-financial-dashboard');

        $validated = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
        ]);

        $from = $validated['from'] ?? null;
        $to = $validated['to'] ?? null;

        $totalSales = Money::norm(
            DB::table('invoices')
                ->whereNull('deleted_at')
                ->where('status', '!=', 'void')
                ->when($from, fn ($q) => $q->whereDate('issue_date', '>=', $from))
                ->when($to, fn ($q) => $q->whereDate('issue_date', '<=', $to))
                ->selectRaw('SUM(total_amount - discount_amount) AS net_sales')
                ->value('net_sales')
        );

        $allTimeRevenue = Money::norm(
            DB::table('payments')
                ->whereNull('deleted_at')
                ->where('status', 'valid')
                ->sum('amount')
        );

        $revenue = Money::norm(
            DB::table('payments')
                ->whereNull('deleted_at')
                ->where('status', 'valid')
                ->when($from, fn ($q) => $q->whereDate('payment_date', '>=', $from))
                ->when($to, fn ($q) => $q->whereDate('payment_date', '<=', $to))
                ->sum('amount')
        );

        $expQuery = fn () => DB::table('expenses')
            ->whereNull('deleted_at')
            ->where('status', 'valid')
            ->when($from, fn ($q) => $q->whereDate('expense_date', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('expense_date', '<=', $to));

        $expenses = Money::norm($expQuery()->sum('amount'));
        $salariesTotal = Money::norm($expQuery()->where('category', 'salary')->sum('amount'));
        $projectExpensesTotal = Money::norm($expQuery()->whereNotNull('project_id')->sum('amount'));
        $overheadExpensesTotal = Money::norm($expQuery()->whereNull('project_id')->where('category', '!=', 'salary')->sum('amount'));

        $catRows = $expQuery()
            ->groupBy('category')
            ->selectRaw('category, COUNT(*) AS cnt, SUM(amount) AS total')
            ->orderByDesc('total')
            ->get();

        $expensesByCategory = [];
        foreach ($catRows as $r) {
            $expensesByCategory[] = [
                'category' => $r->category,
                'count' => (int) $r->cnt,
                'total' => Money::norm($r->total),
            ];
        }

        $monthStart = now()->startOfMonth()->toDateString();
        $monthEnd = now()->endOfMonth()->toDateString();
        $collectedThisMonth = Money::norm(
            DB::table('payments')
                ->whereNull('deleted_at')
                ->where('status', 'valid')
                ->whereBetween('payment_date', [$monthStart, $monthEnd])
                ->sum('amount')
        );

        $activeProjectsCount = DB::table('projects')
            ->whereNull('deleted_at')
            ->whereIn('status', ['quoted', 'confirmed', 'in_progress'])
            ->count();

        // Client-level receivables: ALWAYS all currently open (unpaid/partial) invoices — overdue debt never disappears when viewing "This Month".
        $clientRows = DB::table('invoices')
            ->join('projects', 'projects.id', '=', 'invoices.project_id')
            ->join('customers', 'customers.id', '=', 'projects.customer_id')
            ->whereNull('invoices.deleted_at')
            ->whereIn('invoices.status', ['unpaid', 'partial'])
            ->groupBy('customers.id', 'customers.name')
            ->selectRaw('customers.id AS customer_id, customers.name AS customer_name, COUNT(invoices.id) AS invoice_count, SUM(invoices.total_amount - invoices.discount_amount - invoices.paid_amount) AS pending')
            ->orderByDesc('pending')
            ->get();

        $totalPending = '0.00';
        $byClient = [];
        foreach ($clientRows as $r) {
            $pending = Money::norm($r->pending);
            $totalPending = bcadd($totalPending, $pending, 2);
            $byClient[] = [
                'customer_id' => (int) $r->customer_id,
                'customer_name' => $r->customer_name,
                'invoice_count' => (int) $r->invoice_count,
                'pending' => $pending,
            ];
        }

        // Project-level Accounts Receivable breakdown (with last valid payment date)
        $lastPayments = DB::table('payments')
            ->whereNull('deleted_at')
            ->where('status', 'valid')
            ->groupBy('project_id')
            ->selectRaw('project_id, MAX(payment_date) AS last_payment_date');

        $projectReceivableRows = DB::table('invoices')
            ->join('projects', 'projects.id', '=', 'invoices.project_id')
            ->join('customers', 'customers.id', '=', 'projects.customer_id')
            ->leftJoinSub($lastPayments, 'lp', 'lp.project_id', '=', 'projects.id')
            ->whereNull('invoices.deleted_at')
            ->whereNull('projects.deleted_at')
            ->whereIn('invoices.status', ['unpaid', 'partial'])
            ->groupBy('projects.id', 'projects.project_code', 'projects.title', 'customers.id', 'customers.name', 'lp.last_payment_date')
            ->selectRaw('projects.id AS project_id, projects.project_code, projects.title AS project_title, customers.id AS customer_id, customers.name AS customer_name, COUNT(invoices.id) AS invoice_count, SUM(invoices.total_amount - invoices.discount_amount - invoices.paid_amount) AS pending, lp.last_payment_date')
            ->orderByDesc('pending')
            ->get();

        $byProject = [];
        foreach ($projectReceivableRows as $r) {
            $byProject[] = [
                'project_id' => (int) $r->project_id,
                'project_code' => $r->project_code,
                'project_title' => $r->project_title,
                'customer_id' => (int) $r->customer_id,
                'customer_name' => $r->customer_name,
                'invoice_count' => (int) $r->invoice_count,
                'pending' => Money::norm($r->pending),
                'last_payment_date' => $r->last_payment_date,
            ];
        }

        // Project Profitability Overview: ALWAYS cumulative lifetime expenses & payments vs lifetime contract budget
        // so margin % and collected % are mathematically accurate regardless of the period date filter.
        $expSub = DB::table('expenses')
            ->whereNull('deleted_at')
            ->where('status', 'valid')
            ->whereNotNull('project_id')
            ->groupBy('project_id')
            ->selectRaw('project_id, SUM(amount) AS total_expenses');

        $paySub = DB::table('payments')
            ->whereNull('deleted_at')
            ->where('status', 'valid')
            ->groupBy('project_id')
            ->selectRaw('project_id, SUM(amount) AS paid_amount');

        $discSub = DB::table('invoices')
            ->whereNull('deleted_at')
            ->where('status', '!=', 'void')
            ->groupBy('project_id')
            ->selectRaw('project_id, SUM(discount_amount) AS total_discount');

        $profitRows = DB::table('projects')
            ->join('customers', 'customers.id', '=', 'projects.customer_id')
            ->leftJoinSub($expSub, 'e', 'e.project_id', '=', 'projects.id')
            ->leftJoinSub($paySub, 'p', 'p.project_id', '=', 'projects.id')
            ->leftJoinSub($discSub, 'd', 'd.project_id', '=', 'projects.id')
            ->whereNull('projects.deleted_at')
            ->where('projects.status', '!=', 'cancelled')
            ->selectRaw('projects.id AS project_id, projects.project_code, projects.title, projects.status, projects.total_value, customers.name AS customer_name, COALESCE(e.total_expenses, 0) AS total_expenses, COALESCE(p.paid_amount, 0) AS paid_amount, COALESCE(d.total_discount, 0) AS total_discount')
            ->orderByDesc('projects.id')
            ->limit(50)
            ->get();

        $profitability = [];
        foreach ($profitRows as $r) {
            $budget = bcsub(Money::norm($r->total_value), Money::norm($r->total_discount), 2);
            $actualExpenses = Money::norm($r->total_expenses);
            $paid = Money::norm($r->paid_amount);
            $net = bcsub($budget, $actualExpenses, 2);
            $margin = bccomp($budget, '0', 2) > 0
                ? bcdiv(bcmul($net, '100', 4), $budget, 1)
                : null;

            $profitability[] = [
                'project_id' => (int) $r->project_id,
                'project_code' => $r->project_code,
                'title' => $r->title,
                'customer_name' => $r->customer_name,
                'status' => $r->status,
                'budget' => $budget,
                'total_expenses' => $actualExpenses,
                'paid_amount' => $paid,
                'net_profit' => $net,
                'margin_percent' => $margin,
            ];
        }

        return response()->json(['data' => [
            'currency' => 'LKR',
            'filter' => ['from' => $from, 'to' => $to],
            'total_sales' => $totalSales,
            'collected_this_month' => $collectedThisMonth,
            'active_projects_count' => $activeProjectsCount,
            'overall_receivables' => [
                'total_pending' => $totalPending,
                'by_client' => $byClient,
                'by_project' => $byProject,
            ],
            'total_revenue' => $revenue,
            'all_time_revenue' => $allTimeRevenue,
            'total_expenses' => $expenses,
            'expenses_breakdown' => [
                'salaries' => $salariesTotal,
                'project_costs' => $projectExpensesTotal,
                'company_overhead' => $overheadExpensesTotal,
                'by_category' => $expensesByCategory,
            ],
            'net_profit' => bcsub($revenue, $expenses, 2),
            'project_profitability' => $profitability,
        ]]);
    }
}
