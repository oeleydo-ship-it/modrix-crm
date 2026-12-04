<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BookingPage extends Model
{
    use BelongsToOrganization;

    public const PROVIDERS = [
        'zoom',
        'google_meet',
        'microsoft_teams',
        'phone',
        'in_person',
    ];

    protected $fillable = [
        'org_id',
        'user_id',
        'title',
        'slug',
        'description',
        'duration_minutes',
        'buffer_minutes',
        'meeting_provider',
        'location_details',
        'timezone',
        'availability',
        'is_active',
        'bookings_count',
    ];

    protected function casts(): array
    {
        return [
            'duration_minutes' => 'integer',
            'buffer_minutes' => 'integer',
            'availability' => 'array',
            'is_active' => 'boolean',
            'bookings_count' => 'integer',
        ];
    }

    /**
     * Default Monday-Friday 09:00-17:00 schedule.
     *
     * @return array<int, array{enabled: bool, start: string, end: string}>
     */
    public static function defaultAvailability(): array
    {
        return [
            0 => ['enabled' => false, 'start' => '09:00', 'end' => '17:00'], // Sun
            1 => ['enabled' => true, 'start' => '09:00', 'end' => '17:00'],  // Mon
            2 => ['enabled' => true, 'start' => '09:00', 'end' => '17:00'],  // Tue
            3 => ['enabled' => true, 'start' => '09:00', 'end' => '17:00'],  // Wed
            4 => ['enabled' => true, 'start' => '09:00', 'end' => '17:00'],  // Thu
            5 => ['enabled' => true, 'start' => '09:00', 'end' => '17:00'],  // Fri
            6 => ['enabled' => false, 'start' => '09:00', 'end' => '17:00'], // Sat
        ];
    }

    public function host(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }
}
