<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class ChatMessageAttachment extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'conversation_id',
        'message_id',
        'file_name',
        'file_path',
        'disk',
        'mime_type',
        'extension',
        'size_bytes',
        'is_image',
        'uploaded_by_type',
    ];

    protected $appends = ['url'];

    protected function casts(): array
    {
        return [
            'size_bytes' => 'integer',
            'is_image' => 'boolean',
        ];
    }

    public function getUrlAttribute(): string
    {
        return Storage::disk($this->disk ?: 'public')->url($this->file_path);
    }

    public function message(): BelongsTo
    {
        return $this->belongsTo(ChatConversationMessage::class, 'message_id');
    }
}
