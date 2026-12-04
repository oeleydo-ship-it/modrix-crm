<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CustomFieldDefinition extends Model
{
    use BelongsToOrganization;

    public const ENTITY_TYPES = ['contact', 'company', 'deal', 'project'];

    public const FIELD_TYPES = ['text', 'number', 'select', 'date', 'boolean'];

    protected $fillable = [
        'org_id',
        'entity_type',
        'name',
        'key',
        'field_type',
        'options',
        'required',
        'position',
    ];

    protected function casts(): array
    {
        return [
            'options' => 'array',
            'required' => 'boolean',
            'position' => 'integer',
        ];
    }

    public function values(): HasMany
    {
        return $this->hasMany(CustomFieldValue::class, 'definition_id');
    }
}
