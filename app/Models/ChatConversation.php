<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class ChatConversation extends Model
{
    use BelongsToOrganization, SoftDeletes;

    public const STATUSES = ['new', 'open', 'waiting', 'pending', 'snoozed', 'resolved', 'closed'];

    public const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

    protected $fillable = [
        'org_id',
        'website_id',
        'visitor_id',
        'contact_id',
        'company_id',
        'deal_id',
        'department_id',
        'assigned_agent_id',
        'conversation_number',
        'subject',
        'status',
        'priority',
        'channel_source',
        'ai_active',
        'ai_handover_requested',
        'ai_summary',
        'ai_intent',
        'current_page_url',
        'unread_for_agents',
        'unread_for_visitor',
        'visitor_typing_at',
        'agent_typing_at',
        'snoozed_until',
        'first_message_at',
        'first_response_at',
        'first_response_seconds',
        'resolved_at',
        'resolution_seconds',
        'closed_at',
        'last_message_at',
        'last_message_preview',
        'tags',
    ];

    protected function casts(): array
    {
        return [
            'ai_active' => 'boolean',
            'ai_handover_requested' => 'boolean',
            'unread_for_agents' => 'integer',
            'unread_for_visitor' => 'integer',
            'visitor_typing_at' => 'datetime',
            'agent_typing_at' => 'datetime',
            'snoozed_until' => 'datetime',
            'first_message_at' => 'datetime',
            'first_response_at' => 'datetime',
            'first_response_seconds' => 'integer',
            'resolved_at' => 'datetime',
            'resolution_seconds' => 'integer',
            'closed_at' => 'datetime',
            'last_message_at' => 'datetime',
            'tags' => 'array',
        ];
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(ChatWebsite::class, 'website_id');
    }

    public function visitor(): BelongsTo
    {
        return $this->belongsTo(ChatVisitor::class, 'visitor_id')->withTrashed();
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(ChatDepartment::class, 'department_id');
    }

    public function assignedAgent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_agent_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ChatConversationMessage::class, 'conversation_id');
    }

    public function participants(): HasMany
    {
        return $this->hasMany(ChatConversationParticipant::class, 'conversation_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(ChatConversationAssignment::class, 'conversation_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(ChatConversationEvent::class, 'conversation_id');
    }

    public function satisfactionRating(): HasOne
    {
        return $this->hasOne(ChatSatisfactionRating::class, 'conversation_id');
    }
}
