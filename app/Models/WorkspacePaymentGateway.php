<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkspacePaymentGateway extends Model
{
    use BelongsToOrganization;

    public const PROVIDERS = [
        'stripe',
        'paypal',
        'razorpay',
        'square',
        'paddle',
        'manual',
    ];

    public const PROVIDER_LABELS = [
        'stripe' => 'Stripe',
        'paypal' => 'PayPal',
        'razorpay' => 'Razorpay',
        'square' => 'Square',
        'paddle' => 'Paddle',
        'manual' => 'Bank Transfer / Manual',
    ];

    protected $fillable = [
        'org_id',
        'provider',
        'display_name',
        'mode',
        'is_enabled',
        'is_default',
        'credentials',
        'supported_currencies',
        'last_tested_at',
        'last_test_status',
        'last_test_message',
    ];

    protected $hidden = [
        'credentials',
    ];

    protected function casts(): array
    {
        return [
            'is_enabled' => 'boolean',
            'is_default' => 'boolean',
            'credentials' => 'encrypted:array',
            'supported_currencies' => 'array',
            'last_tested_at' => 'datetime',
        ];
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'workspace_payment_gateway_id');
    }

    public function paymentSessions(): HasMany
    {
        return $this->hasMany(InvoicePaymentSession::class, 'workspace_payment_gateway_id');
    }

    public function providerLabel(): string
    {
        return self::PROVIDER_LABELS[$this->provider] ?? ucfirst($this->provider);
    }

    /**
     * Return safe, secret-masked gateway payload for Inertia & API responses.
     *
     * @return array<string, mixed>
     */
    public function toMaskedArray(): array
    {
        $creds = is_array($this->credentials) ? $this->credentials : [];

        $publicFields = [
            'publishable_key' => (string) ($creds['publishable_key'] ?? ''),
            'client_id' => (string) ($creds['client_id'] ?? ''),
            'key_id' => (string) ($creds['key_id'] ?? ''),
            'application_id' => (string) ($creds['application_id'] ?? ''),
            'location_id' => (string) ($creds['location_id'] ?? ''),
            'vendor_id' => (string) ($creds['vendor_id'] ?? ''),
            'instructions' => (string) ($creds['instructions'] ?? ''),
            'account_label' => (string) ($creds['account_label'] ?? ''),
        ];

        $secretValue = (string) (
            $creds['secret_key']
            ?? $creds['client_secret']
            ?? $creds['key_secret']
            ?? $creds['access_token']
            ?? $creds['api_key']
            ?? ''
        );
        $webhookSecret = (string) ($creds['webhook_secret'] ?? '');

        $fallbackCurrency = strtoupper((string) ($this->organization?->resolvedSettings()['default_currency'] ?? $this->organization?->currency ?? 'USD'));

        return [
            'id' => $this->id,
            'org_id' => $this->org_id,
            'provider' => $this->provider,
            'provider_label' => $this->providerLabel(),
            'display_name' => $this->display_name,
            'mode' => $this->mode === 'live' ? 'live' : 'sandbox',
            'is_enabled' => (bool) $this->is_enabled,
            'is_default' => (bool) $this->is_default,
            'supported_currencies' => ! empty($this->supported_currencies) ? $this->supported_currencies : [$fallbackCurrency],
            'public_fields' => $publicFields,
            'has_secret' => $secretValue !== '',
            'secret_preview' => PlatformSetting::maskSecret($secretValue) ?? '',
            'has_webhook_secret' => $webhookSecret !== '',
            'webhook_secret_preview' => PlatformSetting::maskSecret($webhookSecret) ?? '',
            'webhook_url' => url("/webhooks/workspace-payments/{$this->id}"),
            'last_tested_at' => $this->last_tested_at?->toIso8601String(),
            'last_test_status' => $this->last_test_status,
            'last_test_message' => $this->last_test_message,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }

    /**
     * Minimal public payload for customer-facing invoice checkout.
     *
     * @return array<string, mixed>
     */
    public function toPublicCheckoutArray(): array
    {
        $creds = is_array($this->credentials) ? $this->credentials : [];
        $fallbackCurrency = strtoupper((string) ($this->organization?->resolvedSettings()['default_currency'] ?? $this->organization?->currency ?? 'USD'));

        return [
            'id' => $this->id,
            'provider' => $this->provider,
            'provider_label' => $this->providerLabel(),
            'display_name' => $this->display_name,
            'mode' => $this->mode === 'live' ? 'live' : 'sandbox',
            'is_default' => (bool) $this->is_default,
            'supported_currencies' => ! empty($this->supported_currencies) ? $this->supported_currencies : [$fallbackCurrency],
            'instructions' => $this->provider === 'manual' ? (string) ($creds['instructions'] ?? '') : null,
        ];
    }
}
