<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /** Route is wrapped in throttle:5,1. Stateful cookie session — no tokens are ever issued. */
    public function login(LoginRequest $request): JsonResponse
    {
        if (! Auth::guard('web')->attempt([...$request->validated(), 'is_active' => true])) {
            throw ValidationException::withMessages(['email' => 'Invalid credentials.']);
        }

        $request->session()->regenerate();

        return response()->json(['data' => $this->present($request)]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['message' => 'Logged out.']);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->present($request)]);
    }

    private function present(Request $request): array
    {
        $u = $request->user();

        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'role' => $u->role->value,
            // Convenience flags for the UI only; the API enforces the real rules.
            'permissions' => [
                'view_financials' => $u->role->canViewProfitMargins(),
                'view_dashboard' => $u->role->canViewFinancialDashboard(),
            ],
        ];
    }
}
