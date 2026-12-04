<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;

class Role extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'name',
        'slug',
        'description',
        'base_role',
        'permissions',
        'is_system',
        'color',
    ];

    protected function casts(): array
    {
        return [
            'permissions' => 'array',
            'is_system' => 'boolean',
        ];
    }
}
