<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Quotation;
use App\Models\User;

class QuotationPolicy extends BasePolicy
{
    public function viewAny(User $u): bool { return true; }
    public function view(User $u, Quotation $q): bool { return true; }
    public function create(User $u): bool { return $this->isSales($u); }
    public function update(User $u, Quotation $q): bool { return $this->isSales($u); }

    /** Approving + invoicing is a financial act. */
    public function convert(User $u, Quotation $q): bool { return $this->isFinance($u); }
}
