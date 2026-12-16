<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\Money;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Company-wide financials. Gate 'view-financial-dashboard' => owner & accountant only; estimator gets 403.
 * Cash basis: revenue = valid payments received; expenses = valid expenses; net profit = revenue - expenses.
 */
class DashboardController extends Controller
{
    public function __invoke(): JsonResponse
    {
        Gate::authorize('view-financial-dashboard');

        $revenue = Money::norm(DB::table('payments')->whereNull('deleted_at')->where('status', 'valid')->sum('amount'));
        $expenses = Money::norm(DB::table('expenses')->whereNull('deleted_at')->where('status', 'valid')->sum('amount'));

        $rows = DB::table('invoices')
            ->join('projects', 'projects.id', '=', 'invoices.project_id')
            ->join('customers', 'customers.id', '=', 'projects.customer_id')
            ->whereNull('invoices.deleted_at')
            ->whereIn('invoices.status', ['unpaid', 'partial'])
            ->groupBy('customers.id', 'customers.name')
            ->selectRaw('customers.id AS customer_id, customers.name AS customer_name, COUNT(invoices.id) AS invoice_count, SUM(invoices.total_amount - invoices.paid_amount) AS pending')
            ->orderByDesc('pending')
            ->get();

        $totalPending = '0.00';
        $breakdown = [];
        foreach ($rows as $r) {
            $pending = Money::norm($r->pending);
            $totalPending = bcadd($totalPending, $pending, 2);
            $breakdown[] = [
                'customer_id' => $r->customer_id,
                'customer_name' => $r->customer_name,
                'invoice_count' => (int) $r->invoice_count,
                'pending' => $pending,
            ];
        }

        return response()->json(['data' => [
            'currency' => 'LKR',
            'overall_receivables' => ['total_pending' => $totalPending, 'by_client' => $breakdown],
            'total_revenue' => $revenue,
            'total_expenses' => $expenses,
            'net_profit' => bcsub($revenue, $expenses, 2),
        ]]);
    }
}
