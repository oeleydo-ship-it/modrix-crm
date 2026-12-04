<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AdCampaign extends Model
{
    use BelongsToOrganization;

    public const PLATFORMS = ['meta', 'google'];

    public const OBJECTIVES = ['leads', 'traffic', 'conversions', 'awareness', 'sales'];

    public const STATUSES = ['draft', 'active', 'paused', 'completed', 'archived'];

    public const BUDGET_TYPES = ['daily', 'lifetime'];

    protected $fillable = [
        'org_id',
        'ad_account_id',
        'ad_website_id',
        'platform',
        'external_campaign_id',
        'name',
        'objective',
        'status',
        'budget_type',
        'budget_amount',
        'currency',
        'target_url',
        'utm_source',
        'utm_medium',
        'utm_campaign',
        'utm_content',
        'ad_headline',
        'ad_primary_text',
        'call_to_action',
        'targeting_summary',
        'start_date',
        'end_date',
        'impressions',
        'clicks',
        'spend',
        'conversions',
        'leads_count',
        'revenue_attributed',
        'last_synced_at',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'budget_amount' => 'decimal:2',
            'targeting_summary' => 'array',
            'start_date' => 'date',
            'end_date' => 'date',
            'impressions' => 'integer',
            'clicks' => 'integer',
            'spend' => 'decimal:2',
            'conversions' => 'integer',
            'leads_count' => 'integer',
            'revenue_attributed' => 'decimal:2',
            'last_synced_at' => 'datetime',
        ];
    }

    public function adAccount(): BelongsTo
    {
        return $this->belongsTo(AdAccount::class, 'ad_account_id');
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(AdWebsite::class, 'ad_website_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function events(): HasMany
    {
        return $this->hasMany(AdConversionEvent::class, 'ad_campaign_id');
    }
}
