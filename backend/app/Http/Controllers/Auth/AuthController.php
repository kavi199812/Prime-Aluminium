<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\PinLoginRequest;
use App\Http\Requests\UpdatePasswordRequest;
use App\Http\Requests\UpdatePinRequest;
use App\Http\Requests\UpdateProfileRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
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

        return response()->json(['data' => $this->present($request->user())]);
    }

    /**
     * 4-digit Quick PIN login. Wrapped in throttle:5,1.
     * Iterates all active PIN-enabled users without early exit to avoid timing leaks.
     */
    public function loginWithPin(PinLoginRequest $request): JsonResponse
    {
        $pin = $request->validated('pin');
        $matched = null;

        $candidates = User::query()
            ->where('is_active', true)
            ->whereNotNull('pin_hash')
            ->get();

        foreach ($candidates as $candidate) {
            if (Hash::check($pin, $candidate->pin_hash)) {
                $matched = $candidate;
            }
        }

        if ($matched === null) {
            throw ValidationException::withMessages(['pin' => 'Invalid 4-digit PIN.']);
        }

        Auth::guard('web')->login($matched);
        $request->session()->regenerate();

        return response()->json(['data' => $this->present($matched)]);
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
        return response()->json(['data' => $this->present($request->user())]);
    }

    public function updateProfile(UpdateProfileRequest $request): JsonResponse
    {
        $user = $request->user();
        $user->update($request->validated());

        return response()->json(['data' => $this->present($user->fresh())]);
    }

    public function updatePassword(UpdatePasswordRequest $request): JsonResponse
    {
        $user = $request->user();
        $user->password = $request->validated('password');
        $user->save();

        return response()->json(['message' => 'Password updated successfully.']);
    }

    public function updatePin(UpdatePinRequest $request): JsonResponse
    {
        $user = $request->user();
        $pin = $request->validated('pin');

        // Ensure PIN is unique across all users so PIN-only login is unambiguous
        $others = User::query()
            ->where('id', '!=', $user->id)
            ->whereNotNull('pin_hash')
            ->get();

        foreach ($others as $other) {
            if (Hash::check($pin, $other->pin_hash)) {
                throw ValidationException::withMessages([
                    'pin' => 'This PIN is unavailable. Please choose a different 4-digit PIN.',
                ]);
            }
        }

        $user->pin_hash = Hash::make($pin);
        $user->save();

        return response()->json([
            'message' => 'Quick PIN updated successfully.',
            'data' => $this->present($user->fresh()),
        ]);
    }

    public function removePin(Request $request): JsonResponse
    {
        $request->validate(['current_password' => ['required', 'string', 'current_password:web']]);

        $user = $request->user();
        $user->pin_hash = null;
        $user->save();

        return response()->json([
            'message' => 'Quick PIN disabled.',
            'data' => $this->present($user->fresh()),
        ]);
    }

    private function present(User $u): array
    {
        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'role' => $u->role->value,
            'has_pin' => $u->pin_hash !== null,
            // Convenience flags for the UI only; the API enforces the real rules.
            'permissions' => [
                'view_financials' => $u->role->canViewProfitMargins(),
                'view_dashboard' => $u->role->canViewFinancialDashboard(),
            ],
        ];
    }
}
