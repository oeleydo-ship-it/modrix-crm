<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Rules\StrongPassword;
use App\Services\AuditService;
use App\Services\Auth\SignInService;
use App\Services\TotpService;
use App\Services\WorkspaceStarterTemplateService;
use App\Support\AuthThrottle;
use App\Support\TenantContext;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Auth\Events\Registered;
use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AuthController extends Controller
{
    /**
     * A fresh install has no platform super admin yet. Until one exists,
     * visitors are sent to registration and the first account created
     * becomes the super admin.
     */
    public static function platformNeedsSuperAdmin(): bool
    {
        return ! User::query()->where('is_superadmin', true)->exists();
    }

    private const REGISTRATION_CLOSED = 'Registration is closed. Ask an administrator to invite you.';

    /**
     * The first account is always allowed: it becomes the super admin.
     */
    private static function registrationIsOpen(): bool
    {
        return PlatformSetting::registrationEnabled() || self::platformNeedsSuperAdmin();
    }

    private static function registrationClosed(): RedirectResponse
    {
        return redirect()->route('login')->with('error', self::REGISTRATION_CLOSED);
    }

    public function showLogin(): Response|RedirectResponse
    {
        if (self::platformNeedsSuperAdmin()) {
            return redirect()->route('register');
        }

        $oauth = PlatformSetting::oauthConfig(true);

        return Inertia::render('Auth/Login', [
            'registrationEnabled' => PlatformSetting::registrationEnabled(),
            'googleLoginEnabled' => (bool) ($oauth['google_configured'] && $oauth['google_login_enabled']),
            'outlookLoginEnabled' => (bool) ($oauth['outlook_configured'] && $oauth['outlook_login_enabled']),
            'demoLoginEnabled' => (bool) config('app.demo_mode'),
        ]);
    }

    public function login(Request $request, SignInService $signIn): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:1000'],
        ]);

        $accountKey = AuthThrottle::emailAndIpKey('login', $credentials['email'], $request);
        AuthThrottle::attempt(AuthThrottle::ipKey('login', $request), 100, 600);
        AuthThrottle::attempt($accountKey, 5, 60);

        $user = User::findByEmail($credentials['email']);

        // validate() takes the same time whether or not the account exists.
        $valid = Auth::validate([
            'email' => $user->email ?? $credentials['email'],
            'password' => $credentials['password'],
        ]);

        if (! $user || ! $valid) {
            return back()
                ->withErrors(['email' => __('auth.failed')])
                ->onlyInput('email');
        }

        AuthThrottle::clear($accountKey);
        Auth::getProvider()->rehashPasswordIfRequired($user, ['password' => $credentials['password']]);

        return $signIn->firstFactorPassed($request, $user, $request->boolean('remember'), 'password');
    }

    public function showTwoFactorChallenge(Request $request, SignInService $signIn): Response|RedirectResponse
    {
        $user = $signIn->pendingUser($request);
        if (! $user) {
            return redirect()->route('login');
        }

        return Inertia::render('Auth/TwoFactorChallenge', [
            'email' => $user->email,
        ]);
    }

    public function verifyTwoFactorChallenge(Request $request, TotpService $totp, SignInService $signIn): RedirectResponse
    {
        $user = $signIn->pendingUser($request);
        if (! $user) {
            return redirect()->route('login')
                ->withErrors(['email' => 'Your sign-in timed out. Please sign in again.']);
        }

        $validated = $request->validate([
            'code' => ['nullable', 'string', 'max:20'],
            'recovery_code' => ['nullable', 'string', 'max:30'],
        ]);

        $usesRecoveryCode = trim((string) ($validated['recovery_code'] ?? '')) !== '';
        $field = $usesRecoveryCode ? 'recovery_code' : 'code';

        // Counted per account, so changing IP address does not buy more guesses.
        $throttleKey = "two-factor:user:{$user->id}";
        AuthThrottle::attempt($throttleKey, 8, 900, $field);

        $valid = $usesRecoveryCode
            ? $user->useRecoveryCode((string) $validated['recovery_code'])
            : $totp->verifyOnce(
                "user:{$user->id}",
                Crypt::decryptString((string) $user->two_factor_secret),
                (string) ($validated['code'] ?? ''),
            );

        if (! $valid) {
            return back()->withErrors([
                $field => $usesRecoveryCode
                    ? 'The recovery code is invalid.'
                    : 'The provided 6-digit authenticator code is invalid.',
            ]);
        }

        AuthThrottle::clear($throttleKey);

        return $signIn->secondFactorPassed($request, $user);
    }

    public function demoLogin(Request $request): RedirectResponse
    {
        abort_unless(config('app.demo_mode'), 404);

        $demoUser = User::where('email', 'alex@modrixcrm.io')->first();

        if (! $demoUser) {
            return back()->with('error', 'Demo user not found. Please run database seeders.');
        }

        Auth::login($demoUser, true);
        $request->session()->regenerate();

        $acme = $demoUser->organizations()
            ->where('slug', 'acme-corp')
            ->first()
            ?? $demoUser->organizations()->orderBy('organizations.id')->first();

        if ($acme) {
            $request->session()->put('current_org_id', $acme->id);
        }

        return redirect('/');
    }

    public function showRegister(): Response|RedirectResponse
    {
        if (! self::registrationIsOpen()) {
            return self::registrationClosed();
        }

        return Inertia::render('Auth/Register', [
            'isFirstUser' => self::platformNeedsSuperAdmin(),
        ]);
    }

    public function register(Request $request, AuditService $audit): RedirectResponse
    {
        if (! self::registrationIsOpen()) {
            return self::registrationClosed();
        }

        AuthThrottle::attempt(AuthThrottle::ipKey('register', $request), 20, 3600);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', User::uniqueEmailRule()],
            'password' => ['required', 'string', 'confirmed', new StrongPassword($request->input('email'))],
            'organization_name' => ['required', 'string', 'max:255'],
        ]);
        $validated['email'] = mb_strtolower(trim($validated['email']));

        // The lock stops two simultaneous first sign-ups from both becoming super admin.
        [$user, $organization] = Cache::lock('modrix:register', 10)->block(10, fn () => DB::transaction(function () use ($validated) {
            $isFirstUser = self::platformNeedsSuperAdmin();

            // A first sign-up that was waiting on the lock may have lost its turn.
            if (! $isFirstUser && ! PlatformSetting::registrationEnabled()) {
                throw ValidationException::withMessages(['email' => self::REGISTRATION_CLOSED]);
            }

            $palette = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#8b5cf6'];

            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'password' => $validated['password'],
                'avatar_color' => $palette[array_rand($palette)],
            ]);

            if ($isFirstUser) {
                $user->forceFill(['is_superadmin' => true])->save();
            }

            $baseSlug = Str::slug($validated['organization_name']) ?: 'workspace';
            $slug = $baseSlug;
            $suffix = 1;
            while (Organization::where('slug', $slug)->exists()) {
                $slug = "{$baseSlug}-".Str::lower(Str::random(4));
                $suffix++;
                if ($suffix > 10) {
                    $slug = "{$baseSlug}-".time();
                    break;
                }
            }

            $provisioning = PlatformSetting::defaultPlanProvisioning();

            $organization = Organization::create([
                'name' => $validated['organization_name'],
                'slug' => $slug,
                'plan' => $provisioning['plan'],
                'seats_limit' => $provisioning['seats_limit'],
                'ai_credits_used' => 0,
                'ai_credits_limit' => $provisioning['ai_credits_limit'],
                'settings' => array_merge(Organization::defaultSettings(), [
                    'onboarding_completed' => false,
                    'onboarding_guide_dismissed' => false,
                ]),
            ]);

            $organization->users()->attach($user->id, ['role' => 'owner']);

            app(WorkspaceStarterTemplateService::class)->seedForOrganization($organization, $user);

            return [$user, $organization];
        }));

        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('current_org_id', $organization->id);

        TenantContext::set($organization, 'owner');
        $audit->record('organization.created', 'organization', $organization->id, [
            'name' => $organization->name,
            'plan' => $organization->plan,
        ], $user->id);

        if (! PlatformSetting::requireEmailVerification()) {
            $user->forceFill(['email_verified_at' => now()])->save();

            return redirect('/onboarding')->with('success', "Welcome to ModrixCRM! Let's customize \"{$organization->name}\" for the modules and features you need.");
        }

        try {
            event(new Registered($user));
        } catch (\Throwable $e) {
            report($e);

            return redirect()
                ->route('verification.notice')
                ->with('error', 'Workspace created, but we could not send the verification email. Please try resending it in a few minutes.');
        }

        return redirect()
            ->route('verification.notice')
            ->with('status', 'verification-link-sent');
    }

    public function showForgotPassword(): Response
    {
        return Inertia::render('Auth/ForgotPassword', [
            'status' => session('status'),
        ]);
    }

    public function sendResetLink(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
        ]);

        AuthThrottle::attempt(AuthThrottle::ipKey('forgot', $request), 20, 600);
        AuthThrottle::attempt(AuthThrottle::emailKey('forgot', $validated['email']), 5, 900);

        // The answer is the same for known and unknown addresses, and the email
        // goes out after the response so its timing gives nothing away either.
        $email = $validated['email'];
        defer(function () use ($email): void {
            try {
                $user = User::findByEmail($email);

                if ($user && ! $user->isSuspended()) {
                    Password::sendResetLink(['email' => $user->email]);
                }
            } catch (\Throwable $e) {
                report($e);
            }
        });

        return back()->with('status', 'If an account uses that email, a reset link is on its way. Check your spam folder if it does not arrive in a few minutes.');
    }

    public function showResetPassword(Request $request, string $token): Response
    {
        return Inertia::render('Auth/ResetPassword', [
            'token' => $token,
            'email' => (string) $request->query('email', ''),
        ]);
    }

    public function resetPassword(Request $request, AuditService $audit): RedirectResponse
    {
        AuthThrottle::attempt(AuthThrottle::ipKey('reset', $request), 20, 600);

        $validated = $request->validate([
            'token' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'confirmed', new StrongPassword($request->input('email'))],
        ]);

        $validated['email'] = User::findByEmail($validated['email'])->email ?? $validated['email'];

        // Saving a new password also signs out every other session, because
        // AuthenticateSession compares each session with the current password.
        $status = Password::reset($validated, function (User $user, string $password) use ($request, $audit): void {
            $user->forceFill([
                'password' => $password,
                'remember_token' => Str::random(60),
            ])->save();

            event(new PasswordReset($user));

            $audit->record('user.password_reset', 'user', $user->id, [
                'org_id' => $user->organizations()->orderBy('organizations.id')->value('organizations.id'),
                'ip' => $request->ip(),
            ], $user->id);

            $user->sendPasswordChangedNotification();
        });

        if ($status === Password::PASSWORD_RESET) {
            return redirect()->route('login')->with('success', __($status));
        }

        return back()
            ->withInput($request->only('email'))
            ->withErrors(['email' => 'This reset link is invalid or has expired. Request a new one.']);
    }

    public function showVerifyEmail(Request $request): Response|RedirectResponse
    {
        $user = $request->user();
        if (! PlatformSetting::requireEmailVerification() || ($user && $user->hasVerifiedEmail())) {
            return $this->redirectAfterVerification($request, $user);
        }

        return Inertia::render('Auth/VerifyEmail', [
            'status' => session('status'),
        ]);
    }

    public function verifyEmail(EmailVerificationRequest $request): RedirectResponse
    {
        $user = $request->user();
        if ($user && ! $user->hasVerifiedEmail()) {
            $request->fulfill();
        }

        return $this->redirectAfterVerification($request, $user)
            ->with('success', 'Your email address has been verified!');
    }

    public function resendVerificationEmail(Request $request): RedirectResponse
    {
        $user = $request->user();
        if ($user && $user->hasVerifiedEmail()) {
            return $this->redirectAfterVerification($request, $user);
        }

        PlatformSetting::applyRuntimeConfig();
        Mail::purge('smtp');

        try {
            $user?->sendEmailVerificationNotification();
        } catch (\Throwable $e) {
            report($e);

            return back()->with('error', 'We could not send the verification email. Please try again in a few minutes.');
        }

        return back()->with('status', 'verification-link-sent');
    }

    private function redirectAfterVerification(Request $request, ?User $user): RedirectResponse
    {
        if ($user) {
            $firstOrg = $user->organizations()->orderBy('organizations.id')->first();
            if ($firstOrg) {
                $request->session()->put('current_org_id', $firstOrg->id);
                if (
                    in_array($firstOrg->pivot?->role, ['owner', 'admin'], true)
                    && ! ($firstOrg->resolvedSettings()['onboarding_completed'] ?? true)
                ) {
                    return redirect('/onboarding');
                }
            }
        }

        return redirect('/');
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        TenantContext::clear();

        return redirect('/login');
    }
}
