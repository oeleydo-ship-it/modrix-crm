<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatBusinessHour extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'website_id',
        'department_id',
        'timezone',
        'is_enabled',
        'schedule',
        'holidays',
        'special_hours',
    ];

    protected function casts(): array
    {
        return [
            'is_enabled' => 'boolean',
            'schedule' => 'array',
            'holidays' => 'array',
            'special_hours' => 'array',
        ];
    }

    public static function defaultSchedule(): array
    {
        return [
            'mon' => ['enabled' => true, 'open' => '09:00', 'close' => '18:00'],
            'tue' => ['enabled' => true, 'open' => '09:00', 'close' => '18:00'],
            'wed' => ['enabled' => true, 'open' => '09:00', 'close' => '18:00'],
            'thu' => ['enabled' => true, 'open' => '09:00', 'close' => '18:00'],
            'fri' => ['enabled' => true, 'open' => '09:00', 'close' => '18:00'],
            'sat' => ['enabled' => false, 'open' => '10:00', 'close' => '14:00'],
            'sun' => ['enabled' => false, 'open' => '10:00', 'close' => '14:00'],
        ];
    }

    public function isCurrentlyOpen(?Carbon $at = null): bool
    {
        if (! $this->is_enabled) {
            return true;
        }

        $tz = $this->timezone ?: 'UTC';
        try {
            $now = ($at ? $at->copy() : now())->setTimezone($tz);
        } catch (\Throwable) {
            $now = $at ? $at->copy() : now();
        }

        $dateStr = $now->format('Y-m-d');
        $timeStr = $now->format('H:i');

        foreach ($this->holidays ?? [] as $holiday) {
            if (($holiday['date'] ?? '') === $dateStr) {
                return false;
            }
        }

        foreach ($this->special_hours ?? [] as $special) {
            if (($special['date'] ?? '') === $dateStr) {
                $open = (string) ($special['open'] ?? '09:00');
                $close = (string) ($special['close'] ?? '18:00');

                return $timeStr >= $open && $timeStr <= $close;
            }
        }

        $dayKey = strtolower($now->format('D')); // mon..sun
        $schedule = array_replace_recursive(self::defaultSchedule(), $this->schedule ?? []);
        $dayCfg = $schedule[$dayKey] ?? null;

        if (! is_array($dayCfg) || empty($dayCfg['enabled'])) {
            return false;
        }

        $open = (string) ($dayCfg['open'] ?? '09:00');
        $close = (string) ($dayCfg['close'] ?? '18:00');

        return $timeStr >= $open && $timeStr <= $close;
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(ChatWebsite::class, 'website_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(ChatDepartment::class, 'department_id');
    }
}
