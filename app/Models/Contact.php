<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Contact extends Model
{
    use BelongsToOrganization;

    /** "example.com" or a full http(s) address; anything else could be an unsafe link. */
    public const WEBSITE_PATTERN = '/^(https?:\/\/)?[^\s\/:]+\.\S+$/i';

    protected $fillable = [
        'org_id',
        'is_lead',
        'company_id',
        'company_name',
        'owner_id',
        'salutation',
        'name',
        'email',
        'phone',
        'website',
        'role_title',
        'property_role',
        'lead_score',
        'lead_status',
        'source',
        'estimated_value',
        'tags',
        'notes',
        'last_contacted_at',
        'converted_at',
        'portal_enabled',
        'portal_password',
        'portal_last_login_at',
        'email_unsubscribed',
        'email_unsubscribed_at',
    ];

    protected $hidden = [
        'portal_password',
    ];

    protected $appends = [
        'has_portal_password',
    ];

    protected function casts(): array
    {
        return [
            'is_lead' => 'boolean',
            'lead_score' => 'integer',
            'estimated_value' => 'decimal:2',
            'tags' => 'array',
            'last_contacted_at' => 'datetime',
            'converted_at' => 'datetime',
            'portal_enabled' => 'boolean',
            'portal_last_login_at' => 'datetime',
            'email_unsubscribed' => 'boolean',
            'email_unsubscribed_at' => 'datetime',
        ];
    }

    public function getHasPortalPasswordAttribute(): bool
    {
        return ! empty($this->attributes['portal_password'] ?? null);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function deals(): HasMany
    {
        return $this->hasMany(Deal::class);
    }

    public function activities(): HasMany
    {
        return $this->hasMany(Activity::class);
    }

    public function contactLists(): BelongsToMany
    {
        return $this->belongsToMany(ContactList::class, 'contact_list_members', 'contact_id', 'contact_list_id')
            ->withPivot(['org_id', 'subscribed', 'added_at'])
            ->withTimestamps();
    }

    public function ownedProperties(): HasMany
    {
        return $this->hasMany(Property::class, 'owner_contact_id');
    }

    public function rentedProperties(): HasMany
    {
        return $this->hasMany(Property::class, 'tenant_contact_id');
    }
}
