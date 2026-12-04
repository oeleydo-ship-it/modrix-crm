<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Models\Concerns\HasBillableTotals;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Invoice extends Model
{
    use BelongsToOrganization;
    use HasBillableTotals;

    protected $fillable = [
        'org_id',
        'quote_id',
        'project_id',
        'company_id',
        'contact_id',
        'number',
        'title',
        'payment_token',
        'status',
        'client_status',
        'client_responded_at',
        'client_responded_by',
        'issue_date',
        'due_date',
        'paid_at',
        'currency',
        'subtotal',
        'tax_rate',
        'tax_total',
        'discount',
        'total',
        'amount_paid',
        'notes',
        'requested_payment_methods',
        'preferred_payment_method',
        'payment_gateway_id',
        'payment_instructions',
        'terms_conditions',
        'po_number',
        'reference',
        'reminder_sent_at',
        'reminder_count',
    ];

    protected static function numberPrefix(): string
    {
        return 'INV-';
    }

    protected static function booted(): void
    {
        static::creating(function (Invoice $invoice): void {
            if (empty($invoice->number)) {
                $orgId = $invoice->org_id ?? TenantContext::id();
                $invoice->number = static::nextNumberForOrg($orgId);
            }
            if (empty($invoice->payment_token)) {
                $invoice->payment_token = Str::random(32);
            }
            if (empty($invoice->currency)) {
                $invoice->currency = 'USD';
            }
            if (empty($invoice->issue_date)) {
                $invoice->issue_date = now()->toDateString();
            }
        });

        static::deleting(function (Invoice $invoice): void {
            $invoice->lineItems()->delete();
            TimeEntry::withoutGlobalScopes()
                ->where('invoice_id', $invoice->id)
                ->update(['invoice_id' => null]);
        });
    }

    protected function casts(): array
    {
        return [
            'issue_date' => 'date',
            'due_date' => 'date',
            'paid_at' => 'datetime',
            'client_responded_at' => 'datetime',
            'subtotal' => 'decimal:2',
            'tax_rate' => 'decimal:3',
            'tax_total' => 'decimal:2',
            'discount' => 'decimal:2',
            'total' => 'decimal:2',
            'amount_paid' => 'decimal:2',
            'requested_payment_methods' => 'array',
            'reminder_sent_at' => 'datetime',
            'reminder_count' => 'integer',
        ];
    }

    public function quote(): BelongsTo
    {
        return $this->belongsTo(Quote::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function paymentGateway(): BelongsTo
    {
        return $this->belongsTo(WorkspacePaymentGateway::class, 'payment_gateway_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class)->latest('paid_at')->latest('id');
    }

    public function paymentSessions(): HasMany
    {
        return $this->hasMany(InvoicePaymentSession::class)->latest('id');
    }

    public function timeEntries(): HasMany
    {
        return $this->hasMany(TimeEntry::class);
    }

    public function portalComments(): HasMany
    {
        return $this->hasMany(PortalComment::class, 'commentable_id')
            ->where('commentable_type', 'invoice')
            ->orderBy('created_at')
            ->orderBy('id');
    }

    public function ensurePaymentToken(): string
    {
        if (empty($this->payment_token)) {
            $this->forceFill(['payment_token' => Str::random(32)])->save();
        }

        return (string) $this->payment_token;
    }

    public function remainingBalance(): float
    {
        return max(0.0, round((float) $this->total - (float) $this->amount_paid, 2));
    }

    public function recalculatePayments(): static
    {
        $paid = round((float) $this->payments()->where('status', 'completed')->sum('amount'), 2);
        $this->forceFill(['amount_paid' => $paid])->save();

        return $this;
    }
}
