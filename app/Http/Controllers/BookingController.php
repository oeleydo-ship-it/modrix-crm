<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\Booking;
use App\Models\BookingPage;
use App\Models\Contact;
use App\Models\Event;
use App\Models\MeetingIntegration;
use App\Models\Organization;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\OnlineMeetingService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class BookingController extends Controller
{
    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $pages = BookingPage::query()
            ->with(['host:id,name,email,avatar_color,title'])
            ->latest('id')
            ->get()
            ->map(fn (BookingPage $p) => [
                'id' => $p->id,
                'title' => $p->title,
                'slug' => $p->slug,
                'public_url' => url("/book/{$p->slug}"),
                'description' => $p->description,
                'user_id' => $p->user_id,
                'host' => $p->host,
                'duration_minutes' => $p->duration_minutes,
                'buffer_minutes' => $p->buffer_minutes,
                'meeting_provider' => $p->meeting_provider,
                'location_details' => $p->location_details,
                'timezone' => $p->timezone ?: 'UTC',
                'availability' => $p->availability ?: BookingPage::defaultAvailability(),
                'is_active' => $p->is_active,
                'bookings_count' => $p->bookings_count,
                'created_at' => $p->created_at?->toIso8601String(),
            ]);

        $bookings = Booking::query()
            ->with(['bookingPage:id,title,slug,duration_minutes,meeting_provider', 'contact:id,name,email'])
            ->orderByDesc('starts_at')
            ->limit(100)
            ->get();

        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        return Inertia::render('BookingPages/Index', [
            'bookingPages' => $pages,
            'bookings' => $bookings,
            'members' => $members,
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $this->validateBookingPage($request);
        $slug = $this->resolveUniqueSlug($validated['slug'] ?? $validated['title']);

        $page = BookingPage::create([
            'org_id' => $org->id,
            'user_id' => $validated['user_id'] ?? $request->user()?->id,
            'title' => trim($validated['title']),
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'duration_minutes' => (int) $validated['duration_minutes'],
            'buffer_minutes' => (int) ($validated['buffer_minutes'] ?? 10),
            'meeting_provider' => $validated['meeting_provider'],
            'location_details' => $validated['location_details'] ?? null,
            'timezone' => $validated['timezone'] ?: 'UTC',
            'availability' => $validated['availability'] ?? BookingPage::defaultAvailability(),
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        $audit->record('booking_page.created', 'booking_page', $page->id, [
            'title' => $page->title,
            'slug' => $page->slug,
        ]);

        return redirect()->back()->with('success', "Booking page \"{$page->title}\" created.");
    }

    public function update(Request $request, BookingPage $bookingPage, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateBookingPage($request, $bookingPage->id);
        $slug = ! empty($validated['slug']) && $validated['slug'] !== $bookingPage->slug
            ? $this->resolveUniqueSlug($validated['slug'], $bookingPage->id)
            : $bookingPage->slug;

        $bookingPage->update([
            'user_id' => $validated['user_id'] ?? $bookingPage->user_id,
            'title' => trim($validated['title']),
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'duration_minutes' => (int) $validated['duration_minutes'],
            'buffer_minutes' => (int) ($validated['buffer_minutes'] ?? 10),
            'meeting_provider' => $validated['meeting_provider'],
            'location_details' => $validated['location_details'] ?? null,
            'timezone' => $validated['timezone'] ?: $bookingPage->timezone,
            'availability' => $validated['availability'] ?? $bookingPage->availability,
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $bookingPage->is_active,
        ]);

        $audit->record('booking_page.updated', 'booking_page', $bookingPage->id, [
            'title' => $bookingPage->title,
            'slug' => $bookingPage->slug,
        ]);

        return redirect()->back()->with('success', "Booking page \"{$bookingPage->title}\" updated.");
    }

    public function toggle(BookingPage $bookingPage): RedirectResponse
    {
        $bookingPage->update(['is_active' => ! $bookingPage->is_active]);

        return redirect()->back()->with(
            'success',
            $bookingPage->is_active ? 'Booking link enabled.' : 'Booking link paused.'
        );
    }

    public function destroy(BookingPage $bookingPage, AuditService $audit): RedirectResponse
    {
        $title = $bookingPage->title;
        $id = $bookingPage->id;
        $bookingPage->delete();

        $audit->record('booking_page.deleted', 'booking_page', $id, ['title' => $title]);

        return redirect()->back()->with('success', "Booking page \"{$title}\" deleted.");
    }

    public function cancelBooking(Booking $booking, AuditService $audit): RedirectResponse
    {
        $booking->update(['status' => 'cancelled']);
        if ($booking->event_id) {
            Event::withoutGlobalScopes()->where('id', $booking->event_id)->delete();
        }

        $audit->record('booking.cancelled', 'booking', $booking->id, [
            'guest_email' => $booking->guest_email,
        ]);

        return redirect()->back()->with('success', 'Booking cancelled.');
    }

    // -------------------------------------------------------------------------
    // Public Guest Endpoints
    // -------------------------------------------------------------------------

    public function publicShow(string $slug): Response
    {
        $page = BookingPage::withoutGlobalScopes()
            ->with(['host:id,name,email,avatar_color,title'])
            ->where('slug', $slug)
            ->firstOrFail();

        abort_unless($page->is_active, 404, 'This booking link is currently inactive.');

        $org = Organization::query()->findOrFail($page->org_id);

        return Inertia::render('BookingPages/PublicBook', [
            'page' => [
                'id' => $page->id,
                'title' => $page->title,
                'slug' => $page->slug,
                'description' => $page->description,
                'duration_minutes' => $page->duration_minutes,
                'meeting_provider' => $page->meeting_provider,
                'location_details' => $page->location_details,
                'timezone' => $page->timezone ?: 'UTC',
                'availability' => $page->availability ?: BookingPage::defaultAvailability(),
                'host' => $page->host ? [
                    'name' => $page->host->name,
                    'title' => $page->host->title,
                    'avatar_color' => $page->host->avatar_color,
                ] : null,
            ],
            'organization' => [
                'name' => $org->name,
                'logo_url' => $org->logo_url,
            ],
        ]);
    }

    public function publicSlots(Request $request, string $slug): JsonResponse
    {
        $page = BookingPage::withoutGlobalScopes()
            ->where('slug', $slug)
            ->where('is_active', true)
            ->firstOrFail();

        $dateStr = $request->string('date')->toString() ?: now($page->timezone ?: 'UTC')->toDateString();
        $slots = $this->computeAvailableSlots($page, $dateStr);

        return response()->json([
            'date' => $dateStr,
            'timezone' => $page->timezone ?: 'UTC',
            'slots' => $slots,
        ]);
    }

    public function publicBook(
        Request $request,
        string $slug,
        OnlineMeetingService $meetings,
        NotificationService $notifications,
        WebhookService $webhooks
    ): RedirectResponse|JsonResponse {
        $page = BookingPage::withoutGlobalScopes()
            ->with(['host'])
            ->where('slug', $slug)
            ->where('is_active', true)
            ->firstOrFail();

        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'slot' => ['required', 'date_format:H:i'],
            'guest_name' => ['required', 'string', 'max:180'],
            'guest_email' => ['required', 'email', 'max:180'],
            'guest_phone' => ['nullable', 'string', 'max:60'],
            'guest_notes' => ['nullable', 'string', 'max:2000'],
            'guest_timezone' => ['nullable', 'string', 'max:80'],
        ]);

        $availableSlots = $this->computeAvailableSlots($page, $validated['date']);
        if (! in_array($validated['slot'], $availableSlots, true)) {
            return response()->json([
                'message' => 'That time slot was just taken or is unavailable. Please select another slot.',
            ], 422);
        }

        $hostTz = $page->timezone ?: 'UTC';
        $startsAtHost = CarbonImmutable::createFromFormat('Y-m-d H:i', "{$validated['date']} {$validated['slot']}", $hostTz);
        $startsAtUtc = $startsAtHost->utc();
        $endsAtUtc = $startsAtUtc->addMinutes($page->duration_minutes);

        $org = Organization::query()->findOrFail($page->org_id);
        TenantContext::set($org);

        $result = DB::transaction(function () use ($page, $validated, $startsAtUtc, $endsAtUtc, $meetings) {
            $contact = Contact::withoutGlobalScopes()
                ->where('org_id', $page->org_id)
                ->whereRaw('LOWER(email) = ?', [mb_strtolower($validated['guest_email'])])
                ->first();

            if (! $contact) {
                $contact = Contact::withoutGlobalScopes()->create([
                    'org_id' => $page->org_id,
                    'owner_id' => $page->user_id,
                    'name' => trim($validated['guest_name']),
                    'email' => trim($validated['guest_email']),
                    'phone' => $validated['guest_phone'] ?? null,
                    'lead_status' => 'new',
                    'lead_score' => 65,
                    'source' => 'booking_page',
                    'notes' => $validated['guest_notes'] ?? null,
                    'tags' => ['Booked Meeting'],
                ]);
            }

            $meetingTitle = "{$page->title} — {$contact->name}";
            $meetingDescription = implode("\n", array_filter([
                "Booked via {$page->title}",
                "Guest: {$contact->name} ({$contact->email})",
                ! empty($validated['guest_phone']) ? "Phone: {$validated['guest_phone']}" : null,
                ! empty($validated['guest_notes']) ? "Notes: {$validated['guest_notes']}" : null,
            ]));

            $eventId = null;
            $meetingUrl = $page->location_details;

            if (in_array($page->meeting_provider, MeetingIntegration::PROVIDERS, true)) {
                $scheduled = $meetings->createOrScheduleEvent($page->org_id, $page->host, [
                    'provider' => $page->meeting_provider,
                    'mode' => 'schedule',
                    'title' => $meetingTitle,
                    'description' => $meetingDescription,
                    'starts_at' => $startsAtUtc->toIso8601String(),
                    'ends_at' => $endsAtUtc->toIso8601String(),
                    'duration_minutes' => $page->duration_minutes,
                    'contact_id' => $contact->id,
                    'attendees' => $page->user_id ? [$page->user_id] : [],
                ]);
                $eventId = $scheduled['event']->id;
                $meetingUrl = $scheduled['room']['meeting_url'] ?? null;
            } else {
                $event = Event::withoutGlobalScopes()->create([
                    'org_id' => $page->org_id,
                    'owner_id' => $page->user_id,
                    'title' => $meetingTitle,
                    'description' => $meetingDescription,
                    'type' => $page->meeting_provider === 'phone' ? 'call' : 'meeting',
                    'starts_at' => $startsAtUtc,
                    'ends_at' => $endsAtUtc,
                    'all_day' => false,
                    'location' => $page->location_details ?: ucfirst(str_replace('_', ' ', $page->meeting_provider)),
                    'contact_id' => $contact->id,
                    'attendees' => $page->user_id ? [$page->user_id] : [],
                    'reminder_minutes' => 15,
                ]);
                $eventId = $event->id;

                Activity::withoutGlobalScopes()->create([
                    'org_id' => $page->org_id,
                    'actor_id' => $page->user_id,
                    'contact_id' => $contact->id,
                    'type' => 'meeting',
                    'subject' => "Booked: {$meetingTitle}",
                    'body' => $meetingDescription,
                    'occurred_at' => $startsAtUtc,
                ]);
            }

            $booking = Booking::withoutGlobalScopes()->create([
                'org_id' => $page->org_id,
                'booking_page_id' => $page->id,
                'contact_id' => $contact->id,
                'event_id' => $eventId,
                'guest_name' => trim($validated['guest_name']),
                'guest_email' => trim($validated['guest_email']),
                'guest_phone' => $validated['guest_phone'] ?? null,
                'guest_notes' => $validated['guest_notes'] ?? null,
                'guest_timezone' => $validated['guest_timezone'] ?: 'UTC',
                'starts_at' => $startsAtUtc,
                'ends_at' => $endsAtUtc,
                'meeting_url' => $meetingUrl,
                'status' => 'confirmed',
                'cancel_token' => Str::random(40),
            ]);

            $page->increment('bookings_count');

            return $booking;
        });

        if ($page->user_id) {
            $notifications->notify(
                $page->user_id,
                'booking.created',
                "New booking: {$result->guest_name}",
                "{$page->title} · ".$startsAtHost->format('D, M j · g:i A')." ({$hostTz})",
                '/booking-pages',
                $page->org_id
            );
        }

        $webhooks->dispatch('booking.created', [
            'booking_id' => $result->id,
            'booking_page' => $page->title,
            'guest_name' => $result->guest_name,
            'guest_email' => $result->guest_email,
            'starts_at' => $result->starts_at?->toIso8601String(),
            'ends_at' => $result->ends_at?->toIso8601String(),
            'meeting_url' => $result->meeting_url,
        ]);

        return response()->json([
            'booking' => [
                'id' => $result->id,
                'guest_name' => $result->guest_name,
                'guest_email' => $result->guest_email,
                'starts_at' => $startsAtHost->format('D, M j, Y · g:i A'),
                'starts_at_iso' => $result->starts_at?->toIso8601String(),
                'ends_at_iso' => $result->ends_at?->toIso8601String(),
                'timezone' => $hostTz,
                'duration_minutes' => $page->duration_minutes,
                'meeting_url' => $result->meeting_url,
                'cancel_url' => url("/book/cancel/{$result->cancel_token}"),
                'cancel_token' => $result->cancel_token,
            ],
        ], 201);
    }

    public function publicCancel(string $token): JsonResponse
    {
        $booking = Booking::withoutGlobalScopes()
            ->where('cancel_token', $token)
            ->firstOrFail();

        $booking->update(['status' => 'cancelled']);
        if ($booking->event_id) {
            Event::withoutGlobalScopes()->where('id', $booking->event_id)->delete();
        }

        return response()->json(['ok' => true, 'message' => 'Your booking has been cancelled.']);
    }

    /**
     * @return list<string>
     */
    private function computeAvailableSlots(BookingPage $page, string $dateStr): array
    {
        try {
            $tz = $page->timezone ?: 'UTC';
            $day = CarbonImmutable::createFromFormat('Y-m-d', $dateStr, $tz)->startOfDay();
        } catch (\Throwable) {
            return [];
        }

        $nowInTz = CarbonImmutable::now($tz);
        if ($day->endOfDay()->lessThan($nowInTz)) {
            return [];
        }

        $availability = $page->availability ?: BookingPage::defaultAvailability();
        $dayOfWeek = $day->dayOfWeek; // 0 = Sun .. 6 = Sat
        $rule = $availability[$dayOfWeek] ?? $availability[(string) $dayOfWeek] ?? null;

        if (! is_array($rule) || empty($rule['enabled'])) {
            return [];
        }

        $startStr = (string) ($rule['start'] ?? '09:00');
        $endStr = (string) ($rule['end'] ?? '17:00');
        $windowStart = CarbonImmutable::createFromFormat('Y-m-d H:i', "{$dateStr} {$startStr}", $tz);
        $windowEnd = CarbonImmutable::createFromFormat('Y-m-d H:i', "{$dateStr} {$endStr}", $tz);

        if (! $windowStart || ! $windowEnd || $windowEnd->lessThanOrEqualTo($windowStart)) {
            return [];
        }

        $dayStartUtc = $windowStart->utc()->subHours(2);
        $dayEndUtc = $windowEnd->utc()->addHours(2);

        $busyRanges = [];

        if ($page->user_id) {
            $events = Event::withoutGlobalScopes()
                ->where('org_id', $page->org_id)
                ->where('owner_id', $page->user_id)
                ->where('starts_at', '<', $dayEndUtc)
                ->where('ends_at', '>', $dayStartUtc)
                ->get(['starts_at', 'ends_at']);

            foreach ($events as $ev) {
                if ($ev->starts_at && $ev->ends_at) {
                    $busyRanges[] = [
                        CarbonImmutable::instance($ev->starts_at)->utc(),
                        CarbonImmutable::instance($ev->ends_at)->utc(),
                    ];
                }
            }
        }

        $existingBookings = Booking::withoutGlobalScopes()
            ->where('booking_page_id', $page->id)
            ->where('status', 'confirmed')
            ->where('starts_at', '<', $dayEndUtc)
            ->where('ends_at', '>', $dayStartUtc)
            ->get(['starts_at', 'ends_at']);

        foreach ($existingBookings as $bk) {
            if ($bk->starts_at && $bk->ends_at) {
                $busyRanges[] = [
                    CarbonImmutable::instance($bk->starts_at)->utc(),
                    CarbonImmutable::instance($bk->ends_at)->utc(),
                ];
            }
        }

        $duration = max(10, (int) $page->duration_minutes);
        $buffer = max(0, (int) $page->buffer_minutes);
        $step = $duration >= 30 ? 30 : 15;

        $slots = [];
        $cursor = $windowStart;

        while ($cursor->addMinutes($duration)->lessThanOrEqualTo($windowEnd)) {
            if ($cursor->greaterThan($nowInTz->addMinutes(15))) {
                $slotStartUtc = $cursor->utc()->subMinutes($buffer);
                $slotEndUtc = $cursor->addMinutes($duration)->utc()->addMinutes($buffer);

                $conflict = false;
                foreach ($busyRanges as [$busyStart, $busyEnd]) {
                    if ($slotStartUtc->lessThan($busyEnd) && $slotEndUtc->greaterThan($busyStart)) {
                        $conflict = true;
                        break;
                    }
                }

                if (! $conflict) {
                    $slots[] = $cursor->format('H:i');
                }
            }

            $cursor = $cursor->addMinutes($step);
        }

        return $slots;
    }

    /**
     * @return array<string, mixed>
     */
    private function validateBookingPage(Request $request, ?int $ignoreId = null): array
    {
        $orgId = TenantContext::id();

        return $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'slug' => [
                'nullable',
                'string',
                'max:120',
                'regex:/^[a-z0-9\-]+$/',
                Rule::unique('booking_pages', 'slug')->ignore($ignoreId),
            ],
            'description' => ['nullable', 'string', 'max:1500'],
            'user_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'duration_minutes' => ['required', 'integer', 'min:10', 'max:240'],
            'buffer_minutes' => ['nullable', 'integer', 'min:0', 'max:120'],
            'meeting_provider' => ['required', Rule::in(BookingPage::PROVIDERS)],
            'location_details' => ['nullable', 'string', 'max:255'],
            'timezone' => ['nullable', 'string', 'max:80'],
            'availability' => ['nullable', 'array'],
            'is_active' => ['nullable', 'boolean'],
        ]);
    }

    private function resolveUniqueSlug(string $source, ?int $ignoreId = null): string
    {
        $base = Str::slug($source) ?: 'meeting';
        $candidate = $base;
        $counter = 2;

        while (
            BookingPage::withoutGlobalScopes()
                ->where('slug', $candidate)
                ->when($ignoreId !== null, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists()
        ) {
            $candidate = "{$base}-{$counter}";
            $counter++;
        }

        return $candidate;
    }
}
