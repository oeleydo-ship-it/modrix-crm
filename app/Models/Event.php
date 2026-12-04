<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Event extends Model
{
    use BelongsToOrganization;

    public const TYPES = ['meeting', 'call', 'reminder', 'deadline'];

    public const MEETING_PROVIDERS = ['zoom', 'google_meet', 'microsoft_teams'];

    protected $fillable = [
        'org_id',
        'owner_id',
        'title',
        'description',
        'type',
        'starts_at',
        'ends_at',
        'all_day',
        'location',
        'meeting_provider',
        'meeting_url',
        'meeting_host_url',
        'meeting_id',
        'meeting_passcode',
        'meeting_status',
        'meeting_meta',
        'contact_id',
        'deal_id',
        'project_id',
        'calendar_connection_id',
        'external_uid',
        'external_etag',
        'sync_provider',
        'attendees',
        'reminder_minutes',
        'reminded_at',
    ];

    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'all_day' => 'boolean',
            'attendees' => 'array',
            'meeting_meta' => 'array',
            'reminder_minutes' => 'integer',
            'reminded_at' => 'datetime',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function calendarConnection(): BelongsTo
    {
        return $this->belongsTo(CalendarConnection::class);
    }
}
