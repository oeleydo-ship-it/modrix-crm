<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\Contact;
use App\Models\Event;
use App\Models\Task;
use App\Services\AuditService;
use App\Support\TenantContext;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ActivityController extends Controller
{
    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'type' => ['required', 'in:call,email,meeting,note'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['nullable', 'string'],
            'scheduled_at' => ['nullable', 'date'],
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'deal_id' => [
                'nullable',
                'integer',
                Rule::exists('deals', 'id')->where('org_id', $orgId),
            ],
            'project_id' => [
                'nullable',
                'integer',
                Rule::exists('projects', 'id')->where('org_id', $orgId),
            ],
            'followup_in_days' => ['nullable', 'integer', 'min:1', 'max:90'],
            'followup_title' => ['nullable', 'string', 'max:255'],
        ]);

        $activityData = collect($validated)
            ->except(['scheduled_at', 'followup_in_days', 'followup_title'])
            ->all();
        $activity = Activity::create([
            ...$activityData,
            'actor_id' => $request->user()->id,
        ]);

        $contact = ! empty($validated['contact_id'])
            ? Contact::query()->find((int) $validated['contact_id'])
            : null;

        if ($contact) {
            $contact->update(['last_contacted_at' => now()]);
        }

        if (! empty($validated['followup_in_days'])) {
            Task::create([
                'org_id' => $orgId,
                'assignee_id' => $request->user()->id,
                'contact_id' => $contact?->id,
                'project_id' => $validated['project_id'] ?? null,
                'title' => trim((string) ($validated['followup_title'] ?? '')) !== ''
                    ? trim((string) $validated['followup_title'])
                    : ($contact ? "Follow up with {$contact->name}" : 'Call follow-up'),
                'status' => 'todo',
                'priority' => 'medium',
                'due_date' => now()->addDays((int) $validated['followup_in_days'])->toDateString(),
            ]);
        }

        if ($validated['type'] === 'meeting') {
            $startsAt = ! empty($validated['scheduled_at'])
                ? Carbon::parse($validated['scheduled_at'])
                : now()->addHour()->startOfHour();

            Event::create([
                'org_id' => $orgId,
                'owner_id' => $request->user()?->id ?? $contact?->owner_id,
                'title' => $validated['subject'],
                'description' => trim((string) ($validated['body'] ?? '')) !== ''
                    ? trim((string) $validated['body'])
                    : ($contact ? "Meeting with {$contact->name}" : $validated['subject']),
                'type' => 'meeting',
                'starts_at' => $startsAt,
                'ends_at' => $startsAt->copy()->addMinutes(45),
                'all_day' => false,
                'contact_id' => $contact?->id,
                'deal_id' => $validated['deal_id'] ?? null,
                'project_id' => $validated['project_id'] ?? null,
                'attendees' => $contact?->email ? [$contact->email] : null,
            ]);
        }

        $audit->record('activity.logged', 'activity', $activity->id, [
            'type' => $activity->type,
            'subject' => $activity->subject,
        ]);

        $msg = $validated['type'] === 'meeting'
            ? 'Meeting scheduled in Calendar & logged.'
            : 'Activity logged.';

        return redirect()->back()->with('success', $msg);
    }

    public function destroy(Activity $activity, AuditService $audit): RedirectResponse
    {
        $id = $activity->id;
        $subject = $activity->subject;

        $activity->delete();

        $audit->record('activity.deleted', 'activity', $id, [
            'subject' => $subject,
        ]);

        return redirect()->back()->with('success', 'Activity deleted.');
    }
}
