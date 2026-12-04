<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class AdWebsite extends Model
{
    use BelongsToOrganization;

    public const STATUSES = ['active', 'paused'];

    protected $fillable = [
        'org_id',
        'name',
        'domain',
        'website_url',
        'tracking_key',
        'verification_token',
        'is_verified',
        'verified_at',
        'meta_pixel_id',
        'meta_capi_enabled',
        'meta_test_event_code',
        'google_tag_id',
        'google_conversion_label',
        'auto_capture_leads',
        'default_lead_status',
        'default_contact_list_id',
        'default_owner_id',
        'auto_create_deal',
        'default_deal_value',
        'status',
        'events_count',
        'leads_captured',
        'last_event_at',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'is_verified' => 'boolean',
            'verified_at' => 'datetime',
            'meta_capi_enabled' => 'boolean',
            'auto_capture_leads' => 'boolean',
            'auto_create_deal' => 'boolean',
            'default_deal_value' => 'decimal:2',
            'events_count' => 'integer',
            'leads_captured' => 'integer',
            'last_event_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $website) {
            if (empty($website->tracking_key)) {
                $website->tracking_key = 'adsite_'.Str::random(24);
            }
            if (empty($website->verification_token)) {
                $website->verification_token = 'modrix-verify-'.Str::random(20);
            }
        });
    }

    public function defaultContactList(): BelongsTo
    {
        return $this->belongsTo(ContactList::class, 'default_contact_list_id');
    }

    public function defaultOwner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'default_owner_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function adAccounts(): HasMany
    {
        return $this->hasMany(AdAccount::class, 'ad_website_id');
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(AdCampaign::class, 'ad_website_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(AdConversionEvent::class, 'ad_website_id');
    }
}
