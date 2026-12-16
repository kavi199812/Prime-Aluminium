<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\User;

/** Strictly owner-only: neither estimator nor accountant can read or tamper with audit logs. */
class AuditLogPolicy extends BasePolicy
{
    public function viewAny(User $u): bool
    {
        return $this->isOwner($u);
    }
}
