<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class ChatVisitor extends Model
{
    use BelongsToOrganization, SoftDeletes;

    protected $fillable = [
        'org_id',
        'website_id',
        'visitor_token',
        'external_user_id',
        'name',
        'email',
        'email_verified',
        'phone',
        'company_name',
        'contact_id',
        'company_id',
        'assigned_agent_id',
        'ip_address',
        'country',
        'city',
        'browser',
        'os',
        'device_type',
        'current_url',
        'current_page_title',
        'landing_url',
        'referrer_url',
        'first_seen_at',
        'last_seen_at',
        'last_activity_at',
        'total_visits',
        'is_online',
        'consent_given',
        'consent_at',
        'merged_into_visitor_id',
        'custom_attributes',
    ];

    protected function casts(): array
    {
        return [
            'email_verified' => 'boolean',
            'first_seen_at' => 'datetime',
            'last_seen_at' => 'datetime',
            'last_activity_at' => 'datetime',
            'total_visits' => 'integer',
            'is_online' => 'boolean',
            'consent_given' => 'boolean',
            'consent_at' => 'datetime',
            'custom_attributes' => 'array',
        ];
    }

    public function displayName(): string
    {
        if (! empty($this->name)) {
            return $this->name;
        }
        if (! empty($this->email)) {
            return $this->email;
        }

        return 'Visitor #'.substr($this->visitor_token, -6);
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(ChatWebsite::class, 'website_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function assignedAgent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_agent_id');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(ChatVisitorSession::class, 'visitor_id');
    }

    public function pageViews(): HasMany
    {
        return $this->hasMany(ChatVisitorPageView::class, 'visitor_id');
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(ChatConversation::class, 'visitor_id');
    }
}
