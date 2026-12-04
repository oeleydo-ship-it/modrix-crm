<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AdConversionEvent extends Model
{
    use BelongsToOrganization;

    public const PLATFORMS = ['meta', 'google', 'website'];

    public const EVENT_NAMES = [
        'PageView',
        'Lead',
        'Purchase',
        'ViewContent',
        'CompleteRegistration',
        'Custom',
    ];

    protected $fillable = [
        'org_id',
        'ad_website_id',
        'ad_campaign_id',
        'contact_id',
        'deal_id',
        'platform',
        'event_name',
        'external_event_id',
        'utm_source',
        'utm_medium',
        'utm_campaign',
        'gclid',
        'fbclid',
        'page_url',
        'referrer_url',
        'conversion_value',
        'currency',
        'payload',
        'capi_forwarded',
        'google_ec_forwarded',
        'occurred_at',
    ];

    protected function casts(): array
    {
        return [
            'conversion_value' => 'decimal:2',
            'payload' => 'array',
            'capi_forwarded' => 'boolean',
            'google_ec_forwarded' => 'boolean',
            'occurred_at' => 'datetime',
        ];
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(AdWebsite::class, 'ad_website_id');
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(AdCampaign::class, 'ad_campaign_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'contact_id');
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class, 'deal_id');
    }
}
