<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Customer;
use App\Models\User;

class CustomerPolicy extends BasePolicy
{
    public function viewAny(User $u): bool { return true; }
    public function view(User $u, Customer $c): bool { return true; }
    public function create(User $u): bool { return true; }
    public function update(User $u, Customer $c): bool { return true; }
    public function delete(User $u, Customer $c): bool { return $this->isOwner($u); }
}
