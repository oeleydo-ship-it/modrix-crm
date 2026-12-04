<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Sequence extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'name',
        'description',
        'active',
        'enrolled_count',
        'completed_count',
    ];

    protected function casts(): array
    {
        return [
            'active' => 'boolean',
            'enrolled_count' => 'integer',
            'completed_count' => 'integer',
        ];
    }

    public function steps(): HasMany
    {
        return $this->hasMany(SequenceStep::class)->orderBy('step_order');
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(SequenceEnrollment::class);
    }
}
