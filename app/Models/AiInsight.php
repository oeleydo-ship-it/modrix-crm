<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;

class AiInsight extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'entity_type',
        'entity_id',
        'category',
        'title',
        'summary',
        'confidence',
        'dismissed',
    ];

    protected function casts(): array
    {
        return [
            'entity_id' => 'integer',
            'confidence' => 'integer',
            'dismissed' => 'boolean',
        ];
    }
}
