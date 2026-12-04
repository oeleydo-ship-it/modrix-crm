<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class ChatWebsite extends Model
{
    use BelongsToOrganization, SoftDeletes;

    protected $fillable = [
        'org_id',
        'name',
        'url',
        'domain',
        'allowed_domains',
        'description',
        'widget_name',
        'public_key',
        'verification_token',
        'is_verified',
        'verified_at',
        'installation_status',
        'last_ping_at',
        'status',
        'default_department_id',
        'assigned_team',
        'default_language',
        'timezone',
        'welcome_message',
        'offline_message',
        'routing_mode',
        'allow_offline_assignment',
        'ai_enabled',
        'ai_bot_name',
        'ai_system_prompt',
        'ai_handover_keywords',
        'csat_enabled',
        'require_consent',
        'consent_text',
        'track_ip',
        'track_page_views',
        'retention_days',
    ];

    protected function casts(): array
    {
        return [
            'allowed_domains' => 'array',
            'is_verified' => 'boolean',
            'verified_at' => 'datetime',
            'last_ping_at' => 'datetime',
            'allow_offline_assignment' => 'boolean',
            'ai_enabled' => 'boolean',
            'ai_handover_keywords' => 'array',
            'csat_enabled' => 'boolean',
            'require_consent' => 'boolean',
            'track_ip' => 'boolean',
            'track_page_views' => 'boolean',
            'retention_days' => 'integer',
        ];
    }

    public function widgetSettings(): HasOne
    {
        return $this->hasOne(ChatWidgetSetting::class, 'website_id');
    }

    public function defaultDepartment(): BelongsTo
    {
        return $this->belongsTo(ChatDepartment::class, 'default_department_id');
    }

    public function businessHours(): HasOne
    {
        return $this->hasOne(ChatBusinessHour::class, 'website_id')->whereNull('department_id');
    }

    public function visitors(): HasMany
    {
        return $this->hasMany(ChatVisitor::class, 'website_id');
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(ChatConversation::class, 'website_id');
    }

    public function automations(): HasMany
    {
        return $this->hasMany(ChatAutomation::class, 'website_id');
    }

    /**
     * Check whether a request Host / Origin domain is permitted to load this website's widget.
     */
    public function allowsDomain(?string $originHost): bool
    {
        if ($originHost === null || $originHost === '') {
            return true;
        }

        $host = strtolower(trim(preg_replace('/:\d+$/', '', $originHost) ?? ''));
        if (in_array($host, ['localhost', '127.0.0.1', '[::1]'], true)) {
            return true;
        }

        $primary = strtolower(trim($this->domain));
        if ($host === $primary || str_ends_with($host, '.'.$primary)) {
            return true;
        }

        foreach ($this->allowed_domains ?? [] as $allowed) {
            $clean = strtolower(trim((string) $allowed));
            if ($clean === '') {
                continue;
            }
            if (str_starts_with($clean, '*.')) {
                $suffix = substr($clean, 1); // .example.com
                if (str_ends_with($host, $suffix) || $host === substr($clean, 2)) {
                    return true;
                }
            } elseif ($host === $clean || str_ends_with($host, '.'.$clean)) {
                return true;
            }
        }

        return false;
    }
}
