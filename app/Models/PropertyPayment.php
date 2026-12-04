<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PropertyPayment extends Model
{
    use BelongsToOrganization;

    public const STATUSES = [
        'pending',
        'paid',
        'partially_paid',
        'overdue',
        'cancelled',
    ];

    public const METHODS = [
        'bank_transfer',
        'cheque',
        'cash',
        'card',
        'online',
        'other',
    ];

    protected $fillable = [
        'org_id',
        'property_id',
        'agreement_id',
        'tenant_contact_id',
        'invoice_id',
        'amount_due',
        'amount_paid',
        'currency',
        'due_date',
        'paid_date',
        'payment_method',
        'reference',
        'status',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'amount_due' => 'decimal:2',
            'amount_paid' => 'decimal:2',
            'due_date' => 'date',
            'paid_date' => 'date',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function agreement(): BelongsTo
    {
        return $this->belongsTo(PropertyAgreement::class, 'agreement_id');
    }

    public function tenantContact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'tenant_contact_id');
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class, 'invoice_id');
    }
}
