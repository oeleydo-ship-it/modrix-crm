<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PropertyOffer extends Model
{
    use BelongsToOrganization;

    public const STATUSES = [
        'submitted',
        'negotiation',
        'accepted',
        'rejected',
        'withdrawn',
        'completed',
    ];

    protected $fillable = [
        'org_id',
        'property_id',
        'buyer_company_id',
        'buyer_contact_id',
        'deal_id',
        'agent_user_id',
        'offer_amount',
        'negotiated_amount',
        'deposit_amount',
        'currency',
        'status',
        'offered_at',
        'completed_at',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'offer_amount' => 'decimal:2',
            'negotiated_amount' => 'decimal:2',
            'deposit_amount' => 'decimal:2',
            'offered_at' => 'date',
            'completed_at' => 'date',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function buyerCompany(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'buyer_company_id');
    }

    public function buyerContact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'buyer_contact_id');
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function agent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'agent_user_id');
    }
}
