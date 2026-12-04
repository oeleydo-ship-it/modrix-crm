<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatVisitorPageView extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'website_id',
        'visitor_id',
        'session_id',
        'url',
        'page_title',
        'referrer_url',
        'time_spent_seconds',
        'viewed_at',
    ];

    protected function casts(): array
    {
        return [
            'time_spent_seconds' => 'integer',
            'viewed_at' => 'datetime',
        ];
    }

    public function visitor(): BelongsTo
    {
        return $this->belongsTo(ChatVisitor::class, 'visitor_id');
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(ChatVisitorSession::class, 'session_id');
    }
}
