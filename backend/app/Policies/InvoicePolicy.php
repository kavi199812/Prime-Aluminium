<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Invoice;
use App\Models\User;

class InvoicePolicy extends BasePolicy
{
    public function viewAny(User $u): bool { return $this->isFinance($u); }
    public function view(User $u, Invoice $i): bool { return $this->isFinance($u); }
    public function applyDiscount(User $u, Invoice $i): bool { return $this->isFinance($u); }
    // No general update/delete: invoices are changed only by audited services (payments, discount/waive-off, void).
}
