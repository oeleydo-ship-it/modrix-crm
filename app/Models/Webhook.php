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
        'last_triggered_at',
        'last_status_code',
        'last_error',
    ];

    protected function casts(): array
    {
        return [
            'events' => 'array',
            'active' => 'boolean',
            'last_triggered_at' => 'datetime',
            'last_status_code' => 'integer',
        ];
    }
}
