<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Schema;

class PlatformSetting extends Model
{
    public const GROUP_GENERAL = 'general';

    public const GROUP_BRANDING = 'branding';

    public const GROUP_SMTP = 'smtp';

    public const GROUP_PAYMENT = 'payment';

    public const GROUP_CLOUDFLARE = 'cloudflare';

    public const GROUP_PLANS = 'plans';

    public const GROUP_AI = 'ai';

    public const GROUP_OAUTH = 'oauth';

    public const GROUP_ADS = 'ads';

    public const AI_PROVIDERS = [
        'claude',
        'openai',
        'deepseek',
        'kimi',
        'gemini',
    ];

    public const ENCRYPTED_KEYS = [
        'smtp.password',
        'payment.stripe_secret_key',
        'payment.stripe_webhook_secret',
        'payment.paypal_client_secret',
        'payment.razorpay_key_secret',
        'cloudflare.api_token',
        'ai.claude_api_key',
        'ai.openai_api_key',
        'ai.deepseek_api_key',
        'ai.kimi_api_key',
        'ai.gemini_api_key',
        'oauth.google_client_secret',
        'oauth.outlook_client_secret',
        'ads.meta_app_secret',
        'ads.meta_system_user_token',
        'ads.meta_webhook_verify_token',
        'ads.google_developer_token',
        'ads.google_client_secret',
        'ads.google_refresh_token',
    ];

    public const BOOLEAN_KEYS = [
        'general.allow_registration',
        'general.maintenance_mode',
        'payment.stripe_enabled',
        'payment.paypal_enabled',
        'payment.razorpay_enabled',
        'payment.manual_enabled',
        'cloudflare.enabled',
        'cloudflare.proxied',
        'ai.enabled',
        'ai.allow_workspace_override',
        'ai.claude_enabled',
        'ai.openai_enabled',
        'ai.deepseek_enabled',
        'ai.kimi_enabled',
        'ai.gemini_enabled',
        'oauth.google_enabled',
        'oauth.google_login_enabled',
        'oauth.google_sync_enabled',
        'oauth.outlook_enabled',
        'oauth.outlook_login_enabled',
        'oauth.outlook_sync_enabled',
        'ads.enabled',
        'ads.allow_workspace_custom_credentials',
        'ads.meta_enabled',
        'ads.google_enabled',
    ];

    public const JSON_KEYS = [
        'plans.free',
        'plans.pro',
        'plans.enterprise',
    ];

    protected $fillable = [
        'key',
        'group',
        'value',
        'is_encrypted',
    ];

    protected function casts(): array
    {
        return [
            'is_encrypted' => 'boolean',
        ];
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    public static function defaultGroups(): array
    {
        return [
            self::GROUP_GENERAL => [
                'platform_name' => 'ModrixCRM',
                'tagline' => 'AI-Native CRM & Project Delivery Platform',
                'base_domain' => 'modrixcrm.io',
                'support_email' => 'support@modrixcrm.io',
                'default_plan' => 'free',
                'allow_registration' => true,
                'maintenance_mode' => false,
                'maintenance_message' => 'We are performing scheduled maintenance. Please check back shortly.',
                'default_currency' => 'USD',
                'default_timezone' => 'UTC',
            ],
            self::GROUP_BRANDING => [
                'logo_light' => null,
                'logo_dark' => null,
                'favicon' => null,
            ],
            self::GROUP_SMTP => [
                'mailer' => 'log',
                'host' => '',
                'port' => '587',
                'encryption' => 'tls',
                'username' => '',
                'password' => '',
                'from_address' => 'noreply@modrixcrm.io',
                'from_name' => 'ModrixCRM',
            ],
            self::GROUP_PAYMENT => [
                'default_gateway' => 'stripe',
                'currency' => 'USD',
                'stripe_enabled' => false,
                'stripe_mode' => 'test',
                'stripe_public_key' => '',
                'stripe_secret_key' => '',
                'stripe_webhook_secret' => '',
                'paypal_enabled' => false,
                'paypal_mode' => 'sandbox',
                'paypal_client_id' => '',
                'paypal_client_secret' => '',
                'razorpay_enabled' => false,
                'razorpay_mode' => 'test',
                'razorpay_key_id' => '',
                'razorpay_key_secret' => '',
                'manual_enabled' => false,
                'manual_instructions' => '',
            ],
            self::GROUP_PLANS => [
                'free' => [
                    'name' => 'Free',
                    'tagline' => 'Essential CRM for small teams getting started.',
                    'price_monthly' => 0,
                    'price_yearly' => 0,
                    'seats_limit' => 5,
                    'ai_credits_limit' => 500,
                    'badge' => '',
                    'highlighted' => false,
                    'is_active' => true,
                    'features' => [
                        'Contacts, leads, companies & deal pipeline',
                        'Client portal for quotes & invoices',
                        'Projects, tasks & team activity stream',
                    ],
                ],
                'pro' => [
                    'name' => 'Pro',
                    'tagline' => 'Full CRM, AI insights & automation workflows.',
                    'price_monthly' => 49,
                    'price_yearly' => 490,
                    'seats_limit' => 25,
                    'ai_credits_limit' => 5000,
                    'badge' => 'Most Popular',
                    'highlighted' => true,
                    'is_active' => true,
                    'features' => [
                        'Everything in Free plus AI insights & summaries',
                        'Email sequences & workflow automations',
                        'API keys, webhooks & Ads ROI tracking',
                    ],
                ],
                'enterprise' => [
                    'name' => 'Enterprise',
                    'tagline' => 'Unlimited scale, security & dedicated support.',
                    'price_monthly' => 199,
                    'price_yearly' => 1990,
                    'seats_limit' => 100,
                    'ai_credits_limit' => 25000,
                    'badge' => 'Best Value',
                    'highlighted' => false,
                    'is_active' => true,
                    'features' => [
                        'Everything in Pro plus custom domains & SSL',
                        'Priority AI quota, audit logs & RBAC governance',
                        'Dedicated onboarding & enterprise SLA',
                    ],
                ],
            ],
            self::GROUP_CLOUDFLARE => [
                'enabled' => false,
                'mode' => 'sandbox',
                'api_token' => '',
                'zone_id' => '',
                'account_id' => '',
                'base_domain' => 'modrixcrm.io',
                'cname_target' => 'cname.modrixcrm.io',
                'fallback_origin' => 'origin.modrixcrm.io',
                'subdomain_ip' => '192.0.2.1',
                'proxied' => true,
                'ssl_mode' => 'strict',
            ],
            self::GROUP_AI => [
                'enabled' => true,
                'default_provider' => 'openai',
                'allow_workspace_override' => true,
                'temperature' => '0.4',
                'max_tokens' => '1024',
                'system_prompt_prefix' => '',
                'claude_enabled' => false,
                'claude_api_key' => '',
                'claude_model' => 'claude-sonnet-4-20250514',
                'claude_base_url' => 'https://api.anthropic.com/v1/messages',
                'openai_enabled' => true,
                'openai_api_key' => '',
                'openai_model' => 'gpt-4o-mini',
                'openai_base_url' => 'https://api.openai.com/v1/chat/completions',
                'deepseek_enabled' => false,
                'deepseek_api_key' => '',
                'deepseek_model' => 'deepseek-chat',
                'deepseek_base_url' => 'https://api.deepseek.com/v1/chat/completions',
                'kimi_enabled' => false,
                'kimi_api_key' => '',
                'kimi_model' => 'kimi-k3',
                'kimi_base_url' => 'https://api.moonshot.ai/v1/chat/completions',
                'gemini_enabled' => false,
                'gemini_api_key' => '',
                'gemini_model' => 'gemini-2.0-flash',
                'gemini_base_url' => 'https://generativelanguage.googleapis.com/v1beta',
            ],
            self::GROUP_OAUTH => [
                'google_enabled' => false,
                'google_client_id' => '',
                'google_client_secret' => '',
                'google_login_enabled' => false,
                'google_sync_enabled' => true,
                'outlook_enabled' => false,
                'outlook_client_id' => '',
                'outlook_client_secret' => '',
                'outlook_tenant_id' => 'common',
                'outlook_login_enabled' => false,
                'outlook_sync_enabled' => true,
            ],
            self::GROUP_ADS => [
                'enabled' => true,
                'allow_workspace_custom_credentials' => true,
                'default_attribution_window_days' => 30,
                'meta_enabled' => false,
                'meta_app_id' => '',
                'meta_app_secret' => '',
                'meta_marketing_api_version' => 'v21.0',
                'meta_system_user_token' => '',
                'meta_webhook_verify_token' => '',
                'google_enabled' => false,
                'google_developer_token' => '',
                'google_client_id' => '',
                'google_client_secret' => '',
                'google_manager_customer_id' => '',
                'google_refresh_token' => '',
            ],
        ];
    }

    /**
     * @return array<string, array{
     *     name: string,
     *     description: string,
     *     default_model: string,
     *     default_base_url: string,
     *     suggested_models: list<string>
     * }>
     */
    public static function aiProviderCatalog(): array
    {
        return [
            'claude' => [
                'name' => 'Anthropic Claude',
                'description' => 'Claude Sonnet 4, Claude 3.7 Sonnet, and Claude 3.5 Haiku via Anthropic Messages API.',
                'default_model' => 'claude-sonnet-4-20250514',
                'default_base_url' => 'https://api.anthropic.com/v1/messages',
                'suggested_models' => [
                    'claude-sonnet-4-20250514',
                    'claude-3-7-sonnet-latest',
                    'claude-3-5-haiku-latest',
                ],
            ],
            'openai' => [
                'name' => 'OpenAI',
                'description' => 'GPT-4o, GPT-4.1, and o3 reasoning models via OpenAI Chat Completions.',
                'default_model' => 'gpt-4o-mini',
                'default_base_url' => 'https://api.openai.com/v1/chat/completions',
                'suggested_models' => [
                    'gpt-4o-mini',
                    'gpt-4o',
                    'gpt-4.1-mini',
                    'gpt-4.1',
                    'o3-mini',
                ],
            ],
            'deepseek' => [
                'name' => 'DeepSeek',
                'description' => 'DeepSeek Chat and DeepSeek Reasoner via OpenAI-compatible endpoint.',
                'default_model' => 'deepseek-chat',
                'default_base_url' => 'https://api.deepseek.com/v1/chat/completions',
                'suggested_models' => [
                    'deepseek-chat',
                    'deepseek-reasoner',
                ],
            ],
            'kimi' => [
                'name' => 'Kimi K3 (Moonshot AI)',
                'description' => 'Kimi K3 & K2 long-context models via Moonshot AI Chat Completions.',
                'default_model' => 'kimi-k3',
                'default_base_url' => 'https://api.moonshot.ai/v1/chat/completions',
                'suggested_models' => [
                    'kimi-k3',
                    'kimi-k2-0711-preview',
                    'moonshot-v1-128k',
                ],
            ],
            'gemini' => [
                'name' => 'Google Gemini',
                'description' => 'Gemini 2.0 & 2.5 Flash/Pro models via Google Generative Language API.',
                'default_model' => 'gemini-2.0-flash',
                'default_base_url' => 'https://generativelanguage.googleapis.com/v1beta',
                'suggested_models' => [
                    'gemini-2.0-flash',
                    'gemini-2.5-flash',
                    'gemini-2.5-pro',
                ],
            ],
        ];
    }

    /**
     * @return array{
     *     enabled: bool,
     *     default_provider: string,
     *     allow_workspace_override: bool,
     *     temperature: float,
     *     max_tokens: int,
     *     system_prompt_prefix: string,
     *     providers: list<array<string, mixed>>
     * }
     */
    public static function aiConfig(bool $masked = true): array
    {
        $ai = self::getGroup(self::GROUP_AI);
        $catalog = self::aiProviderCatalog();
        $defaultProvider = (string) ($ai['default_provider'] ?? 'openai');
        if (! in_array($defaultProvider, self::AI_PROVIDERS, true)) {
            $defaultProvider = 'openai';
        }

        $providers = [];
        foreach (self::AI_PROVIDERS as $id) {
            $meta = $catalog[$id];
            $apiKey = trim((string) ($ai["{$id}_api_key"] ?? ''));
            $model = trim((string) ($ai["{$id}_model"] ?? ''));
            $baseUrl = trim((string) ($ai["{$id}_base_url"] ?? ''));

            $entry = [
                'id' => $id,
                'name' => $meta['name'],
                'description' => $meta['description'],
                'enabled' => (bool) ($ai["{$id}_enabled"] ?? false),
                'model' => $model !== '' ? $model : $meta['default_model'],
                'default_model' => $meta['default_model'],
                'suggested_models' => $meta['suggested_models'],
                'base_url' => $baseUrl !== '' ? $baseUrl : $meta['default_base_url'],
                'default_base_url' => $meta['default_base_url'],
                'has_key' => $apiKey !== '',
                'key_preview' => self::maskSecret($apiKey) ?? '',
            ];

            if (! $masked) {
                $entry['api_key'] = $apiKey;
            }

            $providers[] = $entry;
        }

        return [
            'enabled' => (bool) ($ai['enabled'] ?? true),
            'default_provider' => $defaultProvider,
            'allow_workspace_override' => (bool) ($ai['allow_workspace_override'] ?? true),
            'temperature' => max(0.0, min(2.0, (float) ($ai['temperature'] ?? 0.4))),
            'max_tokens' => max(64, min(32768, (int) ($ai['max_tokens'] ?? 1024))),
            'system_prompt_prefix' => (string) ($ai['system_prompt_prefix'] ?? ''),
            'providers' => $providers,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function oauthConfig(bool $masked = false): array
    {
        $oauth = self::getGroup(self::GROUP_OAUTH);

        $googleEnabled = (bool) ($oauth['google_enabled'] ?? false);
        $googleClientId = trim((string) ($oauth['google_client_id'] ?? ''));
        $googleClientSecret = trim((string) ($oauth['google_client_secret'] ?? ''));
        $googleLoginEnabled = (bool) ($oauth['google_login_enabled'] ?? false);
        $googleSyncEnabled = (bool) ($oauth['google_sync_enabled'] ?? true);

        $outlookEnabled = (bool) ($oauth['outlook_enabled'] ?? false);
        $outlookClientId = trim((string) ($oauth['outlook_client_id'] ?? ''));
        $outlookClientSecret = trim((string) ($oauth['outlook_client_secret'] ?? ''));
        $outlookTenantId = trim((string) ($oauth['outlook_tenant_id'] ?? ''));
        if ($outlookTenantId === '') {
            $outlookTenantId = 'common';
        }
        $outlookLoginEnabled = (bool) ($oauth['outlook_login_enabled'] ?? false);
        $outlookSyncEnabled = (bool) ($oauth['outlook_sync_enabled'] ?? true);

        $result = [
            'google_enabled' => $googleEnabled,
            'google_client_id' => $googleClientId,
            'google_has_secret' => $googleClientSecret !== '',
            'google_client_secret_preview' => self::maskSecret($googleClientSecret) ?? '',
            'google_login_enabled' => $googleLoginEnabled,
            'google_sync_enabled' => $googleSyncEnabled,
            'google_configured' => $googleEnabled && $googleClientId !== '' && $googleClientSecret !== '',
            'outlook_enabled' => $outlookEnabled,
            'outlook_client_id' => $outlookClientId,
            'outlook_has_secret' => $outlookClientSecret !== '',
            'outlook_client_secret_preview' => self::maskSecret($outlookClientSecret) ?? '',
            'outlook_tenant_id' => $outlookTenantId,
            'outlook_login_enabled' => $outlookLoginEnabled,
            'outlook_sync_enabled' => $outlookSyncEnabled,
            'outlook_configured' => $outlookEnabled && $outlookClientId !== '' && $outlookClientSecret !== '',
        ];

        if (! $masked) {
            $result['google_client_secret'] = $googleClientSecret;
            $result['outlook_client_secret'] = $outlookClientSecret;
        }

        return $result;
    }

    /**
     * @return array<string, mixed>
     */
    public static function adsConfig(bool $masked = true): array
    {
        $ads = self::getGroup(self::GROUP_ADS);

        $metaEnabled = (bool) ($ads['meta_enabled'] ?? false);
        $metaAppId = trim((string) ($ads['meta_app_id'] ?? ''));
        $metaAppSecret = trim((string) ($ads['meta_app_secret'] ?? ''));
        $metaApiVersion = trim((string) ($ads['meta_marketing_api_version'] ?? 'v21.0')) ?: 'v21.0';
        $metaToken = trim((string) ($ads['meta_system_user_token'] ?? ''));
        $metaVerifyToken = trim((string) ($ads['meta_webhook_verify_token'] ?? ''));

        $googleEnabled = (bool) ($ads['google_enabled'] ?? false);
        $googleDeveloperToken = trim((string) ($ads['google_developer_token'] ?? ''));
        $googleClientId = trim((string) ($ads['google_client_id'] ?? ''));
        $googleClientSecret = trim((string) ($ads['google_client_secret'] ?? ''));
        $googleManagerCustomerId = trim((string) ($ads['google_manager_customer_id'] ?? ''));
        $googleRefreshToken = trim((string) ($ads['google_refresh_token'] ?? ''));

        $metaConfigured = $metaEnabled && ($metaToken !== '' || ($metaAppId !== '' && $metaAppSecret !== ''));
        $googleConfigured = $googleEnabled && $googleDeveloperToken !== '' && ($googleRefreshToken !== '' || ($googleClientId !== '' && $googleClientSecret !== ''));

        $result = [
            'enabled' => (bool) ($ads['enabled'] ?? true),
            'allow_workspace_custom_credentials' => (bool) ($ads['allow_workspace_custom_credentials'] ?? true),
            'default_attribution_window_days' => max(1, min(90, (int) ($ads['default_attribution_window_days'] ?? 30))),
            'meta_enabled' => $metaEnabled,
            'meta_app_id' => $metaAppId,
            'meta_has_app_secret' => $metaAppSecret !== '',
            'meta_app_secret_preview' => self::maskSecret($metaAppSecret) ?? '',
            'meta_marketing_api_version' => $metaApiVersion,
            'meta_has_system_user_token' => $metaToken !== '',
            'meta_system_user_token_preview' => self::maskSecret($metaToken) ?? '',
            'meta_has_webhook_verify_token' => $metaVerifyToken !== '',
            'meta_webhook_verify_token_preview' => self::maskSecret($metaVerifyToken) ?? '',
            'meta_configured' => $metaConfigured,
            'google_enabled' => $googleEnabled,
            'google_has_developer_token' => $googleDeveloperToken !== '',
            'google_developer_token_preview' => self::maskSecret($googleDeveloperToken) ?? '',
            'google_client_id' => $googleClientId,
            'google_has_client_secret' => $googleClientSecret !== '',
            'google_client_secret_preview' => self::maskSecret($googleClientSecret) ?? '',
            'google_manager_customer_id' => $googleManagerCustomerId,
            'google_has_refresh_token' => $googleRefreshToken !== '',
            'google_refresh_token_preview' => self::maskSecret($googleRefreshToken) ?? '',
            'google_configured' => $googleConfigured,
        ];

        if (! $masked) {
            $result['meta_app_secret'] = $metaAppSecret;
            $result['meta_system_user_token'] = $metaToken;
            $result['meta_webhook_verify_token'] = $metaVerifyToken;
            $result['google_developer_token'] = $googleDeveloperToken;
            $result['google_client_secret'] = $googleClientSecret;
            $result['google_refresh_token'] = $googleRefreshToken;
        }

        return $result;
    }

    /**
     * Public-safe summary of platform Ads APIs exposed to tenant workspaces (zero secrets).
     *
     * @return array<string, mixed>
     */
    public static function workspaceAdsPlatformSummary(): array
    {
        $cfg = self::adsConfig(true);

        return [
            'enabled' => $cfg['enabled'],
            'allow_workspace_custom_credentials' => $cfg['allow_workspace_custom_credentials'],
            'default_attribution_window_days' => $cfg['default_attribution_window_days'],
            'meta_enabled' => $cfg['meta_enabled'],
            'meta_configured' => $cfg['meta_configured'],
            'meta_oauth_ready' => $cfg['enabled'] && $cfg['meta_enabled'] && $cfg['meta_app_id'] !== '' && $cfg['meta_has_app_secret'],
            'meta_app_id' => $cfg['meta_app_id'],
            'meta_marketing_api_version' => $cfg['meta_marketing_api_version'],
            'google_enabled' => $cfg['google_enabled'],
            'google_configured' => $cfg['google_configured'],
            'google_oauth_ready' => $cfg['enabled'] && $cfg['google_enabled'] && $cfg['google_client_id'] !== '' && $cfg['google_has_client_secret'],
            'google_client_id' => $cfg['google_client_id'],
            'google_manager_customer_id' => $cfg['google_manager_customer_id'],
        ];
    }

    public static function defaultForKey(string $key): mixed
    {
        if (! str_contains($key, '.')) {
            return null;
        }

        [$group, $field] = explode('.', $key, 2);

        return self::defaultGroups()[$group][$field] ?? null;
    }

    public static function getValue(string $key, mixed $default = null): mixed
    {
        try {
            $record = static::query()->where('key', $key)->first();
        } catch (\Throwable) {
            return $default ?? self::defaultForKey($key);
        }

        if (! $record) {
            return $default ?? self::defaultForKey($key);
        }

        $raw = $record->value;

        if ($record->is_encrypted && is_string($raw) && $raw !== '') {
            try {
                $raw = Crypt::decryptString($raw);
            } catch (\Throwable) {
                $raw = '';
            }
        }

        return self::castValue($key, $raw);
    }

    public static function getBool(string $key, bool $default = false): bool
    {
        $value = self::getValue($key, $default);

        if (is_bool($value)) {
            return $value;
        }

        return filter_var($value, FILTER_VALIDATE_BOOLEAN);
    }

    /**
     * @param  array<string, mixed>  $default
     * @return array<string, mixed>
     */
    public static function getJson(string $key, array $default = []): array
    {
        $value = self::getValue($key, $default);

        if (is_array($value)) {
            return $value;
        }

        if (is_string($value) && $value !== '') {
            $decoded = json_decode($value, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        return $default;
    }

    public static function setValue(string $key, mixed $value, ?string $group = null, ?bool $encrypt = null): self
    {
        $resolvedGroup = $group;
        if ($resolvedGroup === null) {
            $resolvedGroup = str_contains($key, '.') ? explode('.', $key, 2)[0] : self::GROUP_GENERAL;
        }

        $shouldEncrypt = $encrypt ?? in_array($key, self::ENCRYPTED_KEYS, true);

        $serialized = self::serializeValue($value);
        if ($shouldEncrypt && is_string($serialized) && $serialized !== '') {
            $serialized = Crypt::encryptString($serialized);
        }

        return static::query()->updateOrCreate(
            ['key' => $key],
            [
                'group' => $resolvedGroup,
                'value' => $serialized,
                'is_encrypted' => $shouldEncrypt,
            ]
        );
    }

    /**
     * @return array<string, mixed>
     */
    public static function getGroup(string $group, bool $withDefaults = true): array
    {
        $result = $withDefaults ? (self::defaultGroups()[$group] ?? []) : [];

        try {
            $records = static::query()->where('group', $group)->get();
        } catch (\Throwable) {
            return $result;
        }

        $prefix = $group.'.';

        foreach ($records as $record) {
            $shortKey = str_starts_with($record->key, $prefix)
                ? substr($record->key, strlen($prefix))
                : $record->key;

            $raw = $record->value;
            if ($record->is_encrypted && is_string($raw) && $raw !== '') {
                try {
                    $raw = Crypt::decryptString($raw);
                } catch (\Throwable) {
                    $raw = '';
                }
            }

            $result[$shortKey] = self::castValue($record->key, $raw);
        }

        return $result;
    }

    /**
     * @param  array<string, mixed>  $values
     * @param  array<int, string>|null  $encryptedKeys
     */
    public static function setGroup(string $group, array $values, ?array $encryptedKeys = null): void
    {
        foreach ($values as $field => $value) {
            $fullKey = str_contains((string) $field, '.') ? (string) $field : "{$group}.{$field}";
            $encrypt = $encryptedKeys !== null
                ? (in_array($field, $encryptedKeys, true) || in_array($fullKey, $encryptedKeys, true))
                : null;

            self::setValue($fullKey, $value, $group, $encrypt);
        }
    }

    /**
     * @return array{
     *     app_name: string,
     *     tagline: string,
     *     logo_url: string|null,
     *     dark_logo_url: string|null,
     *     favicon_url: string|null,
     *     base_domain: string
     * }
     */
    public static function branding(): array
    {
        $general = self::getGroup(self::GROUP_GENERAL);
        $branding = self::getGroup(self::GROUP_BRANDING);
        $cloudflareBase = self::getValue('cloudflare.base_domain');

        return [
            'app_name' => (string) (($general['platform_name'] ?? '') !== '' ? $general['platform_name'] : config('app.name', 'ModrixCRM')),
            'tagline' => (string) ($general['tagline'] ?? 'AI-Native CRM & Project Delivery Platform'),
            'logo_url' => self::resolveAssetUrl(is_string($branding['logo_light'] ?? null) ? $branding['logo_light'] : null),
            'dark_logo_url' => self::resolveAssetUrl(is_string($branding['logo_dark'] ?? null) ? $branding['logo_dark'] : null),
            'favicon_url' => self::resolveAssetUrl(is_string($branding['favicon'] ?? null) ? $branding['favicon'] : null),
            'base_domain' => (string) (($general['base_domain'] ?? '') !== '' ? $general['base_domain'] : ($cloudflareBase ?? '')),
        ];
    }

    public static function resolveAssetUrl(?string $path): ?string
    {
        if (! is_string($path) || trim($path) === '') {
            return null;
        }

        $trimmed = trim($path);
        if (str_starts_with($trimmed, 'http://') || str_starts_with($trimmed, 'https://') || str_starts_with($trimmed, '/')) {
            return $trimmed;
        }

        return '/branding/'.basename($trimmed);
    }

    public static function maskSecret(?string $value): ?string
    {
        if (! is_string($value) || $value === '') {
            return null;
        }

        if (strlen($value) <= 4) {
            return str_repeat('•', 8);
        }

        return '••••••••'.substr($value, -4);
    }

    public static function applyRuntimeConfig(): void
    {
        try {
            if (! Schema::hasTable('platform_settings')) {
                return;
            }

            $general = self::getGroup(self::GROUP_GENERAL);
            $smtp = self::getGroup(self::GROUP_SMTP);

            if (! empty($general['platform_name'])) {
                config(['app.name' => (string) $general['platform_name']]);
            }

            $mailer = (string) ($smtp['mailer'] ?? '');
            if (! app()->runningUnitTests() && in_array($mailer, ['smtp', 'log', 'sendmail', 'array'], true)) {
                config(['mail.default' => $mailer]);
            }

            if (! empty($smtp['host'])) {
                config(['mail.mailers.smtp.host' => (string) $smtp['host']]);
            }

            if (! empty($smtp['port'])) {
                config(['mail.mailers.smtp.port' => (int) $smtp['port']]);
            }

            $encryption = strtolower((string) ($smtp['encryption'] ?? ''));
            if ($encryption === 'ssl') {
                config(['mail.mailers.smtp.scheme' => 'smtps']);
            } elseif ($encryption === 'tls') {
                config(['mail.mailers.smtp.scheme' => 'smtp']);
            } elseif ($encryption === 'none') {
                config(['mail.mailers.smtp.scheme' => null]);
            }

            if (array_key_exists('username', $smtp) && $smtp['username'] !== '' && $smtp['username'] !== null) {
                config(['mail.mailers.smtp.username' => (string) $smtp['username']]);
            }

            if (array_key_exists('password', $smtp) && $smtp['password'] !== '' && $smtp['password'] !== null) {
                config(['mail.mailers.smtp.password' => (string) $smtp['password']]);
            }

            if (! empty($smtp['from_address'])) {
                config(['mail.from.address' => (string) $smtp['from_address']]);
            }

            if (! empty($smtp['from_name'])) {
                config(['mail.from.name' => (string) $smtp['from_name']]);
            }

            $ai = self::getGroup(self::GROUP_AI);
            if (! empty($ai['openai_api_key']) && empty(config('services.openai.key'))) {
                config(['services.openai.key' => (string) $ai['openai_api_key']]);
            }
            if (! empty($ai['gemini_api_key']) && empty(config('services.gemini.key'))) {
                config(['services.gemini.key' => (string) $ai['gemini_api_key']]);
            }
        } catch (\Throwable) {
            // Safely ignore when database or table is not yet ready (e.g. initial migrations).
        }
    }

    /**
     * Normalized subscription plan definitions keyed by tier slug.
     *
     * @return array<string, array{
     *     key: string,
     *     id: string,
     *     name: string,
     *     tagline: string,
     *     price_monthly: float,
     *     price_yearly: float,
     *     seats_limit: int,
     *     ai_credits_limit: int,
     *     badge: string,
     *     highlighted: bool,
     *     is_active: bool,
     *     features: list<string>
     * }>
     */
    public static function plansConfig(): array
    {
        $stored = self::getGroup(self::GROUP_PLANS);
        $defaults = self::defaultGroups()[self::GROUP_PLANS];
        $plans = [];

        foreach (['free', 'pro', 'enterprise'] as $tier) {
            $raw = is_array($stored[$tier] ?? null) ? $stored[$tier] : [];
            $default = $defaults[$tier];

            $rawFeatures = $raw['features'] ?? $default['features'] ?? [];
            if (is_string($rawFeatures)) {
                $rawFeatures = preg_split('/\r\n|\r|\n/', $rawFeatures) ?: [];
            }

            $features = array_values(array_filter(array_map(
                static fn (mixed $item): string => trim((string) $item),
                is_array($rawFeatures) ? $rawFeatures : []
            ), static fn (string $line): bool => $line !== ''));

            $plans[$tier] = [
                'key' => $tier,
                'id' => $tier,
                'name' => trim((string) ($raw['name'] ?? $default['name'])) ?: (string) $default['name'],
                'tagline' => trim((string) ($raw['tagline'] ?? $default['tagline'] ?? '')),
                'price_monthly' => (float) ($raw['price_monthly'] ?? $default['price_monthly']),
                'price_yearly' => (float) ($raw['price_yearly'] ?? $default['price_yearly']),
                'seats_limit' => max(1, (int) ($raw['seats_limit'] ?? $default['seats_limit'])),
                'ai_credits_limit' => max(0, (int) ($raw['ai_credits_limit'] ?? $default['ai_credits_limit'])),
                'badge' => trim((string) ($raw['badge'] ?? $default['badge'] ?? '')),
                'highlighted' => array_key_exists('highlighted', $raw)
                    ? filter_var($raw['highlighted'], FILTER_VALIDATE_BOOLEAN)
                    : (bool) ($default['highlighted'] ?? false),
                'is_active' => array_key_exists('is_active', $raw)
                    ? filter_var($raw['is_active'], FILTER_VALIDATE_BOOLEAN)
                    : (bool) ($default['is_active'] ?? true),
                'features' => $features,
            ];
        }

        return $plans;
    }

    /**
     * Persist partial or full updates for Free / Pro / Enterprise subscription plans.
     *
     * @param  array<string, mixed>  $incomingPlans
     * @return array<string, array<string, mixed>>
     */
    public static function updatePlans(array $incomingPlans): array
    {
        $existing = self::plansConfig();
        $updated = [];

        foreach (['free', 'pro', 'enterprise'] as $tier) {
            $base = $existing[$tier];
            $incoming = is_array($incomingPlans[$tier] ?? null) ? $incomingPlans[$tier] : [];

            $features = $base['features'];
            if (array_key_exists('features', $incoming)) {
                $rawFeatures = $incoming['features'];
                if (is_string($rawFeatures)) {
                    $rawFeatures = preg_split('/\r\n|\r|\n/', $rawFeatures) ?: [];
                }
                if (is_array($rawFeatures)) {
                    $features = array_values(array_filter(array_map(
                        static fn (mixed $item): string => trim((string) $item),
                        $rawFeatures
                    ), static fn (string $line): bool => $line !== ''));
                }
            }

            $updated[$tier] = [
                'name' => array_key_exists('name', $incoming)
                    ? (trim((string) $incoming['name']) ?: $base['name'])
                    : $base['name'],
                'tagline' => array_key_exists('tagline', $incoming)
                    ? trim((string) $incoming['tagline'])
                    : $base['tagline'],
                'price_monthly' => (float) ($incoming['price_monthly'] ?? $base['price_monthly']),
                'price_yearly' => (float) ($incoming['price_yearly'] ?? $base['price_yearly']),
                'seats_limit' => max(1, (int) ($incoming['seats_limit'] ?? $base['seats_limit'])),
                'ai_credits_limit' => max(0, (int) ($incoming['ai_credits_limit'] ?? $base['ai_credits_limit'])),
                'badge' => array_key_exists('badge', $incoming)
                    ? trim((string) $incoming['badge'])
                    : $base['badge'],
                'highlighted' => array_key_exists('highlighted', $incoming)
                    ? filter_var($incoming['highlighted'], FILTER_VALIDATE_BOOLEAN)
                    : $base['highlighted'],
                'is_active' => array_key_exists('is_active', $incoming)
                    ? filter_var($incoming['is_active'], FILTER_VALIDATE_BOOLEAN)
                    : $base['is_active'],
                'features' => $features,
            ];
        }

        self::setGroup(self::GROUP_PLANS, $updated);

        return self::plansConfig();
    }

    /**
     * Initial plan and quota limits used when provisioning new workspaces.
     *
     * @return array{plan: string, seats_limit: int, ai_credits_limit: int}
     */
    public static function defaultPlanProvisioning(): array
    {
        $plans = self::plansConfig();
        $defaultPlan = (string) self::getValue('general.default_plan', 'free');
        $tier = array_key_exists($defaultPlan, $plans) ? $defaultPlan : 'free';
        $selected = $plans[$tier];

        return [
            'plan' => $tier,
            'seats_limit' => (int) $selected['seats_limit'],
            'ai_credits_limit' => (int) $selected['ai_credits_limit'],
        ];
    }

    private static function serializeValue(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        if (is_bool($value)) {
            return $value ? '1' : '0';
        }

        if (is_array($value)) {
            $encoded = json_encode($value);

            return $encoded === false ? null : $encoded;
        }

        return (string) $value;
    }

    private static function castValue(string $key, mixed $raw): mixed
    {
        if ($raw === null) {
            return null;
        }

        if (in_array($key, self::BOOLEAN_KEYS, true)) {
            return filter_var($raw, FILTER_VALIDATE_BOOLEAN);
        }

        if (in_array($key, self::JSON_KEYS, true)) {
            if (is_array($raw)) {
                return $raw;
            }

            $decoded = json_decode((string) $raw, true);

            return is_array($decoded) ? $decoded : [];
        }

        return $raw;
    }
}
