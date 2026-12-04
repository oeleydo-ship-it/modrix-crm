<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SequenceStep extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'sequence_id',
        'step_order',
        'delay_days',
        'subject',
        'body',
        'template_id',
    ];

    protected function casts(): array
    {
        return [
            'step_order' => 'integer',
            'delay_days' => 'integer',
        ];
    }

    public function sequence(): BelongsTo
    {
        return $this->belongsTo(Sequence::class);
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(EmailTemplate::class, 'template_id');
    }
}
