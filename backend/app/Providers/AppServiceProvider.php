<?php

namespace App\Providers;

use App\Models\User;
use App\Policies\FinancialDashboardPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        RateLimiter::for('api', fn ($request) => Limit::perMinute(120)->by($request->user()?->id ?: $request->ip()));

        // RBAC gates — enforced at API level; estimators get 403.
        Gate::define('view-financial-dashboard', [FinancialDashboardPolicy::class, 'viewDashboard']);
        Gate::define('view-profit-margins', [FinancialDashboardPolicy::class, 'viewProfitMargins']);

        // Financial models (Invoice/Payment/Expense) self-register via the FinancialRecord trait.
        // Money-bearing but non-trait models are audited here too.
        \App\Models\Project::observe(\App\Observers\AuditObserver::class);
        \App\Models\Quotation::observe(\App\Observers\AuditObserver::class);
        \App\Models\QuotationItem::observe(\App\Observers\AuditObserver::class);
    }
}
