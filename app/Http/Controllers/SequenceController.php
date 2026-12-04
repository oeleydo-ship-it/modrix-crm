<?php

namespace App\Http\Controllers;

use App\Models\Contact;
use App\Models\EmailTemplate;
use App\Models\Sequence;
use App\Models\SequenceEnrollment;
use App\Models\SequenceStep;
use App\Services\AuditService;
use App\Services\SequenceService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SequenceController extends Controller
{
    public function index(): Response
    {
        $sequences = Sequence::query()
            ->withCount([
                'steps',
                'enrollments as active_enrollments_count' => fn ($q) => $q->where('status', 'active'),
            ])
            ->latest('id')
            ->get();

        $kpis = [
            'total' => $sequences->count(),
            'active' => $sequences->where('active', true)->count(),
            'enrolled' => (int) $sequences->sum('enrolled_count'),
            'completed' => (int) $sequences->sum('completed_count'),
        ];

        return Inertia::render('Sequences/Index', [
            'sequences' => $sequences,
            'kpis' => $kpis,
        ]);
    }

    public function show(Sequence $sequence): Response
    {
        $sequence->load([
            'steps' => fn ($q) => $q->orderBy('step_order'),
            'steps.template:id,name,category',
            'enrollments' => fn ($q) => $q->latest('id')->with([
                'contact.company:id,name',
                'enrolledBy:id,name,avatar_color',
            ]),
        ])->loadCount([
            'steps',
            'enrollments as active_enrollments_count' => fn ($q) => $q->where('status', 'active'),
        ]);

        $contacts = Contact::query()
            ->with('company:id,name')
            ->orderBy('name')
            ->get(['id', 'org_id', 'company_id', 'name', 'email', 'role_title', 'lead_status']);

        $templates = EmailTemplate::query()
            ->orderBy('name')
            ->get(['id', 'org_id', 'name', 'subject', 'body', 'category']);

        return Inertia::render('Sequences/Show', [
            'sequence' => $sequence,
            'contacts' => $contacts,
            'templates' => $templates,
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'active' => ['nullable', 'boolean'],
        ]);

        $sequence = Sequence::create([
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'active' => $validated['active'] ?? true,
        ]);

        $audit->record('sequence.created', 'sequence', $sequence->id, [
            'name' => $sequence->name,
        ]);

        return redirect()
            ->route('sequences.show', $sequence)
            ->with('success', 'Sequence created.');
    }

    public function update(Request $request, Sequence $sequence, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'active' => ['nullable', 'boolean'],
        ]);

        $sequence->update([
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'active' => $validated['active'] ?? $sequence->active,
        ]);

        $audit->record('sequence.updated', 'sequence', $sequence->id, [
            'name' => $sequence->name,
            'active' => $sequence->active,
        ]);

        return redirect()->back()->with('success', 'Sequence updated.');
    }

    public function toggle(Sequence $sequence, AuditService $audit): RedirectResponse
    {
        $sequence->update([
            'active' => ! $sequence->active,
        ]);

        $audit->record('sequence.toggled', 'sequence', $sequence->id, [
            'active' => $sequence->active,
        ]);

        return redirect()->back()->with(
            'success',
            $sequence->active ? 'Sequence activated.' : 'Sequence paused.'
        );
    }

    public function destroy(Sequence $sequence, AuditService $audit): RedirectResponse
    {
        $id = $sequence->id;
        $name = $sequence->name;
        $sequence->delete();

        $audit->record('sequence.deleted', 'sequence', $id, [
            'name' => $name,
        ]);

        return redirect()->route('sequences.index')->with('success', 'Sequence deleted.');
    }

    public function storeStep(Request $request, Sequence $sequence, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'delay_days' => ['required', 'integer', 'min:0', 'max:365'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:20000'],
            'template_id' => [
                'nullable',
                'integer',
                Rule::exists('email_templates', 'id')->where('org_id', $orgId),
            ],
            'step_order' => ['nullable', 'integer', 'min:1'],
        ]);

        $nextOrder = $validated['step_order'] ?? (($sequence->steps()->max('step_order') ?? 0) + 1);

        $step = SequenceStep::create([
            'sequence_id' => $sequence->id,
            'step_order' => $nextOrder,
            'delay_days' => $validated['delay_days'],
            'subject' => $validated['subject'],
            'body' => $validated['body'],
            'template_id' => $validated['template_id'] ?? null,
        ]);

        $audit->record('sequence_step.created', 'sequence_step', $step->id, [
            'sequence_id' => $sequence->id,
            'step_order' => $step->step_order,
        ]);

        return redirect()->back()->with('success', 'Sequence step added.');
    }

    public function updateStep(Request $request, SequenceStep $step, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'delay_days' => ['required', 'integer', 'min:0', 'max:365'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:20000'],
            'template_id' => [
                'nullable',
                'integer',
                Rule::exists('email_templates', 'id')->where('org_id', $orgId),
            ],
        ]);

        $step->update([
            'delay_days' => $validated['delay_days'],
            'subject' => $validated['subject'],
            'body' => $validated['body'],
            'template_id' => $validated['template_id'] ?? null,
        ]);

        $audit->record('sequence_step.updated', 'sequence_step', $step->id, [
            'sequence_id' => $step->sequence_id,
            'step_order' => $step->step_order,
        ]);

        return redirect()->back()->with('success', 'Sequence step updated.');
    }

    public function destroyStep(SequenceStep $step, AuditService $audit): RedirectResponse
    {
        $sequenceId = $step->sequence_id;
        $stepId = $step->id;
        $deletedOrder = $step->step_order;

        $step->delete();

        $remaining = SequenceStep::query()
            ->where('sequence_id', $sequenceId)
            ->orderBy('step_order')
            ->orderBy('id')
            ->get();

        foreach ($remaining as $index => $remainingStep) {
            $expectedOrder = $index + 1;
            if ($remainingStep->step_order !== $expectedOrder) {
                $remainingStep->update(['step_order' => $expectedOrder]);
            }
        }

        $audit->record('sequence_step.deleted', 'sequence_step', $stepId, [
            'sequence_id' => $sequenceId,
            'deleted_order' => $deletedOrder,
        ]);

        return redirect()->back()->with('success', 'Sequence step removed.');
    }

    public function enroll(Request $request, Sequence $sequence, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'contact_ids' => ['required', 'array', 'min:1'],
            'contact_ids.*' => [
                'required',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
        ]);

        $firstStep = $sequence->steps()->orderBy('step_order')->first();
        $initialStepOrder = $firstStep ? $firstStep->step_order : 1;
        $nextSendAt = $firstStep ? now()->addDays((int) $firstStep->delay_days) : now();

        $added = 0;

        foreach (array_unique(array_map('intval', $validated['contact_ids'])) as $contactId) {
            $alreadyEnrolled = SequenceEnrollment::query()
                ->where('sequence_id', $sequence->id)
                ->where('contact_id', $contactId)
                ->exists();

            if ($alreadyEnrolled) {
                continue;
            }

            SequenceEnrollment::create([
                'sequence_id' => $sequence->id,
                'contact_id' => $contactId,
                'enrolled_by' => $request->user()->id,
                'current_step' => $initialStepOrder,
                'status' => 'active',
                'next_send_at' => $nextSendAt,
            ]);

            $added++;
        }

        if ($added > 0) {
            $sequence->increment('enrolled_count', $added);
        }

        $audit->record('sequence.enrolled', 'sequence', $sequence->id, [
            'added_count' => $added,
        ]);

        return redirect()->back()->with(
            'success',
            $added > 0
                ? "Enrolled {$added} contact(s) into {$sequence->name}."
                : 'Selected contacts are already enrolled.'
        );
    }

    public function updateEnrollment(
        Request $request,
        SequenceEnrollment $enrollment,
        AuditService $audit
    ): RedirectResponse {
        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in(['active', 'paused'])],
        ]);

        $updates = ['status' => $validated['status']];

        if ($validated['status'] === 'active' && $enrollment->next_send_at === null) {
            $updates['next_send_at'] = now();
        }

        $enrollment->update($updates);

        $audit->record('sequence_enrollment.updated', 'sequence_enrollment', $enrollment->id, [
            'sequence_id' => $enrollment->sequence_id,
            'status' => $enrollment->status,
        ]);

        return redirect()->back()->with('success', 'Enrollment status updated.');
    }

    public function runDue(
        Sequence $sequence,
        SequenceService $sequenceService,
        AuditService $audit
    ): RedirectResponse {
        $orgId = TenantContext::id();
        $processed = $sequenceService->processDueEnrollments($orgId, $sequence->id);

        $audit->record('sequence.run_due', 'sequence', $sequence->id, [
            'processed' => $processed,
        ]);

        return redirect()->back()->with(
            'success',
            "Processed {$processed} due sequence email(s)."
        );
    }
}
