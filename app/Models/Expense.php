<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Expense extends Model
{
    use BelongsToOrganization;

    public const CATEGORIES = [
        'software',
        'travel',
        'contractor',
        'hardware',
        'marketing',
        'other',
    ];

    public const STATUSES = [
        'pending',
        'approved',
        'rejected',
        'reimbursed',
    ];

    protected $fillable = [
        'org_id',
        'project_id',
        'company_id',
        'submitted_by',
        'approved_by',
        'invoice_id',
        'title',
        'vendor',
        'category',
        'amount',
        'currency',
        'expense_date',
        'billable',
        'status',
        'notes',
        'approved_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'expense_date' => 'date',
            'billable' => 'boolean',
            'approved_at' => 'datetime',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }
}
