<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\Money;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Sales & Revenue Analytics. Policy-gated via 'view-financial-dashboard' (owner & accountant only).
 * Supports optional ?from=YYYY-MM-DD&to=YYYY-MM-DD filtering across KPIs, payment methods, and trend chart.
 */
class SalesController extends Controller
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

        $invBase = fn () => DB::table('invoices')
            ->whereNull('deleted_at')
            ->where('status', '!=', 'void')
            ->when($from, fn ($q) => $q->whereDate('issue_date', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('issue_date', '<=', $to));

        $payBase = fn () => DB::table('payments')
            ->whereNull('deleted_at')
            ->where('status', 'valid')
            ->when($from, fn ($q) => $q->whereDate('payment_date', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('payment_date', '<=', $to));

        $totalInvoiced = Money::norm($invBase()->selectRaw('SUM(total_amount - discount_amount) AS net')->value('net'));
        $totalDiscounts = Money::norm($invBase()->sum('discount_amount'));
        $totalCollected = Money::norm($payBase()->sum('amount'));
        $pendingReceivables = Money::norm(
            $invBase()
                ->whereIn('status', ['unpaid', 'partial'])
                ->selectRaw('SUM(total_amount - discount_amount - paid_amount) AS pending')
                ->value('pending')
        );

        $monthStart = now()->startOfMonth()->toDateString();
        $monthEnd = now()->endOfMonth()->toDateString();
        $collectedThisMonth = Money::norm(
            DB::table('payments')
                ->whereNull('deleted_at')
                ->where('status', 'valid')
                ->whereBetween('payment_date', [$monthStart, $monthEnd])
                ->sum('amount')
        );
        $invoicedThisMonth = Money::norm(
            DB::table('invoices')
                ->whereNull('deleted_at')
                ->where('status', '!=', 'void')
                ->whereBetween('issue_date', [$monthStart, $monthEnd])
                ->selectRaw('SUM(total_amount - discount_amount) AS net')
                ->value('net')
        );

        $validReceiptsCount = $payBase()->count();
        $paidInvoicesCount = $invBase()->where('status', 'paid')->count();
        $openInvoicesCount = $invBase()->whereIn('status', ['unpaid', 'partial'])->count();

        // Breakdown by payment method within selected range
        $methodRows = $payBase()
            ->groupBy('payment_method')
            ->selectRaw('payment_method, COUNT(*) AS cnt, SUM(amount) AS total')
            ->get();

        $byMethod = [];
        foreach (['bank_transfer', 'cheque', 'cash'] as $m) {
            $found = $methodRows->firstWhere('payment_method', $m);
            $byMethod[] = [
                'method' => $m,
                'count' => (int) ($found->cnt ?? 0),
                'total' => Money::norm($found->total ?? 0),
            ];
        }

        // Dynamic chart buckets: daily when a range <= 31 days is chosen, otherwise 6-month trend
        $trendGranularity = 'monthly';
        $monthlyTrend = [];

        if ($from && $to && Carbon::parse($from)->diffInDays(Carbon::parse($to)) <= 31) {
            $trendGranularity = 'daily';
            $cursor = Carbon::parse($from);
            $endDay = Carbon::parse($to);
            while ($cursor->lte($endDay)) {
                $day = $cursor->toDateString();
                $monthlyTrend[] = [
                    'month' => $day,
                    'label' => $cursor->format('d M Y'),
                    'short' => $cursor->format('d M'),
                    'invoiced' => Money::norm(
                        DB::table('invoices')->whereNull('deleted_at')->where('status', '!=', 'void')->whereDate('issue_date', $day)->selectRaw('SUM(total_amount - discount_amount) AS net')->value('net')
                    ),
                    'collected' => Money::norm(
                        DB::table('payments')->whereNull('deleted_at')->where('status', 'valid')->whereDate('payment_date', $day)->sum('amount')
                    ),
                    'expenses' => Money::norm(
                        DB::table('expenses')->whereNull('deleted_at')->where('status', 'valid')->whereDate('expense_date', $day)->sum('amount')
                    ),
                ];
                $cursor->addDay();
            }
        } else {
            $anchor = $to ? Carbon::parse($to)->startOfMonth() : Carbon::now()->startOfMonth();
            for ($i = 5; $i >= 0; $i--) {
                $m = $anchor->copy()->subMonths($i);
                $start = $m->toDateString();
                $end = $m->copy()->endOfMonth()->toDateString();

                $monthlyTrend[] = [
                    'month' => $m->format('Y-m'),
                    'label' => $m->format('M Y'),
                    'short' => $m->format('M'),
                    'invoiced' => Money::norm(
                        DB::table('invoices')->whereNull('deleted_at')->where('status', '!=', 'void')->whereBetween('issue_date', [$start, $end])->selectRaw('SUM(total_amount - discount_amount) AS net')->value('net')
                    ),
                    'collected' => Money::norm(
                        DB::table('payments')->whereNull('deleted_at')->where('status', 'valid')->whereBetween('payment_date', [$start, $end])->sum('amount')
                    ),
                    'expenses' => Money::norm(
                        DB::table('expenses')->whereNull('deleted_at')->where('status', 'valid')->whereBetween('expense_date', [$start, $end])->sum('amount')
                    ),
                ];
            }
        }

        return response()->json(['data' => [
            'currency' => 'LKR',
            'filter' => ['from' => $from, 'to' => $to, 'granularity' => $trendGranularity],
            'summary' => [
                'total_invoiced' => $totalInvoiced,
                'total_discounts' => $totalDiscounts,
                'total_collected' => $totalCollected,
                'invoiced_this_month' => $invoicedThisMonth,
                'collected_this_month' => $collectedThisMonth,
                'pending_receivables' => $pendingReceivables,
                'valid_receipts_count' => $validReceiptsCount,
                'paid_invoices_count' => $paidInvoicesCount,
                'open_invoices_count' => $openInvoicesCount,
            ],
            'by_method' => $byMethod,
            'monthly_trend' => $monthlyTrend,
        ]]);
    }
}
