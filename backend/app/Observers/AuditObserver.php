<?php

declare(strict_types=1);

namespace App\Observers;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;

class AuditObserver
{
    private const HIDDEN = ['password', 'remember_token'];

    public function created(Model $model): void
    {
        $this->log('created', $model, null, $model->getAttributes());
    }

    public function updated(Model $model): void
    {
        $changes = $model->getChanges();
        unset($changes['updated_at']);
        if ($changes === []) {
            return;
        }
        $old = array_intersect_key($model->getOriginal(), $changes);

        $action = array_key_exists('status', $changes) && ($changes['status'] === 'void') ? 'voided' : 'updated';
        $this->log($action, $model, $old, $changes);
    }

    public function deleted(Model $model): void
    {
        $this->log('deleted', $model, $model->getOriginal(), null);
    }

    public function restored(Model $model): void
    {
        $this->log('restored', $model, null, $model->getAttributes());
    }

    private function log(string $action, Model $model, ?array $old, ?array $new): void
    {
        AuditLog::create([
            'user_id' => auth()->id(),
            'action' => $action,
            'model_type' => $model::class,
            'model_id' => $model->getKey(),
            'old_values' => $old ? array_diff_key($old, array_flip(self::HIDDEN)) : null,
            'new_values' => $new ? array_diff_key($new, array_flip(self::HIDDEN)) : null,
            'ip_address' => request()?->ip(),
        ]);
    }
}
