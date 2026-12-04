<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SyncedEmail extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'email_connection_id',
        'contact_id',
        'deal_id',
        'external_message_id',
        'thread_id',
        'direction',
        'from_email',
        'from_name',
        'to_emails',
        'cc_emails',
        'subject',
        'snippet',
        'body_text',
        'body_html',
        'is_read',
        'sent_at',
    ];

    protected function casts(): array
    {
        return [
            'to_emails' => 'array',
            'cc_emails' => 'array',
            'is_read' => 'boolean',
            'sent_at' => 'datetime',
        ];
    }

    public function connection(): BelongsTo
    {
        return $this->belongsTo(EmailConnection::class, 'email_connection_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }
}
