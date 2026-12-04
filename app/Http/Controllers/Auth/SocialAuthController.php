<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class SocialAuthController extends Controller
{
    public function redirect(Request $request, string $provider): RedirectResponse
    {
        abort_unless(in_array($provider, ['google', 'outlook'], true), 404);

        $config = $this->resolveLoginConfig($provider);
        if (! $config['enabled'] || $config['client_id'] === '' || $config['client_secret'] === '') {
            return redirect()->route('login')
                ->with('error', ucfirst($provider).' sign-in is not currently enabled.');
        }

        $state = Str::random(32);
        $request->session()->put('social_oauth_state', [
            'state' => $state,
            'provider' => $provider,
        ]);

        $redirectUri = url("/auth/oauth/{$provider}/callback");

        if ($provider === 'google') {
            $url = 'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
                'client_id' => $config['client_id'],
                'redirect_uri' => $redirectUri,
                'response_type' => 'code',
                'scope' => 'openid email profile',
                'prompt' => 'select_account',
                'state' => $state,
            ]);

            return redirect()->away($url);
        }

        $tenantId = $config['tenant_id'] ?: 'common';
        $url = "https://login.microsoftonline.com/{$tenantId}/oauth2/v2.0/authorize?".http_build_query([
            'client_id' => $config['client_id'],
            'redirect_uri' => $redirectUri,
            'response_type' => 'code',
            'scope' => 'openid email profile User.Read',
            'response_mode' => 'query',
            'state' => $state,
        ]);

        return redirect()->away($url);
    }

    public function callback(Request $request, string $provider): RedirectResponse
    {
        abort_unless(in_array($provider, ['google', 'outlook'], true), 404);

        $sessionState = $request->session()->pull('social_oauth_state');
        if (
            ! is_array($sessionState)
            || ($sessionState['provider'] ?? '') !== $provider
            || $request->string('state')->toString() !== ($sessionState['state'] ?? '')
        ) {
            return redirect()->route('login')
                ->with('error', 'Invalid OAuth state. Please try signing in again.');
        }

        if ($request->filled('error')) {
            $desc = $request->string('error_description', $request->string('error')->toString())->toString();

            return redirect()->route('login')
                ->with('error', 'Sign-in cancelled or denied: '.$desc);
        }

        $config = $this->resolveLoginConfig($provider);
        if (! $config['enabled'] || $config['client_id'] === '' || $config['client_secret'] === '') {
            return redirect()->route('login')
                ->with('error', ucfirst($provider).' sign-in is not currently enabled.');
        }

        $redirectUri = url("/auth/oauth/{$provider}/callback");
        $tenantId = $config['tenant_id'] ?: 'common';
        $tokenEndpoint = $provider === 'google'
            ? 'https://oauth2.googleapis.com/token'
            : "https://login.microsoftonline.com/{$tenantId}/oauth2/v2.0/token";

        $tokenRes = Http::asForm()->timeout(15)->post($tokenEndpoint, [
            'client_id' => $config['client_id'],
            'client_secret' => $config['client_secret'],
            'code' => $request->string('code')->toString(),
            'redirect_uri' => $redirectUri,
            'grant_type' => 'authorization_code',
        ]);

        $accessToken = (string) ($tokenRes->json('access_token') ?? '');
        if (! $tokenRes->successful() || $accessToken === '') {
            return redirect()->route('login')
                ->with('error', 'Failed to complete OAuth sign-in.');
        }

        $profileEndpoint = $provider === 'google'
            ? 'https://www.googleapis.com/oauth2/v2/userinfo'
            : 'https://graph.microsoft.com/v1.0/me';

        $profileRes = Http::withToken($accessToken)->timeout(15)->get($profileEndpoint);
        if (! $profileRes->successful()) {
            return redirect()->route('login')
                ->with('error', 'Could not retrieve your profile from '.ucfirst($provider).'.');
        }

        $rawEmail = $provider === 'google'
            ? $profileRes->json('email')
            : ($profileRes->json('mail') ?: $profileRes->json('userPrincipalName'));

        $email = strtolower(trim((string) ($rawEmail ?? '')));
        if ($email === '') {
            return redirect()->route('login')
                ->with('error', 'Could not retrieve an email address from your account.');
        }

        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();
        if (! $user) {
            return redirect()->route('login')
                ->with('error', 'No ModrixCRM account found for that email address.');
        }

        if ($user->isSuspended()) {
            return redirect()->route('login')
                ->with('error', 'Your account has been suspended. Please contact your administrator.');
        }

        Auth::login($user, true);
        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();

        $firstOrg = $user->organizations()->orderBy('organizations.id')->first();
        if ($firstOrg) {
            $request->session()->put('current_org_id', $firstOrg->id);
        }

        return redirect()->intended('/');
    }

    /**
     * @return array{enabled: bool, client_id: string, client_secret: string, tenant_id: string}
     */
    private function resolveLoginConfig(string $provider): array
    {
        $oauth = PlatformSetting::oauthConfig(false);

        if ($provider === 'google') {
            return [
                'enabled' => (bool) (($oauth['google_enabled'] ?? false) && ($oauth['google_login_enabled'] ?? false)),
                'client_id' => (string) ($oauth['google_client_id'] ?? ''),
                'client_secret' => (string) ($oauth['google_client_secret'] ?? ''),
                'tenant_id' => 'common',
            ];
        }

        return [
            'enabled' => (bool) (($oauth['outlook_enabled'] ?? false) && ($oauth['outlook_login_enabled'] ?? false)),
            'client_id' => (string) ($oauth['outlook_client_id'] ?? ''),
            'client_secret' => (string) ($oauth['outlook_client_secret'] ?? ''),
            'tenant_id' => (string) ($oauth['outlook_tenant_id'] ?? 'common'),
        ];
    }
}
