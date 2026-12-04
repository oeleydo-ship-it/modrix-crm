<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ChatVisitorSession extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'website_id',
        'visitor_id',
        'session_token',
        'ip_address',
        'user_agent',
        'landing_url',
        'referrer_url',
        'page_views_count',
        'started_at',
        'last_ping_at',
        'ended_at',
    ];

    protected function casts(): array
    {
        return [
            'page_views_count' => 'integer',
            'started_at' => 'datetime',
            'last_ping_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    public function visitor(): BelongsTo
    {
        return $this->belongsTo(ChatVisitor::class, 'visitor_id');
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(ChatWebsite::class, 'website_id');
    }

    public function pageViews(): HasMany
    {
        return $this->hasMany(ChatVisitorPageView::class, 'session_id');
    }
}
