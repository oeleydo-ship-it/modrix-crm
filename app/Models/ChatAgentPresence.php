<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatAgentPresence extends Model
{
    use BelongsToOrganization;

    protected $table = 'chat_agent_presence';

    protected $fillable = [
        'org_id',
        'user_id',
        'status',
        'max_concurrent_chats',
        'active_chats_count',
        'auto_accept',
        'working_hours',
        'notification_prefs',
        'permissions',
        'last_seen_at',
        'last_assigned_at',
    ];

    protected function casts(): array
    {
        return [
            'max_concurrent_chats' => 'integer',
            'active_chats_count' => 'integer',
            'auto_accept' => 'boolean',
            'working_hours' => 'array',
            'notification_prefs' => 'array',
            'permissions' => 'array',
            'last_seen_at' => 'datetime',
            'last_assigned_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isEffectivelyOnline(int $timeoutMinutes = 5): bool
    {
        if ($this->status !== 'online') {
            return false;
        }
        if (! $this->last_seen_at) {
            return true;
        }

        return $this->last_seen_at->greaterThanOrEqualTo(now()->subMinutes($timeoutMinutes));
    }
}
