<?php

namespace App\Http\Controllers;

use App\Models\Milestone;
use App\Models\Project;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class MilestoneController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function store(Request $request, Project $project): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'due_date' => ['nullable', 'date'],
            'completed' => ['nullable', 'boolean'],
        ]);

        $milestone = $project->milestones()->create([
            'org_id' => $orgId,
            'title' => $validated['title'],
            'due_date' => $validated['due_date'] ?? null,
            'completed' => (bool) ($validated['completed'] ?? false),
        ]);

        $this->audit->record('milestone.created', 'milestone', $milestone->id, [
            'project_id' => $project->id,
            'title' => $milestone->title,
        ]);

        return redirect()->back()->with('success', "Milestone '{$milestone->title}' added.");
    }

    public function update(Request $request, Milestone $milestone): RedirectResponse
    {
        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'due_date' => ['nullable', 'date'],
            'completed' => ['sometimes', 'boolean'],
        ]);

        $milestone->update($validated);

        $this->audit->record('milestone.updated', 'milestone', $milestone->id, [
            'project_id' => $milestone->project_id,
            'completed' => $milestone->completed,
        ]);

        return redirect()->back()->with('success', 'Milestone updated.');
    }

    public function destroy(Milestone $milestone): RedirectResponse
    {
        $id = $milestone->id;
        $title = $milestone->title;

        $milestone->delete();

        $this->audit->record('milestone.deleted', 'milestone', $id, [
            'title' => $title,
        ]);

        return redirect()->back()->with('success', 'Milestone deleted.');
    }
}
