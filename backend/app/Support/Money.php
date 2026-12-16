<?php

declare(strict_types=1);

namespace App\Support;

final class Money
{
    /** Normalise a DB aggregate (string|int|float|null) to a "0.00" string. Never do float math on money. */
    public static function norm(string|int|float|null $v): string
    {
        if ($v === null || $v === '') {
            return '0.00';
        }
        if (is_float($v)) {
            return number_format($v, 2, '.', '');
        }

        return bcadd((string) $v, '0', 2);
    }
}
