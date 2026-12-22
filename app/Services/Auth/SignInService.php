<?php

namespace App\Services\Auth;

use App\Models\PlatformSetting;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Every way of signing in (password, two-factor, Google, Microsoft) ends here,
 * so none of them can skip the suspension or two-factor checks.
 */
class SignInService
{
    private const PENDING_KEY = 'login.2fa';

    /** How long someone has to enter a two-factor code after their password. */
    private const PENDING_SECONDS = 600;

    public const SUSPENDED_MESSAGE = 'Your account has been suspended. Please contact your administrator.';

    public function __construct(private readonly AuditService $audit) {}

    /**
     * Call once the first factor (password or provider account) is proven.
     */
    public function firstFactorPassed(Request $request, User $user, bool $remember, string $method): RedirectResponse
    {
        if ($user->isSuspended()) {
            return redirect()->route('login')->withErrors(['email' => self::SUSPENDED_MESSAGE]);
        }

        if ($user->hasTwoFactorEnabled()) {
            $request->session()->regenerate();
            $request->session()->put(self::PENDING_KEY, [
                'user_id' => $user->id,
                'remember' => $remember,
                'method' => $method,
                'expires_at' => now()->addSeconds(self::PENDING_SECONDS)->getTimestamp(),
            ]);

            return redirect()->route('two-factor.login');
        }

        return $this->complete($request, $user, $remember, $method);
    }

    /**
     * The user waiting to enter a two-factor code, if that wait is still valid.
     */
    public function pendingUser(Request $request): ?User
    {
        $pending = $request->session()->get(self::PENDING_KEY);

        if (is_array($pending) && ($pending['expires_at'] ?? 0) >= now()->getTimestamp()) {
            $user = User::query()->find($pending['user_id'] ?? 0);

            if ($user && $user->hasTwoFactorEnabled() && ! $user->isSuspended()) {
                return $user;
            }
        }

        $this->forgetPending($request);

        return null;
    }

    public function forgetPending(Request $request): void
    {
        $request->session()->forget(self::PENDING_KEY);
    }

    public function secondFactorPassed(Request $request, User $user): RedirectResponse
    {
        $pending = (array) $request->session()->pull(self::PENDING_KEY, []);

        return $this->complete(
            $request,
            $user,
            (bool) ($pending['remember'] ?? false),
            ($pending['method'] ?? 'password').'+2fa',
        );
    }

    private function complete(Request $request, User $user, bool $remember, string $method): RedirectResponse
    {
        Auth::login($user, $remember);
        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();

        $firstOrg = $user->organizations()->orderBy('organizations.id')->first();
        if ($firstOrg) {
            $request->session()->put('current_org_id', $firstOrg->id);

            $this->audit->record('user.signed_in', 'user', $user->id, [
                'org_id' => $firstOrg->id,
                'method' => $method,
                'ip' => $request->ip(),
            ], $user->id);
        }

        if (PlatformSetting::requireEmailVerification() && ! $user->hasVerifiedEmail()) {
            return redirect()->route('verification.notice');
        }

        if (
            $firstOrg
            && in_array($firstOrg->pivot?->role, ['owner', 'admin'], true)
            && ! ($firstOrg->resolvedSettings()['onboarding_completed'] ?? true)
        ) {
            return redirect('/onboarding');
        }

        if (! $firstOrg && $user->isSuperAdmin()) {
            return redirect('/superadmin');
        }

        return redirect()->intended('/');
    }
}
