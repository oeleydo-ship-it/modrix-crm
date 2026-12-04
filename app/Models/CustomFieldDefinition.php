<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CustomFieldDefinition extends Model
{
    use BelongsToOrganization;

    public const ENTITY_TYPES = [
        'contact',
        'company',
        'deal',
        'project',
        'property',
        'ticket',
        'quote',
        'invoice',
        'contract',
        'task',
    ];

    public const FIELD_TYPES = [
        'text',
        'textarea',
        'number',
        'currency',
        'select',
        'multiselect',
        'date',
        'datetime',
        'boolean',
        'email',
        'phone',
        'url',
    ];

    protected $fillable = [
        'org_id',
        'entity_type',
        'section',
        'name',
        'key',
        'description',
        'placeholder',
        'field_type',
        'options',
        'default_value',
        'required',
        'is_active',
        'show_in_table',
        'show_in_portal',
        'validation_rules',
        'position',
    ];

    protected function casts(): array
    {
        return [
            'options' => 'array',
            'required' => 'boolean',
            'is_active' => 'boolean',
            'show_in_table' => 'boolean',
            'show_in_portal' => 'boolean',
            'validation_rules' => 'array',
            'position' => 'integer',
        ];
    }

    public function values(): HasMany
    {
        return $this->hasMany(CustomFieldValue::class, 'definition_id');
    }
}
