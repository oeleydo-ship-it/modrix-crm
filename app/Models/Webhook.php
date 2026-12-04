<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;

class Webhook extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'url',
        'events',
        'active',
        'secret_prefix',
    ];

    protected function casts(): array
    {
        return [
            'events' => 'array',
            'active' => 'boolean',
        ];
    }
}
