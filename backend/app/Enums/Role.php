<?php

declare(strict_types=1);

namespace App\Enums;

enum Role: string
{
    case Owner = 'owner';
    case Accountant = 'accountant';
    case Estimator = 'estimator';

    /** Only the owner may see company profit margins and overall financial dashboards. */
    public function canViewFinancialDashboard(): bool
    {
        return in_array($this, [self::Owner, self::Accountant], true);
    }

    public function canViewProfitMargins(): bool
    {
        return in_array($this, [self::Owner, self::Accountant], true);
    }
}
