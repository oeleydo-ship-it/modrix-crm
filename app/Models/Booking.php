<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Booking extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'booking_page_id',
        'contact_id',
        'event_id',
        'guest_name',
        'guest_email',
        'guest_phone',
        'guest_notes',
        'guest_timezone',
        'starts_at',
        'ends_at',
        'meeting_url',
        'status',
        'cancel_token',
    ];

    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
        ];
    }

    public function bookingPage(): BelongsTo
    {
        return $this->belongsTo(BookingPage::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }
}
