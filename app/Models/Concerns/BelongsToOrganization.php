<?php

namespace App\Models\Concerns;

use App\Models\Organization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

trait BelongsToOrganization
{
    protected static function bootBelongsToOrganization(): void
    {
        static::addGlobalScope('organization', function (Builder $builder): void {
            if (($orgId = TenantContext::id()) !== null) {
                $builder->where($builder->getModel()->qualifyColumn('org_id'), $orgId);
            }
        });

        static::creating(function (Model $model): void {
            if ($model->getAttribute('org_id') === null && ($orgId = TenantContext::id()) !== null) {
                $model->setAttribute('org_id', $orgId);
            }
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'org_id');
    }
}
