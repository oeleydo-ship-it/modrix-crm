<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CalendarConnection extends Model
{
    use BelongsToOrganization;

    public const PROVIDERS = ['outlook', 'google', 'icloud', 'ics', 'caldav'];

    public const DIRECTIONS = ['pull', 'push', 'bidirectional'];

    protected $fillable = [
        'org_id',
        'user_id',
        'provider',
        'name',
        'account_email',
        'external_calendar_id',
        'feed_url',
        'sync_direction',
        'default_event_type',
        'sync_interval_minutes',
        'credentials',
        'status',
        'is_active',
        'last_synced_at',
        'last_sync_count',
        'last_error',
    ];

    protected $hidden = [
        'credentials',
    ];

    protected function casts(): array
    {
        return [
            'credentials' => 'encrypted:array',
            'is_active' => 'boolean',
            'sync_interval_minutes' => 'integer',
            'last_sync_count' => 'integer',
            'last_synced_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(Event::class);
    }

    /**
     * Public-safe representation without exposing raw OAuth secrets or passwords.
     *
     * @return array<string, mixed>
     */
    public function toSafeArray(): array
    {
        $creds = $this->credentials ?? [];

        return [
            'id' => $this->id,
            'provider' => $this->provider,
            'name' => $this->name,
            'account_email' => $this->account_email,
            'external_calendar_id' => $this->external_calendar_id,
            'feed_url' => $this->feed_url,
            'sync_direction' => $this->sync_direction,
            'default_event_type' => $this->default_event_type,
            'sync_interval_minutes' => $this->sync_interval_minutes,
            'status' => $this->status,
            'is_active' => $this->is_active,
            'last_synced_at' => $this->last_synced_at?->toIso8601String(),
            'last_sync_count' => $this->last_sync_count,
            'last_error' => $this->last_error,
            'has_oauth_tokens' => ! empty($creds['access_token']) || ! empty($creds['refresh_token']),
            'has_client_credentials' => ! empty($creds['client_id']) && ! empty($creds['client_secret']),
            'client_id' => $creds['client_id'] ?? null,
            'tenant_id' => $creds['tenant_id'] ?? 'common',
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
};
