<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Services\AuditService;
use App\Services\TotpService;
use App\Services\WorkspaceStarterTemplateService;
use App\Support\TenantContext;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Auth\Events\Registered;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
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

    public function showLogin(): Response|RedirectResponse
    {
        if (self::platformNeedsSuperAdmin()) {
            return redirect()->route('register');
        }

        $oauth = PlatformSetting::oauthConfig(true);

        return Inertia::render('Auth/Login', [
            'googleLoginEnabled' => (bool) ($oauth['google_configured'] && $oauth['google_login_enabled']),
            'outlookLoginEnabled' => (bool) ($oauth['outlook_configured'] && $oauth['outlook_login_enabled']),
            'demoLoginEnabled' => (bool) config('app.demo_mode'),
        ]);
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::attempt($credentials, $request->boolean('remember'))) {
            return back()
                ->withErrors(['email' => __('auth.failed')])
                ->onlyInput('email');
        }

        $user = Auth::user();
        if ($user && $user->two_factor_confirmed_at !== null && ! empty($user->two_factor_secret)) {
            Auth::logout();
            $request->session()->put('login.2fa.user_id', $user->id);
            $request->session()->put('login.2fa.remember', $request->boolean('remember'));

            return redirect()->route('two-factor.login');
        }

        $request->session()->regenerate();

        $user = Auth::user();
        if ($user) {
            $firstOrg = $user->organizations()->orderBy('organizations.id')->first();
            if ($firstOrg) {
                $request->session()->put('current_org_id', $firstOrg->id);
            }

            if (
                PlatformSetting::requireEmailVerification()
                && $user instanceof MustVerifyEmail
                && ! $user->hasVerifiedEmail()
            ) {
                return redirect()->route('verification.notice');
            }

            if (
                $firstOrg
                && in_array($firstOrg->pivot?->role, ['owner', 'admin'], true)
                && ! ($firstOrg->resolvedSettings()['onboarding_completed'] ?? true)
            ) {
                return redirect('/onboarding');
            }
        }

        return redirect()->intended('/');
    }

    public function showTwoFactorChallenge(Request $request): Response|RedirectResponse
    {
        $userId = $request->session()->get('login.2fa.user_id');
        if (! $userId) {
            return redirect()->route('login');
        }

        $user = User::query()->find($userId);
        if (! $user) {
            $request->session()->forget(['login.2fa.user_id', 'login.2fa.remember']);

            return redirect()->route('login');
        }

        return Inertia::render('Auth/TwoFactorChallenge', [
            'email' => $user->email,
        ]);
    }

    public function verifyTwoFactorChallenge(Request $request, TotpService $totp): RedirectResponse
    {
        $userId = $request->session()->get('login.2fa.user_id');
        if (! $userId) {
            return redirect()->route('login');
        }

        $user = User::query()->find($userId);
        if (! $user || empty($user->two_factor_secret)) {
            $request->session()->forget(['login.2fa.user_id', 'login.2fa.remember']);

            return redirect()->route('login');
        }

        $validated = $request->validate([
            'code' => ['nullable', 'string', 'max:20'],
            'recovery_code' => ['nullable', 'string', 'max:30'],
        ]);

        $secret = Crypt::decryptString((string) $user->two_factor_secret);
        $recoveryInput = strtoupper(trim((string) ($validated['recovery_code'] ?? '')));

        if ($recoveryInput !== '') {
            $storedCodes = [];
            if (! empty($user->two_factor_recovery_codes)) {
                $decoded = json_decode(Crypt::decryptString((string) $user->two_factor_recovery_codes), true);
                if (is_array($decoded)) {
                    $storedCodes = $decoded;
                }
            }

            $matchedIndex = array_search($recoveryInput, $storedCodes, true);
            if ($matchedIndex === false) {
                return back()->withErrors(['recovery_code' => 'The recovery code is invalid.']);
            }

            unset($storedCodes[$matchedIndex]);
            $user->update([
                'two_factor_recovery_codes' => Crypt::encryptString(json_encode(array_values($storedCodes))),
            ]);
        } else {
            $code = trim((string) ($validated['code'] ?? ''));
            if (! $totp->verifyCode($secret, $code)) {
                return back()->withErrors(['code' => 'The provided 6-digit authenticator code is invalid.']);
            }
        }

        $remember = (bool) $request->session()->pull('login.2fa.remember', false);
        $request->session()->forget('login.2fa.user_id');

        Auth::login($user, $remember);
        $request->session()->regenerate();

        $firstOrg = $user->organizations()->orderBy('organizations.id')->first();
        if ($firstOrg) {
            $request->session()->put('current_org_id', $firstOrg->id);
        }

        return redirect()->intended('/');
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

    public function showRegister(): Response
    {
        return Inertia::render('Auth/Register', [
            'isFirstUser' => self::platformNeedsSuperAdmin(),
        ]);
    }

    public function register(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'organization_name' => ['required', 'string', 'max:255'],
        ]);

        // The lock stops two simultaneous first sign-ups from both becoming super admin.
        [$user, $organization] = Cache::lock('modrix:register', 10)->block(10, fn () => DB::transaction(function () use ($validated) {
            $isFirstUser = self::platformNeedsSuperAdmin();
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
                ->with('error', 'Workspace created, but we could not send the verification email. Please check SuperAdmin SMTP settings or try resending.');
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
        $request->validate([
            'email' => ['required', 'string', 'email'],
        ]);

        PlatformSetting::applyRuntimeConfig();
        Mail::purge('smtp');

        try {
            $status = Password::sendResetLink($request->only('email'));
        } catch (\Throwable $e) {
            report($e);

            return back()
                ->withInput($request->only('email'))
                ->withErrors(['email' => 'Could not send reset email via SMTP. Please check SuperAdmin SMTP settings.']);
        }

        if ($status === Password::RESET_LINK_SENT) {
            return back()->with('status', __($status));
        }

        return back()
            ->withInput($request->only('email'))
            ->withErrors(['email' => __($status)]);
    }

    public function showResetPassword(Request $request, string $token): Response
    {
        return Inertia::render('Auth/ResetPassword', [
            'token' => $token,
            'email' => (string) $request->query('email', ''),
        ]);
    }

    public function resetPassword(Request $request): RedirectResponse
    {
        $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password): void {
                $user->forceFill([
                    'password' => Hash::make($password),
                    'remember_token' => Str::random(60),
                ])->save();

                event(new PasswordReset($user));
            },
        );

        if ($status === Password::PASSWORD_RESET) {
            return redirect()->route('login')->with('success', __($status));
        }

        return back()
            ->withInput($request->only('email'))
            ->withErrors(['email' => __($status)]);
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

            return back()->with('error', 'Could not send verification email via SMTP. Please check SuperAdmin SMTP settings.');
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
