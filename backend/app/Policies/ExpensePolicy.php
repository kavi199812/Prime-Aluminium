<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Expense;
use App\Models\User;

class ExpensePolicy extends BasePolicy
{
    public function viewAny(User $u): bool { return $this->isFinance($u); }
    public function view(User $u, Expense $e): bool { return $this->isFinance($u); }
    public function create(User $u): bool { return $this->isFinance($u); }
    public function uploadAttachment(User $u, Expense $e): bool { return $this->isFinance($u); }
    public function void(User $u, Expense $e): bool { return $this->isFinance($u); }
}
