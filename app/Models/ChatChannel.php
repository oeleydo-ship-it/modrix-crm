<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class ChatChannel extends Model
{
    use BelongsToOrganization;

    public const TYPE_CHANNEL = 'channel';

    public const TYPE_PRIVATE = 'private';

    public const TYPE_DIRECT = 'direct';

    public const TYPE_ANNOUNCEMENT = 'announcement';

    /**
     * @var list<string>
     */
    public const TYPES = [
        self::TYPE_CHANNEL,
        self::TYPE_PRIVATE,
        self::TYPE_DIRECT,
        self::TYPE_ANNOUNCEMENT,
    ];

    protected $fillable = [
        'org_id',
        'name',
        'slug',
        'type',
        'description',
        'created_by',
        'is_archived',
    ];

    protected function casts(): array
    {
        return [
            'is_archived' => 'boolean',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function members(): HasMany
    {
        return $this->hasMany(ChatChannelMember::class, 'channel_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ChatMessage::class, 'channel_id');
    }

    public function latestMessage(): HasOne
    {
        return $this->hasOne(ChatMessage::class, 'channel_id')->latestOfMany();
    }
}
