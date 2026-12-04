<?php

namespace App\Http\Controllers;

use App\Models\CalendarConnection;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Event;
use App\Models\MeetingIntegration;
use App\Models\Project;
use App\Models\Task;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\OnlineMeetingService;
use App\Support\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class CalendarController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
        private readonly OnlineMeetingService $onlineMeetings,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $meetingIntegrations = $this->onlineMeetings
            ->ensureWorkspaceIntegrations($org->id, $request->user()?->id)
            ->map->toSafeArray()
            ->values();

        [$start, $end] = $this->resolveRange($request);

        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
        ]);

        return Inertia::render('Calendar/Index', [
            'items' => $this->collectItems($start, $end)->values(),
            'range' => [
                'start' => $start->toDateString(),
                'end' => $end->toDateString(),
            ],
            'filters' => [
                'view' => in_array($request->string('view')->toString(), ['month', 'week', 'agenda'], true)
                    ? $request->string('view')->toString()
                    : 'month',
                'date' => $request->string('date')->toString() ?: null,
            ],
            'members' => $members,
            'contacts' => Contact::query()->orderBy('name')->get(['id', 'name']),
            'deals' => Deal::query()->orderBy('title')->get(['id', 'title']),
            'projects' => Project::query()->orderBy('name')->get(['id', 'name']),
            'calendarConnectionsCount' => CalendarConnection::query()->where('is_active', true)->count(),
            'meetingIntegrations' => $meetingIntegrations,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateEvent($request, $orgId);
        $validated = $this->attachOnlineMeetingFields($orgId, $validated);

        $event = Event::create([
            ...$validated,
            'org_id' => $orgId,
            'owner_id' => $request->user()?->id,
            'all_day' => (bool) ($validated['all_day'] ?? false),
        ]);

        $this->audit('event.created', $event);
        $this->notifyAttendees($event, $request->user()?->id, 'event.invited', 'You were added to');

        return redirect()->back()->with('success', "Event '{$event->title}' created.");
    }

    public function update(Request $request, Event $event): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateEvent($request, $orgId, partial: true);
        $validated = $this->attachOnlineMeetingFields($orgId, $validated, $event);

        $previousAttendees = collect($event->attendees ?? [])->map(fn ($id) => (int) $id);

        if (array_key_exists('starts_at', $validated)) {
            $validated['reminded_at'] = null;
        }

        $event->update($validated);

        $this->audit('event.updated', $event);

        $newAttendees = collect($event->attendees ?? [])->map(fn ($id) => (int) $id)->diff($previousAttendees);
        $this->notifyAttendees($event, $request->user()?->id, 'event.invited', 'You were added to', $newAttendees);

        return redirect()->back()->with('success', "Event '{$event->title}' updated.");
    }

    /**
     * Create or schedule an online meeting (Zoom, Google Meet, or Microsoft Teams) directly.
     */
    public function scheduleOnlineMeeting(Request $request): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'provider' => ['required', Rule::in(MeetingIntegration::PROVIDERS)],
            'mode' => ['nullable', 'in:instant,schedule'],
            'instant' => ['nullable', 'boolean'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date'],
            'duration_minutes' => ['nullable', 'integer', 'min:5', 'max:480'],
            'contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $orgId)],
            'deal_id' => ['nullable', 'integer', Rule::exists('deals', 'id')->where('org_id', $orgId)],
            'project_id' => ['nullable', 'integer', Rule::exists('projects', 'id')->where('org_id', $orgId)],
            'conversation_id' => ['nullable', 'integer', Rule::exists('chat_conversations', 'id')->where('org_id', $orgId)],
            'attendees' => ['nullable', 'array'],
            'attendees.*' => ['integer', Rule::exists('organization_user', 'user_id')->where('org_id', $orgId)],
            'reminder_minutes' => ['nullable', 'integer', 'min:0', 'max:10080'],
            'send_to_chat' => ['sometimes', 'boolean'],
        ]);

        if (empty($validated['mode'])) {
            $validated['mode'] = ! empty($validated['instant']) ? 'instant' : 'schedule';
        }

        $result = $this->onlineMeetings->createOrScheduleEvent($orgId, $request->user(), $validated);
        $event = $result['event'];
        $room = $result['room'];

        $this->audit('online_meeting.scheduled', $event);

        $msg = ($validated['mode'] === 'instant' ? 'Started instant ' : 'Scheduled ')
            ."{$room['provider_label']} \"{$event->title}\" ({$room['meeting_url']}).";

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'ok' => true,
                'message' => $msg,
                'event_id' => $event->id,
                'item' => $this->eventItem($event),
                'event' => $this->eventItem($event)['event'],
                'room' => $room,
                'meeting' => array_merge($room, [
                    'join_url' => $room['meeting_url'],
                    'passcode' => $room['meeting_passcode'] ?? null,
                ]),
            ]);
        }

        return redirect()->back()->with('success', $msg);
    }

    public function move(Request $request, Event $event): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'starts_at' => ['required', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
        ]);

        $newStart = CarbonImmutable::parse($validated['starts_at']);

        $newEnd = null;
        if (! empty($validated['ends_at'])) {
            $newEnd = CarbonImmutable::parse($validated['ends_at']);
        } elseif ($event->ends_at) {
            $duration = $event->starts_at->diffInSeconds($event->ends_at, true);
            $newEnd = $newStart->addSeconds((int) $duration);
        }

        $event->update([
            'starts_at' => $newStart,
            'ends_at' => $newEnd,
            'reminded_at' => null,
        ]);

        $this->audit('event.moved', $event);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['event' => $this->eventItem($event->fresh(['contact:id,name', 'deal:id,title', 'project:id,name', 'owner:id,name,avatar_color']))]);
        }

        return redirect()->back()->with('success', "Event '{$event->title}' rescheduled.");
    }

    public function destroy(Event $event): RedirectResponse
    {
        $id = $event->id;
        $title = $event->title;

        $event->delete();

        try {
            $this->audit->record('event.deleted', 'event', $id, ['title' => $title]);
        } catch (Throwable $e) {
            report($e);
        }

        return redirect()->back()->with('success', "Event '{$title}' deleted.");
    }

    /**
     * @return array{0: CarbonImmutable, 1: CarbonImmutable}
     */
    private function resolveRange(Request $request): array
    {
        try {
            $start = $request->filled('start')
                ? CarbonImmutable::parse($request->string('start')->toString())->startOfDay()
                : null;
            $end = $request->filled('end')
                ? CarbonImmutable::parse($request->string('end')->toString())->endOfDay()
                : null;
        } catch (Throwable) {
            $start = $end = null;
        }

        if (! $start || ! $end || $end->lessThan($start)) {
            $anchor = now()->toImmutable();
            $start = $anchor->startOfMonth()->startOfWeek()->startOfDay();
            $end = $anchor->endOfMonth()->endOfWeek()->endOfDay();
        }

        // Guard against huge ranges.
        if ($start->diffInDays($end) > 120) {
            $end = $start->addDays(120)->endOfDay();
        }

        return [$start, $end];
    }

    private function collectItems(CarbonImmutable $start, CarbonImmutable $end): Collection
    {
        $events = Event::query()
            ->with(['contact:id,name', 'deal:id,title', 'project:id,name', 'owner:id,name,avatar_color'])
            ->where('starts_at', '<=', $end)
            ->where(function ($q) use ($start) {
                $q->where('starts_at', '>=', $start)
                    ->orWhere('ends_at', '>=', $start);
            })
            ->orderBy('starts_at')
            ->get()
            ->map(fn (Event $e) => $this->eventItem($e));

        $tasks = Task::query()
            ->with(['project:id,name', 'assignee:id,name,avatar_color'])
            ->whereNotNull('due_date')
            ->whereBetween('due_date', [$start->toDateString(), $end->toDateString()])
            ->orderBy('due_date')
            ->get()
            ->map(fn (Task $t) => [
                'key' => "task-{$t->id}",
                'source' => 'task',
                'id' => $t->id,
                'type' => 'task',
                'title' => $t->title,
                'starts_at' => $t->due_date?->toDateString(),
                'ends_at' => null,
                'all_day' => true,
                'url' => $t->project_id ? "/projects/{$t->project_id}" : '/tasks',
                'meta' => [
                    'status' => $t->status,
                    'priority' => $t->priority,
                    'project' => $t->project?->name,
                    'assignee' => $t->assignee?->name,
                ],
                'event' => null,
            ]);

        $deals = Deal::query()
            ->whereNotNull('expected_close_date')
            ->whereNotIn('stage', ['won', 'lost'])
            ->whereBetween('expected_close_date', [$start->toDateString(), $end->toDateString()])
            ->orderBy('expected_close_date')
            ->get()
            ->map(fn (Deal $d) => [
                'key' => "deal-{$d->id}",
                'source' => 'deal',
                'id' => $d->id,
                'type' => 'deal',
                'title' => $d->title,
                'starts_at' => $d->expected_close_date?->toDateString(),
                'ends_at' => null,
                'all_day' => true,
                'url' => '/deals',
                'meta' => [
                    'stage' => $d->stage,
                    'value' => (float) $d->value,
                ],
                'event' => null,
            ]);

        return $events->concat($tasks)->concat($deals)->sortBy('starts_at');
    }

    private function eventItem(Event $e): array
    {
        return [
            'key' => "event-{$e->id}",
            'source' => 'event',
            'id' => $e->id,
            'type' => $e->type,
            'title' => $e->title,
            'starts_at' => $e->starts_at?->toIso8601String(),
            'ends_at' => $e->ends_at?->toIso8601String(),
            'all_day' => (bool) $e->all_day,
            'url' => null,
            'meta' => [
                'location' => $e->location,
                'meeting_provider' => $e->meeting_provider,
                'meeting_provider_label' => $e->meeting_provider ? MeetingIntegration::providerLabel($e->meeting_provider) : null,
                'meeting_url' => $e->meeting_url,
                'meeting_id' => $e->meeting_id,
                'meeting_passcode' => $e->meeting_passcode,
                'meeting_status' => $e->meeting_status,
                'contact' => $e->contact?->name,
                'deal' => $e->deal?->title,
                'project' => $e->project?->name,
                'owner' => $e->owner?->name,
                'sync_provider' => $e->sync_provider,
            ],
            'event' => [
                'id' => $e->id,
                'title' => $e->title,
                'description' => $e->description,
                'type' => $e->type,
                'starts_at' => $e->starts_at?->toIso8601String(),
                'ends_at' => $e->ends_at?->toIso8601String(),
                'all_day' => (bool) $e->all_day,
                'location' => $e->location,
                'meeting_provider' => $e->meeting_provider,
                'meeting_url' => $e->meeting_url,
                'meeting_host_url' => $e->meeting_host_url,
                'meeting_id' => $e->meeting_id,
                'meeting_passcode' => $e->meeting_passcode,
                'meeting_status' => $e->meeting_status,
                'contact_id' => $e->contact_id,
                'deal_id' => $e->deal_id,
                'project_id' => $e->project_id,
                'attendees' => array_values(array_map('intval', $e->attendees ?? [])),
                'reminder_minutes' => $e->reminder_minutes,
                'owner_id' => $e->owner_id,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function attachOnlineMeetingFields(int $orgId, array $validated, ?Event $existing = null): array
    {
        if (! array_key_exists('meeting_provider', $validated)) {
            return $validated;
        }

        $provider = $validated['meeting_provider'] ?: null;
        if (! $provider) {
            $validated['meeting_provider'] = null;
            $validated['meeting_url'] = null;
            $validated['meeting_host_url'] = null;
            $validated['meeting_id'] = null;
            $validated['meeting_passcode'] = null;
            $validated['meeting_status'] = null;

            return $validated;
        }

        $providerChanged = $existing && $existing->meeting_provider !== $provider;
        $existingUrl = $validated['meeting_url'] ?? ($providerChanged ? null : $existing?->meeting_url);

        if (empty($existingUrl)) {
            $room = $this->onlineMeetings->provisionMeetingRoom($orgId, $provider, [
                'title' => $validated['title'] ?? $existing?->title ?? 'Online Meeting',
                'description' => $validated['description'] ?? $existing?->description ?? '',
                'starts_at' => $validated['starts_at'] ?? $existing?->starts_at?->toIso8601String(),
                'ends_at' => $validated['ends_at'] ?? $existing?->ends_at?->toIso8601String(),
                'mode' => 'schedule',
            ]);
            $validated['meeting_url'] = $room['meeting_url'];
            $validated['meeting_host_url'] = $room['meeting_host_url'];
            $validated['meeting_id'] = $room['meeting_id'];
            $validated['meeting_passcode'] = $room['meeting_passcode'];
            $validated['meeting_status'] = 'scheduled';
            if (empty($validated['location'])) {
                $validated['location'] = $room['meeting_url'];
            }
        }

        return $validated;
    }

    private function validateEvent(Request $request, int $orgId, bool $partial = false): array
    {
        $req = $partial ? ['sometimes', 'required'] : ['required'];

        return $request->validate([
            'title' => [...$req, 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'type' => [...$req, Rule::in(Event::TYPES)],
            'starts_at' => [...$req, 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'all_day' => ['sometimes', 'boolean'],
            'location' => ['nullable', 'string', 'max:500'],
            'meeting_provider' => ['nullable', Rule::in(MeetingIntegration::PROVIDERS)],
            'meeting_url' => ['nullable', 'string', 'max:500'],
            'meeting_id' => ['nullable', 'string', 'max:120'],
            'meeting_passcode' => ['nullable', 'string', 'max:64'],
            'contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $orgId)],
            'deal_id' => ['nullable', 'integer', Rule::exists('deals', 'id')->where('org_id', $orgId)],
            'project_id' => ['nullable', 'integer', Rule::exists('projects', 'id')->where('org_id', $orgId)],
            'attendees' => ['nullable', 'array'],
            'attendees.*' => ['integer', Rule::exists('organization_user', 'user_id')->where('org_id', $orgId)],
            'reminder_minutes' => ['nullable', 'integer', 'min:0', 'max:10080'],
        ]);
    }

    private function notifyAttendees(Event $event, ?int $actorId, string $type, string $prefix, ?Collection $only = null): void
    {
        $ids = $only ?? collect($event->attendees ?? [])->map(fn ($id) => (int) $id);

        $ids->unique()
            ->reject(fn ($id) => $id === $actorId)
            ->each(fn ($id) => $this->notifications->notify(
                $id,
                $type,
                "{$prefix} {$event->type}: {$event->title}",
                $event->starts_at?->format('D, M j · g:i A'),
                '/calendar?date='.$event->starts_at?->toDateString(),
                $event->org_id,
            ));
    }

    private function audit(string $action, Event $event): void
    {
        try {
            $this->audit->record($action, 'event', $event->id, [
                'title' => $event->title,
                'starts_at' => $event->starts_at?->toIso8601String(),
            ]);
        } catch (Throwable $e) {
            report($e);
        }
    }
}
