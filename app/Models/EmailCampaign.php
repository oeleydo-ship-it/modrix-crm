<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EmailCampaign extends Model
{
    use BelongsToOrganization;

    public const AUDIENCE_FILTERS = [
        'list',
        'segment',
        'all_contacts',
        'all_leads',
        'all_contacts_and_leads',
        'manual',
    ];

    public const STATUSES = [
        'draft',
        'scheduled',
        'sending',
        'sent',
        'failed',
    ];

    protected $fillable = [
        'org_id',
        'name',
        'subject',
        'preview_text',
        'body',
        'from_name',
        'from_email',
        'reply_to',
        'email_connection_id',
        'email_template_id',
        'contact_list_id',
        'segment_id',
        'audience_filter',
        'track_opens',
        'track_clicks',
        'include_unsubscribe',
        'send_as_html',
        'utm_source',
        'utm_medium',
        'utm_campaign',
        'ai_message_type',
        'ai_tone',
        'ai_prompt',
        'status',
        'scheduled_at',
        'sent_at',
        'total_recipients',
        'sent_count',
        'failed_count',
        'opened_count',
        'clicked_count',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'datetime',
            'sent_at' => 'datetime',
            'track_opens' => 'boolean',
            'track_clicks' => 'boolean',
            'include_unsubscribe' => 'boolean',
            'send_as_html' => 'boolean',
            'total_recipients' => 'integer',
            'sent_count' => 'integer',
            'failed_count' => 'integer',
            'opened_count' => 'integer',
            'clicked_count' => 'integer',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function emailConnection(): BelongsTo
    {
        return $this->belongsTo(EmailConnection::class, 'email_connection_id');
    }

    public function contactList(): BelongsTo
    {
        return $this->belongsTo(ContactList::class, 'contact_list_id');
    }

    public function segment(): BelongsTo
    {
        return $this->belongsTo(Segment::class, 'segment_id');
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(EmailTemplate::class, 'email_template_id');
    }

    public function recipients(): HasMany
    {
        return $this->hasMany(EmailCampaignRecipient::class, 'email_campaign_id')->latest('id');
    }
}
