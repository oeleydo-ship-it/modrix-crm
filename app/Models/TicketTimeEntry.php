<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TicketTimeEntry extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'ticket_id',
        'user_id',
        'seconds',
        'is_billable',
        'note',
        'logged_at',
    ];

    protected function casts(): array
    {
        return [
            'seconds' => 'integer',
            'is_billable' => 'boolean',
            'logged_at' => 'datetime',
        ];
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(Ticket::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
