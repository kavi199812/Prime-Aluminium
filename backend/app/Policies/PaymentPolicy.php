<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Payment;
use App\Models\User;

class PaymentPolicy extends BasePolicy
{
    public function viewAny(User $u): bool { return $this->isFinance($u); }
    public function view(User $u, Payment $p): bool { return $this->isFinance($u); }
    public function create(User $u): bool { return $this->isFinance($u); }
    public function void(User $u, Payment $p): bool { return $this->isFinance($u); }
    // update / delete intentionally absent: receipts are immutable and never hard-deleted.
}
