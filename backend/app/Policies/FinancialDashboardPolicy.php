<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\User;

/** Gate: 'view-financial-dashboard' / 'view-profit-margins' (registered in AppServiceProvider). */
class FinancialDashboardPolicy
{
    public function viewDashboard(User $user): bool
    {
        return $user->is_active && $user->role->canViewFinancialDashboard();
    }

    public function viewProfitMargins(User $user): bool
    {
        return $user->is_active && $user->role->canViewProfitMargins();
    }
}
