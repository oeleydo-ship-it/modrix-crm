<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiMessage extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'conversation_id',
        'user_id',
        'context_type',
        'context_id',
        'role',
        'content',
        'metadata',
    ];

    protected function casts(): array
    {
        return [
            'context_id' => 'integer',
            'metadata' => 'array',
        ];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(AiConversation::class, 'conversation_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
