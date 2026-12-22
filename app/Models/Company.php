<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Company extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'name',
        'domain',
        'website',
        'phone',
        'email',
        'industry',
        'company_type',
        'size',
        'arr',
        'location',
        'address',
        'city',
        'state',
        'postal_code',
        'country',
        'tax_id',
        'linkedin_url',
        'founded_year',
        'description',
        'labels',
    ];

    protected function casts(): array
    {
        return [
            'labels' => 'array',
            'arr' => 'decimal:2',
            'founded_year' => 'integer',
        ];
    }

    public function contacts(): HasMany
    {
        return $this->hasMany(Contact::class);
    }

    public function deals(): HasMany
    {
        return $this->hasMany(Deal::class);
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }

    public function quotes(): HasMany
    {
        return $this->hasMany(Quote::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function creditNotes(): HasMany
    {
        return $this->hasMany(CreditNote::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function contracts(): HasMany
    {
        return $this->hasMany(Contract::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(Ticket::class);
    }

    public function vaultItems(): HasMany
    {
        return $this->hasMany(CompanyVaultItem::class);
    }

    public function properties(): HasMany
    {
        return $this->hasMany(Property::class, 'owner_company_id');
    }
}
