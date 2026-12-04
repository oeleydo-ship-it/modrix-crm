<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatWidgetSetting extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'website_id',
        'primary_color',
        'secondary_color',
        'launcher_icon',
        'logo_url',
        'widget_title',
        'welcome_message',
        'returning_message',
        'waiting_message',
        'offline_greeting',
        'resolved_message',
        'agent_avatar_url',
        'position',
        'width',
        'height',
        'border_radius',
        'font_family',
        'launcher_size',
        'show_on_desktop',
        'show_on_mobile',
        'prechat_enabled',
        'prechat_fields',
        'offline_form_enabled',
        'sound_enabled',
        'browser_notifications',
        'allowed_file_types',
        'max_file_size_kb',
        'rate_limit_per_minute',
        'captcha_enabled',
    ];

    protected function casts(): array
    {
        return [
            'width' => 'integer',
            'height' => 'integer',
            'border_radius' => 'integer',
            'launcher_size' => 'integer',
            'show_on_desktop' => 'boolean',
            'show_on_mobile' => 'boolean',
            'prechat_enabled' => 'boolean',
            'prechat_fields' => 'array',
            'offline_form_enabled' => 'boolean',
            'sound_enabled' => 'boolean',
            'browser_notifications' => 'boolean',
            'allowed_file_types' => 'array',
            'max_file_size_kb' => 'integer',
            'rate_limit_per_minute' => 'integer',
            'captcha_enabled' => 'boolean',
        ];
    }

    public static function defaultPrechatFields(): array
    {
        return [
            'name_enabled' => true,
            'name_required' => true,
            'email_enabled' => true,
            'email_required' => true,
            'phone_enabled' => false,
            'phone_required' => false,
            'company_enabled' => false,
            'company_required' => false,
            'department_enabled' => true,
        ];
    }

    public static function defaultAllowedFileTypes(): array
    {
        return ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt'];
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(ChatWebsite::class, 'website_id');
    }
}
