<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Services\AdsManagementService;
use App\Services\AiService;
use App\Services\CloudflareService;
use App\Services\PaymentGatewayService;
use App\Services\SmsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class SettingsController extends Controller
{
    public function index(
        PaymentGatewayService $payments,
        CloudflareService $cloudflare,
    ): Response {
        $general = PlatformSetting::getGroup(PlatformSetting::GROUP_GENERAL);
        $branding = PlatformSetting::getGroup(PlatformSetting::GROUP_BRANDING);
        $smtp = PlatformSetting::getGroup(PlatformSetting::GROUP_SMTP);
        $smtpPassword = (string) ($smtp['password'] ?? '');

        return Inertia::render('SuperAdmin/Settings', [
            'general' => [
                'platform_name' => (string) ($general['platform_name'] ?? 'ModrixCRM'),
                'tagline' => (string) ($general['tagline'] ?? ''),
                'base_domain' => (string) ($general['base_domain'] ?? 'modrixcrm.io'),
                'support_email' => (string) ($general['support_email'] ?? ''),
                'default_plan' => (string) ($general['default_plan'] ?? 'free'),
                'allow_registration' => (bool) ($general['allow_registration'] ?? true),
                'require_email_verification' => (bool) ($general['require_email_verification'] ?? true),
                'maintenance_mode' => (bool) ($general['maintenance_mode'] ?? false),
                'maintenance_message' => (string) ($general['maintenance_message'] ?? ''),
                'default_currency' => (string) ($general['default_currency'] ?? 'USD'),
                'default_timezone' => (string) ($general['default_timezone'] ?? 'UTC'),
            ],
            'branding' => [
                'logo_light_url' => PlatformSetting::resolveAssetUrl(is_string($branding['logo_light'] ?? null) ? $branding['logo_light'] : null),
                'logo_dark_url' => PlatformSetting::resolveAssetUrl(is_string($branding['logo_dark'] ?? null) ? $branding['logo_dark'] : null),
                'favicon_url' => PlatformSetting::resolveAssetUrl(is_string($branding['favicon'] ?? null) ? $branding['favicon'] : null),
            ],
            'smtp' => [
                'mailer' => (string) ($smtp['mailer'] ?? 'log'),
                'host' => (string) ($smtp['host'] ?? ''),
                'port' => (string) ($smtp['port'] ?? '587'),
                'encryption' => (string) ($smtp['encryption'] ?? 'tls'),
                'username' => (string) ($smtp['username'] ?? ''),
                'has_password' => $smtpPassword !== '',
                'password_preview' => PlatformSetting::maskSecret($smtpPassword) ?? '',
                'from_address' => (string) ($smtp['from_address'] ?? ''),
                'from_name' => (string) ($smtp['from_name'] ?? ''),
            ],
            'payment' => $payments->getMaskedSettings(),
            'plans' => PlatformSetting::plansConfig(),
            'planStats' => \App\Models\Organization::query()
                ->selectRaw('plan, COUNT(*) as total')
                ->groupBy('plan')
                ->pluck('total', 'plan')
                ->map(static fn ($count): int => (int) $count)
                ->all(),
            'cloudflare' => $cloudflare->getMaskedSettings(),
            'ai' => PlatformSetting::aiConfig(true),
            'ads' => PlatformSetting::adsConfig(true),
            'adsWebhooks' => [
                'meta_lead_webhook' => url('/ads/webhooks/meta'),
                'meta_oauth_callback' => url('/ads/oauth/meta/callback'),
                'google_oauth_callback' => url('/ads/oauth/google/callback'),
            ],
            'oauth' => PlatformSetting::oauthConfig(true),
            'oauthCallbacks' => [
                'google_login' => url('/auth/oauth/google/callback'),
                'google_sync' => url('/integrations/oauth/google/callback'),
                'outlook_login' => url('/auth/oauth/outlook/callback'),
                'outlook_sync' => url('/integrations/oauth/outlook/callback'),
                'zoom_sync' => url('/integrations/oauth/zoom/callback'),
            ],
            'whatsapp' => PlatformSetting::whatsappConfig(true),
            'whatsappWebhookBase' => url('/webhooks/whatsapp'),
            'sms' => PlatformSetting::smsConfig(true),
            'broadcast' => PlatformSetting::broadcastConfig(true),
            'hiddenModules' => PlatformSetting::hiddenModules(),
        ]);
    }

    public function updateGeneral(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'platform_name' => ['required', 'string', 'max:255'],
            'tagline' => ['nullable', 'string', 'max:255'],
            'base_domain' => ['required', 'string', 'max:255'],
            'support_email' => ['nullable', 'email', 'max:255'],
            'default_plan' => ['required', 'in:free,pro,enterprise'],
            'allow_registration' => ['required', 'boolean'],
            'require_email_verification' => ['sometimes', 'boolean'],
            'maintenance_mode' => ['required', 'boolean'],
            'maintenance_message' => ['nullable', 'string', 'max:1000'],
            'default_currency' => ['required', 'string', 'min:3', 'max:10'],
            'default_timezone' => ['required', 'string', 'timezone:all'],
        ]);

        PlatformSetting::setGroup(PlatformSetting::GROUP_GENERAL, [
            'platform_name' => trim($validated['platform_name']),
            'tagline' => trim((string) ($validated['tagline'] ?? '')),
            'base_domain' => strtolower(trim($validated['base_domain'])),
            'support_email' => trim((string) ($validated['support_email'] ?? '')),
            'default_plan' => $validated['default_plan'],
            'allow_registration' => (bool) $validated['allow_registration'],
            'require_email_verification' => (bool) ($validated['require_email_verification'] ?? true),
            'maintenance_mode' => (bool) $validated['maintenance_mode'],
            'maintenance_message' => trim((string) ($validated['maintenance_message'] ?? '')),
            'default_currency' => strtoupper(trim($validated['default_currency'])),
            'default_timezone' => $validated['default_timezone'],
        ]);

        PlatformSetting::applyRuntimeConfig();

        return redirect()->back()->with('success', 'General platform settings updated.');
    }

    public function uploadLogo(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'in:logo_light,logo_dark,favicon'],
            'file' => ['required', 'file', 'mimes:png,jpg,jpeg,webp,svg,ico', 'max:2048'],
        ]);

        $type = $validated['type'];
        $file = $request->file('file');
        $disk = Storage::disk('public');

        $existingPath = PlatformSetting::getValue("branding.{$type}");
        if (is_string($existingPath) && $existingPath !== '' && $disk->exists($existingPath)) {
            $disk->delete($existingPath);
        }

        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'png');
        $filename = "{$type}-".Str::random(10).".{$ext}";
        $storedPath = $disk->putFileAs('branding', $file, $filename);

        PlatformSetting::setValue("branding.{$type}", $storedPath ?: "branding/{$filename}", PlatformSetting::GROUP_BRANDING);

        return redirect()->back()->with('success', 'Branding asset uploaded.');
    }

    public function deleteLogo(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'in:logo_light,logo_dark,favicon'],
        ]);

        $type = $validated['type'];
        $disk = Storage::disk('public');
        $existingPath = PlatformSetting::getValue("branding.{$type}");

        if (is_string($existingPath) && $existingPath !== '' && $disk->exists($existingPath)) {
            $disk->delete($existingPath);
        }

        PlatformSetting::setValue("branding.{$type}", null, PlatformSetting::GROUP_BRANDING);

        return redirect()->back()->with('success', 'Branding asset removed.');
    }

    public function serveBranding(string $filename): StreamedResponse
    {
        $safeFilename = basename($filename);
        if ($safeFilename === '' || $safeFilename !== $filename) {
            abort(404);
        }

        $relativePath = "branding/{$safeFilename}";
        $disk = Storage::disk('public');

        if (! $disk->exists($relativePath)) {
            abort(404);
        }

        return $disk->response($relativePath, $safeFilename, [
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }

    public function updateSmtp(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'mailer' => ['required', 'in:smtp,log,sendmail,array'],
            'host' => ['nullable', 'string', 'max:255'],
            'port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'encryption' => ['nullable', 'in:tls,ssl,none'],
            'username' => ['nullable', 'string', 'max:255'],
            'password' => ['nullable', 'string', 'max:255'],
            'from_address' => ['required', 'email', 'max:255'],
            'from_name' => ['required', 'string', 'max:255'],
        ]);

        $existingPassword = (string) PlatformSetting::getValue('smtp.password', '');
        $incomingPassword = $validated['password'] ?? null;
        $passwordToStore = $existingPassword;

        if (is_string($incomingPassword)) {
            $trimmed = trim($incomingPassword);
            if ($trimmed !== '' && ! str_starts_with($trimmed, '••••')) {
                $passwordToStore = $trimmed;
            }
        }

        PlatformSetting::setGroup(PlatformSetting::GROUP_SMTP, [
            'mailer' => $validated['mailer'],
            'host' => trim((string) ($validated['host'] ?? '')),
            'port' => (string) ($validated['port'] ?? '587'),
            'encryption' => (string) ($validated['encryption'] ?? 'tls'),
            'username' => trim((string) ($validated['username'] ?? '')),
            'password' => $passwordToStore,
            'from_address' => trim($validated['from_address']),
            'from_name' => trim($validated['from_name']),
        ]);

        PlatformSetting::applyRuntimeConfig();
        Mail::purge('smtp');

        return redirect()->back()->with('success', 'SMTP mail settings updated.');
    }

    public function sendTestEmail(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'to' => ['required', 'email', 'max:255'],
        ]);

        PlatformSetting::applyRuntimeConfig();
        Mail::purge('smtp');
        $platformName = (string) PlatformSetting::getValue('general.platform_name', 'ModrixCRM');
        $recipient = $validated['to'];

        try {
            Mail::raw(
                "This is a test email from {$platformName} verifying your SMTP mail configuration.",
                function ($message) use ($recipient, $platformName): void {
                    $message->to($recipient)
                        ->subject("{$platformName} — SMTP Test Email");
                }
            );

            return redirect()->back()->with('success', "Test email sent to {$recipient}.");
        } catch (Throwable $e) {
            return redirect()->back()->with('error', 'Failed to send test email: '.$e->getMessage());
        }
    }

    public function updatePayment(Request $request, PaymentGatewayService $payments): RedirectResponse
    {
        $validated = $request->validate([
            'default_gateway' => ['required', 'in:stripe,paypal,razorpay,manual'],
            'currency' => ['required', 'string', 'min:3', 'max:10'],
            'stripe' => ['required', 'array'],
            'stripe.enabled' => ['required', 'boolean'],
            'stripe.mode' => ['required', 'in:test,live'],
            'stripe.publishable_key' => ['nullable', 'string', 'max:255'],
            'stripe.secret_key' => ['nullable', 'string', 'max:255'],
            'stripe.webhook_secret' => ['nullable', 'string', 'max:255'],
            'paypal' => ['required', 'array'],
            'paypal.enabled' => ['required', 'boolean'],
            'paypal.mode' => ['required', 'in:sandbox,live'],
            'paypal.client_id' => ['nullable', 'string', 'max:255'],
            'paypal.client_secret' => ['nullable', 'string', 'max:255'],
            'razorpay' => ['required', 'array'],
            'razorpay.enabled' => ['required', 'boolean'],
            'razorpay.mode' => ['required', 'in:test,live'],
            'razorpay.key_id' => ['nullable', 'string', 'max:255'],
            'razorpay.key_secret' => ['nullable', 'string', 'max:255'],
            'manual' => ['required', 'array'],
            'manual.enabled' => ['required', 'boolean'],
            'manual.instructions' => ['nullable', 'string', 'max:5000'],
            'plans' => ['sometimes', 'array'],
            'plans.*.price_monthly' => ['required', 'numeric', 'min:0'],
            'plans.*.price_yearly' => ['required', 'numeric', 'min:0'],
            'plans.*.seats_limit' => ['required', 'integer', 'min:1'],
            'plans.*.ai_credits_limit' => ['required', 'integer', 'min:0'],
        ]);

        $payments->updateSettings($validated);

        return redirect()->back()->with('success', 'Payment gateway and plan settings updated.');
    }

    public function updateCloudflare(Request $request, CloudflareService $cloudflare): RedirectResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'mode' => ['required', 'in:sandbox,live'],
            'api_token' => ['nullable', 'string', 'max:500'],
            'zone_id' => ['nullable', 'string', 'max:255'],
            'account_id' => ['nullable', 'string', 'max:255'],
            'base_domain' => ['required', 'string', 'max:255'],
            'cname_target' => ['required', 'string', 'max:255'],
            'fallback_origin' => ['nullable', 'string', 'max:255'],
            'subdomain_ip' => ['nullable', 'string', 'max:64'],
            'proxied' => ['required', 'boolean'],
            'ssl_mode' => ['required', 'in:off,flexible,full,strict'],
        ]);

        $cloudflare->updateSettings($validated);

        return redirect()->back()->with('success', 'Cloudflare integration settings updated.');
    }

    public function testCloudflare(CloudflareService $cloudflare): RedirectResponse
    {
        $result = $cloudflare->testConnection();

        return redirect()->back()->with(
            $result['success'] ? 'success' : 'error',
            $result['message']
        );
    }

    public function updateAi(Request $request): RedirectResponse
    {
        $providerRules = [
            'enabled' => ['required', 'boolean'],
            'default_provider' => ['required', 'in:claude,openai,deepseek,kimi,gemini'],
            'allow_workspace_override' => ['required', 'boolean'],
            'temperature' => ['required', 'numeric', 'min:0', 'max:2'],
            'max_tokens' => ['required', 'integer', 'min:64', 'max:32768'],
            'system_prompt_prefix' => ['nullable', 'string', 'max:4000'],
            'providers' => ['required', 'array'],
        ];

        foreach (PlatformSetting::AI_PROVIDERS as $id) {
            $providerRules["providers.{$id}"] = ['required', 'array'];
            $providerRules["providers.{$id}.enabled"] = ['required', 'boolean'];
            $providerRules["providers.{$id}.api_key"] = ['nullable', 'string', 'max:500'];
            $providerRules["providers.{$id}.clear_api_key"] = ['sometimes', 'boolean'];
            $providerRules["providers.{$id}.model"] = ['required', 'string', 'max:255'];
            $providerRules["providers.{$id}.base_url"] = ['required', 'url', 'max:500'];
        }

        $validated = $request->validate($providerRules);

        $values = [
            'enabled' => (bool) $validated['enabled'],
            'default_provider' => $validated['default_provider'],
            'allow_workspace_override' => (bool) $validated['allow_workspace_override'],
            'temperature' => (string) ((float) $validated['temperature']),
            'max_tokens' => (string) ((int) $validated['max_tokens']),
            'system_prompt_prefix' => trim((string) ($validated['system_prompt_prefix'] ?? '')),
        ];

        foreach (PlatformSetting::AI_PROVIDERS as $id) {
            $p = $validated['providers'][$id];
            $existingKey = (string) PlatformSetting::getValue("ai.{$id}_api_key", '');
            $incomingKey = $p['api_key'] ?? null;

            $keyToStore = $existingKey;
            if (! empty($p['clear_api_key'])) {
                $keyToStore = '';
            } elseif (is_string($incomingKey)) {
                $trimmed = trim($incomingKey);
                if ($trimmed !== '' && ! str_starts_with($trimmed, '••••')) {
                    $keyToStore = $trimmed;
                }
            }

            $values["{$id}_enabled"] = (bool) $p['enabled'];
            $values["{$id}_api_key"] = $keyToStore;
            $values["{$id}_model"] = trim((string) $p['model']);
            $values["{$id}_base_url"] = trim((string) $p['base_url']);
        }

        PlatformSetting::setGroup(PlatformSetting::GROUP_AI, $values);
        PlatformSetting::applyRuntimeConfig();

        return redirect()->back()->with('success', 'Multi-provider AI settings updated.');
    }

    public function testAiConnection(Request $request, AiService $ai): JsonResponse
    {
        $validated = $request->validate([
            'provider' => ['required', 'in:claude,openai,deepseek,kimi,gemini'],
            'api_key' => ['nullable', 'string', 'max:500'],
            'model' => ['nullable', 'string', 'max:255'],
            'base_url' => ['nullable', 'url', 'max:500'],
        ]);

        $provider = $validated['provider'];
        $aiConfig = PlatformSetting::aiConfig(false);
        $stored = collect($aiConfig['providers'])->firstWhere('id', $provider);

        $incomingKey = $validated['api_key'] ?? null;
        $apiKey = (is_string($incomingKey) && trim($incomingKey) !== '' && ! str_starts_with(trim($incomingKey), '••••'))
            ? trim($incomingKey)
            : (string) ($stored['api_key'] ?? '');

        $model = trim((string) ($validated['model'] ?? '')) ?: (string) ($stored['model'] ?? '');
        $baseUrl = trim((string) ($validated['base_url'] ?? '')) ?: (string) ($stored['base_url'] ?? '');

        return response()->json($ai->testConnection($provider, $apiKey, $model, $baseUrl));
    }

    public function updateOauth(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'google_enabled' => ['required', 'boolean'],
            'google_client_id' => ['nullable', 'string', 'max:500'],
            'google_client_secret' => ['nullable', 'string', 'max:500'],
            'google_login_enabled' => ['required', 'boolean'],
            'google_sync_enabled' => ['required', 'boolean'],
            'outlook_enabled' => ['required', 'boolean'],
            'outlook_client_id' => ['nullable', 'string', 'max:500'],
            'outlook_client_secret' => ['nullable', 'string', 'max:500'],
            'outlook_tenant_id' => ['nullable', 'string', 'max:120'],
            'outlook_login_enabled' => ['required', 'boolean'],
            'outlook_sync_enabled' => ['required', 'boolean'],
            'zoom_enabled' => ['nullable', 'boolean'],
            'zoom_client_id' => ['nullable', 'string', 'max:500'],
            'zoom_client_secret' => ['nullable', 'string', 'max:500'],
        ]);

        $googleSecret = $this->resolveSecretUpdate(
            (string) PlatformSetting::getValue('oauth.google_client_secret', ''),
            $validated['google_client_secret'] ?? null
        );
        $outlookSecret = $this->resolveSecretUpdate(
            (string) PlatformSetting::getValue('oauth.outlook_client_secret', ''),
            $validated['outlook_client_secret'] ?? null
        );
        $zoomSecret = $this->resolveSecretUpdate(
            (string) PlatformSetting::getValue('oauth.zoom_client_secret', ''),
            $validated['zoom_client_secret'] ?? null
        );

        $tenantId = trim((string) ($validated['outlook_tenant_id'] ?? ''));

        PlatformSetting::setGroup(PlatformSetting::GROUP_OAUTH, [
            'google_enabled' => (bool) $validated['google_enabled'],
            'google_client_id' => trim((string) ($validated['google_client_id'] ?? '')),
            'google_client_secret' => $googleSecret,
            'google_login_enabled' => (bool) $validated['google_login_enabled'],
            'google_sync_enabled' => (bool) $validated['google_sync_enabled'],
            'outlook_enabled' => (bool) $validated['outlook_enabled'],
            'outlook_client_id' => trim((string) ($validated['outlook_client_id'] ?? '')),
            'outlook_client_secret' => $outlookSecret,
            'outlook_tenant_id' => $tenantId !== '' ? $tenantId : 'common',
            'outlook_login_enabled' => (bool) $validated['outlook_login_enabled'],
            'outlook_sync_enabled' => (bool) $validated['outlook_sync_enabled'],
            'zoom_enabled' => (bool) ($validated['zoom_enabled'] ?? false),
            'zoom_client_id' => trim((string) ($validated['zoom_client_id'] ?? '')),
            'zoom_client_secret' => $zoomSecret,
        ]);

        PlatformSetting::applyRuntimeConfig();

        return redirect()->back()->with('success', 'OAuth & integration settings updated.');
    }

    public function updateAds(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'allow_workspace_custom_credentials' => ['required', 'boolean'],
            'default_attribution_window_days' => ['required', 'integer', 'min:1', 'max:90'],
            'meta_enabled' => ['required', 'boolean'],
            'meta_app_id' => ['nullable', 'string', 'max:120'],
            'meta_app_secret' => ['nullable', 'string', 'max:500'],
            'meta_clear_app_secret' => ['nullable', 'boolean'],
            'meta_marketing_api_version' => ['nullable', 'string', 'max:20'],
            'meta_system_user_token' => ['nullable', 'string', 'max:1000'],
            'meta_clear_system_user_token' => ['nullable', 'boolean'],
            'meta_webhook_verify_token' => ['nullable', 'string', 'max:255'],
            'meta_clear_webhook_verify_token' => ['nullable', 'boolean'],
            'google_enabled' => ['required', 'boolean'],
            'google_developer_token' => ['nullable', 'string', 'max:500'],
            'google_clear_developer_token' => ['nullable', 'boolean'],
            'google_client_id' => ['nullable', 'string', 'max:500'],
            'google_client_secret' => ['nullable', 'string', 'max:500'],
            'google_clear_client_secret' => ['nullable', 'boolean'],
            'google_manager_customer_id' => ['nullable', 'string', 'max:60'],
            'google_refresh_token' => ['nullable', 'string', 'max:1000'],
            'google_clear_refresh_token' => ['nullable', 'boolean'],
        ]);

        $metaAppSecret = ! empty($validated['meta_clear_app_secret'])
            ? ''
            : $this->resolveSecretUpdate((string) PlatformSetting::getValue('ads.meta_app_secret', ''), $validated['meta_app_secret'] ?? null);
        $metaToken = ! empty($validated['meta_clear_system_user_token'])
            ? ''
            : $this->resolveSecretUpdate((string) PlatformSetting::getValue('ads.meta_system_user_token', ''), $validated['meta_system_user_token'] ?? null);
        $metaVerifyToken = ! empty($validated['meta_clear_webhook_verify_token'])
            ? ''
            : $this->resolveSecretUpdate((string) PlatformSetting::getValue('ads.meta_webhook_verify_token', ''), $validated['meta_webhook_verify_token'] ?? null);

        $googleDevToken = ! empty($validated['google_clear_developer_token'])
            ? ''
            : $this->resolveSecretUpdate((string) PlatformSetting::getValue('ads.google_developer_token', ''), $validated['google_developer_token'] ?? null);
        $googleSecret = ! empty($validated['google_clear_client_secret'])
            ? ''
            : $this->resolveSecretUpdate((string) PlatformSetting::getValue('ads.google_client_secret', ''), $validated['google_client_secret'] ?? null);
        $googleRefresh = ! empty($validated['google_clear_refresh_token'])
            ? ''
            : $this->resolveSecretUpdate((string) PlatformSetting::getValue('ads.google_refresh_token', ''), $validated['google_refresh_token'] ?? null);

        PlatformSetting::setGroup(PlatformSetting::GROUP_ADS, [
            'enabled' => (bool) $validated['enabled'],
            'allow_workspace_custom_credentials' => (bool) $validated['allow_workspace_custom_credentials'],
            'default_attribution_window_days' => (string) ((int) $validated['default_attribution_window_days']),
            'meta_enabled' => (bool) $validated['meta_enabled'],
            'meta_app_id' => trim((string) ($validated['meta_app_id'] ?? '')),
            'meta_app_secret' => $metaAppSecret,
            'meta_marketing_api_version' => trim((string) ($validated['meta_marketing_api_version'] ?? '')) ?: 'v21.0',
            'meta_system_user_token' => $metaToken,
            'meta_webhook_verify_token' => $metaVerifyToken,
            'google_enabled' => (bool) $validated['google_enabled'],
            'google_developer_token' => $googleDevToken,
            'google_client_id' => trim((string) ($validated['google_client_id'] ?? '')),
            'google_client_secret' => $googleSecret,
            'google_manager_customer_id' => trim((string) ($validated['google_manager_customer_id'] ?? '')),
            'google_refresh_token' => $googleRefresh,
        ]);

        return redirect()->back()->with('success', 'Facebook & Google Ads API settings updated.');
    }

    public function testAdsConnection(Request $request, AdsManagementService $adsService): JsonResponse
    {
        $validated = $request->validate([
            'platform' => ['required', 'in:meta,google'],
            'meta_app_id' => ['nullable', 'string', 'max:120'],
            'meta_app_secret' => ['nullable', 'string', 'max:500'],
            'meta_marketing_api_version' => ['nullable', 'string', 'max:20'],
            'meta_system_user_token' => ['nullable', 'string', 'max:1000'],
            'google_developer_token' => ['nullable', 'string', 'max:500'],
            'google_client_id' => ['nullable', 'string', 'max:500'],
            'google_client_secret' => ['nullable', 'string', 'max:500'],
            'google_refresh_token' => ['nullable', 'string', 'max:1000'],
        ]);

        return response()->json(
            $adsService->testPlatformApi($validated['platform'], $validated)
        );
    }

    public function updatePlans(Request $request): RedirectResponse
    {
        $rules = [
            'currency' => ['nullable', 'string', 'size:3'],
            'default_plan' => ['nullable', 'in:free,pro,enterprise'],
            'plans' => ['required', 'array'],
        ];

        foreach (['free', 'pro', 'enterprise'] as $tier) {
            $rules["plans.{$tier}"] = ['required', 'array'];
            $rules["plans.{$tier}.name"] = ['required', 'string', 'max:80'];
            $rules["plans.{$tier}.tagline"] = ['nullable', 'string', 'max:255'];
            $rules["plans.{$tier}.price_monthly"] = ['required', 'numeric', 'min:0', 'max:999999'];
            $rules["plans.{$tier}.price_yearly"] = ['required', 'numeric', 'min:0', 'max:9999999'];
            $rules["plans.{$tier}.seats_limit"] = ['required', 'integer', 'min:1', 'max:100000'];
            $rules["plans.{$tier}.ai_credits_limit"] = ['required', 'integer', 'min:0', 'max:10000000'];
            $rules["plans.{$tier}.contacts_limit"] = ['nullable', 'integer', 'min:0', 'max:100000000'];
            $rules["plans.{$tier}.companies_limit"] = ['nullable', 'integer', 'min:0', 'max:100000000'];
            $rules["plans.{$tier}.deals_limit"] = ['nullable', 'integer', 'min:0', 'max:100000000'];
            $rules["plans.{$tier}.quotes_limit"] = ['nullable', 'integer', 'min:0', 'max:100000000'];
            $rules["plans.{$tier}.projects_limit"] = ['nullable', 'integer', 'min:0', 'max:100000000'];
            $rules["plans.{$tier}.tasks_limit"] = ['nullable', 'integer', 'min:0', 'max:100000000'];
            $rules["plans.{$tier}.properties_limit"] = ['nullable', 'integer', 'min:0', 'max:100000000'];
            $rules["plans.{$tier}.gates"] = ['nullable', 'array'];
            $rules["plans.{$tier}.gates.*"] = ['boolean'];
            $rules["plans.{$tier}.badge"] = ['nullable', 'string', 'max:60'];
            $rules["plans.{$tier}.highlighted"] = ['sometimes', 'boolean'];
            $rules["plans.{$tier}.is_active"] = ['sometimes', 'boolean'];
            $rules["plans.{$tier}.features"] = ['nullable'];
        }

        $validated = $request->validate($rules);

        PlatformSetting::updatePlans($validated['plans']);

        if (! empty($validated['currency'])) {
            PlatformSetting::setValue('payment.currency', strtoupper((string) $validated['currency']), PlatformSetting::GROUP_PAYMENT);
        }

        if (! empty($validated['default_plan'])) {
            PlatformSetting::setValue('general.default_plan', (string) $validated['default_plan'], PlatformSetting::GROUP_GENERAL);
        }

        return redirect()->back()->with('success', 'Subscription plans & pricing updated.');
    }

    public function updateWhatsapp(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'api_version' => ['required', 'string', 'max:20'],
            'graph_base_url' => ['required', 'url', 'max:255'],
            'app_id' => ['nullable', 'string', 'max:120'],
            'app_secret' => ['nullable', 'string', 'max:500'],
            'system_access_token' => ['nullable', 'string', 'max:1000'],
            'webhook_verify_token' => ['nullable', 'string', 'max:255'],
        ]);

        PlatformSetting::setGroup(PlatformSetting::GROUP_WHATSAPP, [
            'enabled' => (bool) $validated['enabled'],
            'api_version' => trim((string) $validated['api_version']),
            'graph_base_url' => rtrim(trim((string) $validated['graph_base_url']), '/'),
            'app_id' => trim((string) ($validated['app_id'] ?? '')),
            'app_secret' => $this->resolveSecretUpdate((string) PlatformSetting::getValue('whatsapp.app_secret', ''), $validated['app_secret'] ?? null),
            'system_access_token' => $this->resolveSecretUpdate((string) PlatformSetting::getValue('whatsapp.system_access_token', ''), $validated['system_access_token'] ?? null),
            'webhook_verify_token' => $this->resolveSecretUpdate((string) PlatformSetting::getValue('whatsapp.webhook_verify_token', 'modrix-wa-verify'), $validated['webhook_verify_token'] ?? null),
        ]);

        return redirect()->back()->with('success', 'WhatsApp Cloud API configuration saved.');
    }

    public function updateSms(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'driver' => ['required', 'in:log,twilio,vonage,custom_http'],
            'from_number' => ['nullable', 'string', 'max:40'],
            'account_sid' => ['nullable', 'string', 'max:255'],
            'auth_token' => ['nullable', 'string', 'max:500'],
            'custom_endpoint' => ['nullable', 'url', 'max:500'],
            'custom_api_key' => ['nullable', 'string', 'max:500'],
        ]);

        PlatformSetting::setGroup(PlatformSetting::GROUP_SMS, [
            'enabled' => (bool) $validated['enabled'],
            'driver' => (string) $validated['driver'],
            'from_number' => trim((string) ($validated['from_number'] ?? '')),
            'account_sid' => trim((string) ($validated['account_sid'] ?? '')),
            'auth_token' => $this->resolveSecretUpdate((string) PlatformSetting::getValue('sms.auth_token', ''), $validated['auth_token'] ?? null),
            'custom_endpoint' => trim((string) ($validated['custom_endpoint'] ?? '')),
            'custom_api_key' => $this->resolveSecretUpdate((string) PlatformSetting::getValue('sms.custom_api_key', ''), $validated['custom_api_key'] ?? null),
        ]);

        return redirect()->back()->with('success', 'SMS Gateway configuration saved.');
    }

    public function sendTestSms(Request $request, SmsService $sms): RedirectResponse
    {
        $validated = $request->validate([
            'to' => ['required', 'string', 'max:40'],
            'message' => ['nullable', 'string', 'max:500'],
        ]);

        $platformName = (string) PlatformSetting::getValue('general.platform_name', 'ModrixCRM');
        $body = trim((string) ($validated['message'] ?? ''));
        if ($body === '') {
            $body = "Test SMS from {$platformName}: Your SMS gateway is configured and working.";
        }

        try {
            $log = $sms->send(
                toPhone: $validated['to'],
                message: $body,
                orgId: null,
                contactId: null,
                campaignId: null,
                sentBy: $request->user()?->id,
                throwOnError: true,
            );

            return redirect()->back()->with('success', "Test SMS sent to {$log->to_phone} via {$log->provider} driver.");
        } catch (Throwable $e) {
            return redirect()->back()->with('error', 'Test SMS failed: '.$e->getMessage());
        }
    }

    public function updateBroadcast(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'driver' => ['required', 'in:reverb,pusher'],
            'app_id' => ['nullable', 'string', 'max:120'],
            'app_key' => ['nullable', 'string', 'max:255'],
            'app_secret' => ['nullable', 'string', 'max:500'],
            'host' => ['nullable', 'string', 'max:255'],
            'port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'cluster' => ['nullable', 'string', 'max:40'],
            'force_tls' => ['required', 'boolean'],
        ]);

        PlatformSetting::setGroup(PlatformSetting::GROUP_BROADCAST, [
            'enabled' => (bool) $validated['enabled'],
            'driver' => (string) $validated['driver'],
            'app_id' => trim((string) ($validated['app_id'] ?? '')),
            'app_key' => trim((string) ($validated['app_key'] ?? '')),
            'app_secret' => $this->resolveSecretUpdate((string) PlatformSetting::getValue('broadcast.app_secret', ''), $validated['app_secret'] ?? null),
            'host' => trim((string) ($validated['host'] ?? '127.0.0.1')),
            'port' => (int) ($validated['port'] ?? 8080),
            'cluster' => trim((string) ($validated['cluster'] ?? 'mt1')),
            'force_tls' => (bool) $validated['force_tls'],
        ]);

        PlatformSetting::applyRuntimeConfig();

        return redirect()->back()->with('success', 'Real-time Broadcast (Echo) settings saved.');
    }

    public function updateModules(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'hidden' => ['present', 'array'],
            'hidden.*' => ['string', 'max:80'],
        ]);

        PlatformSetting::setHiddenModules($validated['hidden']);

        return redirect()->back()->with('success', 'Platform module visibility updated.');
    }

    private function resolveSecretUpdate(string $existing, ?string $incoming): string
    {
        if (! is_string($incoming)) {
            return $existing;
        }

        $trimmed = trim($incoming);
        if ($trimmed === '' || str_starts_with($trimmed, '••••')) {
            return $existing;
        }

        return $trimmed;
    }
}
