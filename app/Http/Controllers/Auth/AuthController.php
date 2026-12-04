<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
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

        $request->session()->regenerate();

        $user = Auth::user();
        if ($user) {
            $firstOrg = $user->organizations()->orderBy('organizations.id')->first();
            if ($firstOrg) {
                $request->session()->put('current_org_id', $firstOrg->id);
            }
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
                $user->forceFill([
                    'is_superadmin' => true,
                    'email_verified_at' => now(),
                ])->save();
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
            ]);

            $organization->users()->attach($user->id, ['role' => 'owner']);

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

        return redirect('/')->with('success', "Welcome to ModrixCRM! Workspace \"{$organization->name}\" is ready.");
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
