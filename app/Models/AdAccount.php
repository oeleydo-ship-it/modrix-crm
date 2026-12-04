<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Crypt;

class AdAccount extends Model
{
    use BelongsToOrganization;

    public const PLATFORMS = ['meta', 'google'];

    public const CONNECTION_MODES = ['superadmin', 'custom'];

    public const STATUSES = ['connected', 'paused', 'error'];

    protected $fillable = [
        'org_id',
        'ad_website_id',
        'platform',
        'connection_mode',
        'name',
        'external_account_id',
        'currency',
        'timezone',
        'pixel_or_tag_id',
        'access_token_encrypted',
        'refresh_token_encrypted',
        'status',
        'last_synced_at',
        'last_error',
        'created_by',
    ];

    protected $hidden = [
        'access_token_encrypted',
        'refresh_token_encrypted',
    ];

    protected $appends = [
        'has_custom_token',
        'token_preview',
    ];

    protected function casts(): array
    {
        return [
            'last_synced_at' => 'datetime',
        ];
    }

    public function getHasCustomTokenAttribute(): bool
    {
        return is_string($this->access_token_encrypted) && trim($this->access_token_encrypted) !== '';
    }

    public function getTokenPreviewAttribute(): string
    {
        $decrypted = $this->decryptedAccessToken();

        return $decrypted !== '' ? (PlatformSetting::maskSecret($decrypted) ?? '') : '';
    }

    public function decryptedAccessToken(): string
    {
        $raw = (string) ($this->access_token_encrypted ?? '');
        if ($raw === '') {
            return '';
        }

        try {
            return Crypt::decryptString($raw);
        } catch (\Throwable) {
            return '';
        }
    }

    public function decryptedRefreshToken(): string
    {
        $raw = (string) ($this->refresh_token_encrypted ?? '');
        if ($raw === '') {
            return '';
        }

        try {
            return Crypt::decryptString($raw);
        } catch (\Throwable) {
            return '';
        }
    }

    public function setAccessToken(?string $token): void
    {
        $clean = trim((string) ($token ?? ''));
        $this->access_token_encrypted = $clean !== '' ? Crypt::encryptString($clean) : null;
    }

    public function setRefreshToken(?string $token): void
    {
        $clean = trim((string) ($token ?? ''));
        $this->refresh_token_encrypted = $clean !== '' ? Crypt::encryptString($clean) : null;
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(AdWebsite::class, 'ad_website_id');
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(AdCampaign::class, 'ad_account_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
