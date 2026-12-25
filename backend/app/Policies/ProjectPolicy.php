<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Project;
use App\Models\User;

class ProjectPolicy extends BasePolicy
{
    public function viewAny(User $u): bool { return true; }
    public function view(User $u, Project $p): bool { return true; }
    public function create(User $u): bool { return $this->isSales($u); }
    public function update(User $u, Project $p): bool { return $this->isSales($u); }
    public function updateStatus(User $u, Project $p): bool { return true; }
    public function updateMilestones(User $u, Project $p): bool { return true; }

    /** total_expenses, paid_amount, pending_receivable, net_profit — never visible to estimators. */
    public function viewFinancials(User $u, Project|string|null $p = null): bool
    {
        return $u->role->canViewProfitMargins();
    }
}
