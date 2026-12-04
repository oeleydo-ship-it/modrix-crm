<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class Playbook extends Model
{
    use BelongsToOrganization;

    public const CATEGORIES = [
        'sales',
        'onboarding',
        'support',
        'engineering',
        'general',
    ];

    protected $fillable = [
        'org_id',
        'author_id',
        'title',
        'slug',
        'category',
        'summary',
        'content',
        'pinned',
        'views_count',
    ];

    protected static function booted(): void
    {
        static::creating(function (Playbook $playbook): void {
            if (empty($playbook->slug)) {
                $orgId = $playbook->org_id ?? TenantContext::id();
                $playbook->slug = $orgId
                    ? static::uniqueSlugForOrg($playbook->title, (int) $orgId)
                    : (Str::slug($playbook->title) ?: 'playbook-'.Str::lower(Str::random(6)));
            }
            if (empty($playbook->category)) {
                $playbook->category = 'sales';
            }
        });
    }

    public static function uniqueSlugForOrg(string $source, int $orgId, ?int $ignoreId = null): string
    {
        $base = Str::slug($source);
        if ($base === '') {
            $base = 'playbook-'.Str::lower(Str::random(6));
        }

        $candidate = $base;
        $counter = 2;

        while (static::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->when($ignoreId !== null, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->where('slug', $candidate)
            ->exists()) {
            $candidate = "{$base}-{$counter}";
            $counter++;
        }

        return $candidate;
    }

    protected function casts(): array
    {
        return [
            'pinned' => 'boolean',
            'views_count' => 'integer',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }
}
