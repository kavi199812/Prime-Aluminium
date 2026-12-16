<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class AuditLogController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', AuditLog::class);

        $query = AuditLog::query()
            ->with('user')
            ->when($request->query('action'), fn ($q, $a) => $q->where('action', $a))
            ->when($request->query('model'), fn ($q, $m) => $q->where('model_type', 'like', '%\\'.addcslashes((string) $m, '%_\\')))
            ->latest('id');

        return AuditLogResource::collection($query->paginate(50));
    }
}
