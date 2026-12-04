<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Crypt;

class WhatsAppAccount extends Model
{
    use BelongsToOrganization;

    protected $table = 'whatsapp_accounts';

    protected $fillable = [
        'org_id',
        'display_name',
        'phone_number',
        'phone_number_id',
        'waba_id',
        'access_token',
        'webhook_verify_token',
        'is_active',
        'last_synced_at',
    ];

    protected $hidden = [
        'access_token',
    ];

    protected $appends = [
        'has_access_token',
        'access_token_preview',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'last_synced_at' => 'datetime',
        ];
    }

    public function decryptedAccessToken(): string
    {
        $raw = (string) ($this->attributes['access_token'] ?? '');
        if ($raw === '') {
            return '';
        }

        try {
            return (string) Crypt::decryptString($raw);
        } catch (\Throwable) {
            return $raw;
        }
    }

    public function getHasAccessTokenAttribute(): bool
    {
        return $this->decryptedAccessToken() !== '';
    }

    public function getAccessTokenPreviewAttribute(): string
    {
        $token = $this->decryptedAccessToken();

        return $token !== '' ? (PlatformSetting::maskSecret($token) ?? '••••') : '';
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(WhatsAppConversation::class, 'whatsapp_account_id');
    }
}
