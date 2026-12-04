<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MeetingIntegration extends Model
{
    use BelongsToOrganization;

    public const PROVIDERS = ['zoom', 'google_meet', 'microsoft_teams'];

    public const AUTH_MODES = ['oauth', 'server_to_server', 'personal_link'];

    protected $fillable = [
        'org_id',
        'user_id',
        'provider',
        'name',
        'account_email',
        'auth_mode',
        'default_join_url',
        'credentials',
        'settings',
        'status',
        'is_active',
        'is_default',
        'last_tested_at',
        'last_error',
    ];

    protected $hidden = [
        'credentials',
    ];

    protected function casts(): array
    {
        return [
            'credentials' => 'encrypted:array',
            'settings' => 'array',
            'is_active' => 'boolean',
            'is_default' => 'boolean',
            'last_tested_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function providerLabel(string $provider): string
    {
        return match ($provider) {
            'zoom' => 'Zoom Meeting',
            'google_meet' => 'Google Meet',
            'microsoft_teams' => 'Microsoft Teams',
            default => ucfirst(str_replace('_', ' ', $provider)),
        };
    }

    /**
     * @return array<string, mixed>
     */
    public function toSafeArray(): array
    {
        $creds = $this->credentials ?? [];
        $settings = $this->settings ?? [];

        return [
            'id' => $this->id,
            'provider' => $this->provider,
            'provider_label' => self::providerLabel($this->provider),
            'name' => $this->name,
            'account_email' => $this->account_email,
            'auth_mode' => $this->auth_mode,
            'default_join_url' => $this->default_join_url,
            'status' => $this->status,
            'is_active' => (bool) $this->is_active,
            'is_default' => (bool) $this->is_default,
            'last_tested_at' => $this->last_tested_at?->toIso8601String(),
            'last_error' => $this->last_error,
            'has_oauth_tokens' => ! empty($creds['access_token']) || ! empty($creds['refresh_token']),
            'has_client_credentials' => ! empty($creds['client_id']) && ! empty($creds['client_secret']),
            'account_id' => $creds['account_id'] ?? null,
            'client_id' => $creds['client_id'] ?? null,
            'tenant_id' => $creds['tenant_id'] ?? 'common',
            'calendar_connection_id' => $creds['calendar_connection_id'] ?? null,
            'settings' => [
                'default_duration_minutes' => (int) ($settings['default_duration_minutes'] ?? 30),
                'waiting_room' => (bool) ($settings['waiting_room'] ?? true),
                'passcode_enabled' => (bool) ($settings['passcode_enabled'] ?? true),
                'auto_record' => (bool) ($settings['auto_record'] ?? false),
            ],
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
