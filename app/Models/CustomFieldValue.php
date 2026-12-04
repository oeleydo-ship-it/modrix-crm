<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomFieldValue extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'definition_id',
        'entity_type',
        'entity_id',
        'value',
    ];

    protected function casts(): array
    {
        return [
            'definition_id' => 'integer',
            'entity_id' => 'integer',
        ];
    }

    public function definition(): BelongsTo
    {
        return $this->belongsTo(CustomFieldDefinition::class, 'definition_id');
    }
}
