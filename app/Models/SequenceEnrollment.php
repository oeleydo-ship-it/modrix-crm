<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SequenceEnrollment extends Model
{
    use BelongsToOrganization;

    public const STATUSES = [
        'active',
        'paused',
        'completed',
        'bounced',
    ];

    protected $fillable = [
        'org_id',
        'sequence_id',
        'contact_id',
        'enrolled_by',
        'current_step',
        'status',
        'next_send_at',
        'last_sent_at',
    ];

    protected function casts(): array
    {
        return [
            'current_step' => 'integer',
            'next_send_at' => 'datetime',
            'last_sent_at' => 'datetime',
        ];
    }

    public function sequence(): BelongsTo
    {
        return $this->belongsTo(Sequence::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function enrolledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'enrolled_by');
    }
}
