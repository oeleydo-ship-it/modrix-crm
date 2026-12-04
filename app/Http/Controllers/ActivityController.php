<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\Contact;
use App\Services\AuditService;
use App\Support\TenantContext;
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
        ]);

        $activity = Activity::create([
            ...$validated,
            'actor_id' => $request->user()->id,
        ]);

        if (! empty($validated['contact_id'])) {
            Contact::query()
                ->where('id', (int) $validated['contact_id'])
                ->update(['last_contacted_at' => now()]);
        }

        $audit->record('activity.logged', 'activity', $activity->id, [
            'type' => $activity->type,
            'subject' => $activity->subject,
        ]);

        return redirect()->back()->with('success', 'Activity logged.');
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
