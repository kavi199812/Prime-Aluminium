<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\Role;
use App\Models\User;

/**
 * RBAC matrix (enforced here, at API level):
 *   owner       : everything
 *   accountant  : customers/projects (read), quotations (read + convert), invoices, payments, expenses, financial dashboard
 *   estimator   : customers, projects, quotations (create/edit) — NO invoices, payments, expenses, profit data, dashboards
 */
abstract class BasePolicy
{
    /** Deactivated users lose access immediately, even with a live session. */
    public function before(User $user): ?bool
    {
        return $user->is_active ? null : false;
    }

    protected function isOwner(User $u): bool
    {
        return $u->hasRole(Role::Owner);
    }

    /** owner or accountant */
    protected function isFinance(User $u): bool
    {
        return $u->hasRole(Role::Owner, Role::Accountant);
    }

    /** owner or estimator */
    protected function isSales(User $u): bool
    {
        return $u->hasRole(Role::Owner, Role::Estimator);
    }
}
