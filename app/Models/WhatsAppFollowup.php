<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WhatsAppFollowup extends Model
{
    use BelongsToOrganization;

    protected $table = 'whatsapp_followups';

    protected $fillable = [
        'org_id',
        'conversation_id',
        'created_by',
        'message_body',
        'send_at',
        'status',
        'cancel_on_reply',
        'sent_at',
        'error_message',
    ];

    protected function casts(): array
    {
        return [
            'send_at' => 'datetime',
            'sent_at' => 'datetime',
            'cancel_on_reply' => 'boolean',
        ];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(WhatsAppConversation::class, 'conversation_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
