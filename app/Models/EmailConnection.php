<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EmailConnection extends Model
{
    use BelongsToOrganization;

    public const PROVIDERS = ['outlook', 'gmail', 'imap'];

    public const AUTH_TYPES = ['oauth', 'app_password', 'imap_password'];

    protected $fillable = [
        'org_id',
        'user_id',
        'provider',
        'name',
        'email_address',
        'auth_type',
        'imap_host',
        'imap_port',
        'imap_encryption',
        'smtp_host',
        'smtp_port',
        'smtp_encryption',
        'folder',
        'sync_interval_minutes',
        'auto_log_to_contacts',
        'auto_create_leads',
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
            'imap_port' => 'integer',
            'smtp_port' => 'integer',
            'sync_interval_minutes' => 'integer',
            'auto_log_to_contacts' => 'boolean',
            'auto_create_leads' => 'boolean',
            'is_active' => 'boolean',
            'last_sync_count' => 'integer',
            'last_synced_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function syncedEmails(): HasMany
    {
        return $this->hasMany(SyncedEmail::class);
    }

    /**
     * Provider host/port defaults for Outlook, Gmail, and generic IMAP.
     *
     * @return array<string, mixed>
     */
    public static function providerDefaults(string $provider): array
    {
        return match ($provider) {
            'outlook' => [
                'imap_host' => 'outlook.office365.com',
                'imap_port' => 993,
                'imap_encryption' => 'ssl',
                'smtp_host' => 'smtp.office365.com',
                'smtp_port' => 587,
                'smtp_encryption' => 'tls',
            ],
            'gmail' => [
                'imap_host' => 'imap.gmail.com',
                'imap_port' => 993,
                'imap_encryption' => 'ssl',
                'smtp_host' => 'smtp.gmail.com',
                'smtp_port' => 587,
                'smtp_encryption' => 'tls',
            ],
            default => [
                'imap_host' => '',
                'imap_port' => 993,
                'imap_encryption' => 'ssl',
                'smtp_host' => '',
                'smtp_port' => 587,
                'smtp_encryption' => 'tls',
            ],
        };
    }

    /**
     * Public-safe representation without exposing raw passwords or OAuth secrets.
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
            'email_address' => $this->email_address,
            'auth_type' => $this->auth_type,
            'imap_host' => $this->imap_host,
            'imap_port' => $this->imap_port,
            'imap_encryption' => $this->imap_encryption,
            'smtp_host' => $this->smtp_host,
            'smtp_port' => $this->smtp_port,
            'smtp_encryption' => $this->smtp_encryption,
            'folder' => $this->folder,
            'sync_interval_minutes' => $this->sync_interval_minutes,
            'auto_log_to_contacts' => $this->auto_log_to_contacts,
            'auto_create_leads' => $this->auto_create_leads,
            'status' => $this->status,
            'is_active' => $this->is_active,
            'last_synced_at' => $this->last_synced_at?->toIso8601String(),
            'last_sync_count' => $this->last_sync_count,
            'last_error' => $this->last_error,
            'has_oauth_tokens' => ! empty($creds['access_token']) || ! empty($creds['refresh_token']),
            'has_client_credentials' => ! empty($creds['client_id']) && ! empty($creds['client_secret']),
            'has_password' => ! empty($creds['password']),
            'client_id' => $creds['client_id'] ?? null,
            'tenant_id' => $creds['tenant_id'] ?? 'common',
            'synced_count' => $this->synced_emails_count ?? $this->syncedEmails()->count(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
};
