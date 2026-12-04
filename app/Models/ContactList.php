<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class ContactList extends Model
{
    use BelongsToOrganization;

    public const AUDIENCE_TYPES = ['all', 'contacts', 'leads'];

    protected $fillable = [
        'org_id',
        'name',
        'slug',
        'description',
        'color',
        'audience_type',
        'created_by',
    ];

    protected static function booted(): void
    {
        static::creating(function (ContactList $list): void {
            if (empty($list->slug)) {
                $orgId = $list->org_id ?? TenantContext::id();
                $list->slug = static::generateUniqueSlug($list->name, $orgId);
            }
        });
    }

    public static function generateUniqueSlug(string $name, ?int $orgId): string
    {
        $base = Str::slug($name) ?: 'list';
        $slug = $base;
        $suffix = 1;

        while (
            static::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->where('slug', $slug)
                ->exists()
        ) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function contacts(): BelongsToMany
    {
        return $this->belongsToMany(Contact::class, 'contact_list_members', 'contact_list_id', 'contact_id')
            ->withPivot(['org_id', 'subscribed', 'added_at'])
            ->withTimestamps();
    }

    public function subscribedContacts(): BelongsToMany
    {
        return $this->contacts()->wherePivot('subscribed', true);
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(EmailCampaign::class, 'contact_list_id');
    }
}
