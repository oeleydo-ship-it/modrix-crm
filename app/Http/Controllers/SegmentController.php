<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Segment;
use App\Models\Sequence;
use App\Models\SequenceEnrollment;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SegmentController extends Controller
{
    public function index(): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $segments = Segment::query()
            ->with('creator:id,name,avatar_color')
            ->latest('id')
            ->get();

        $kpis = [
            'total' => $segments->count(),
            'contactSegments' => $segments->where('entity_type', 'contact')->count(),
            'dealSegments' => $segments->where('entity_type', 'deal')->count(),
            'totalMatchedRecords' => (int) $segments->sum('cached_count'),
        ];

        $sequences = Sequence::query()
            ->orderBy('name')
            ->get(['id', 'name', 'active', 'enrolled_count']);

        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color']);

        $companies = Company::query()
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Segments/Index', [
            'segments' => $segments,
            'kpis' => $kpis,
            'sequences' => $sequences,
            'members' => $members,
            'companies' => $companies,
        ]);
    }

    public function show(Segment $segment): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $query = $segment->evaluateQuery();
        $segment->load('creator:id,name,avatar_color');

        $records = $this->applyDisplayEagerLoadsAndOrdering($query, $segment->entity_type)
            ->limit(100)
            ->get();

        $sequences = Sequence::query()
            ->orderBy('name')
            ->get(['id', 'name', 'active', 'enrolled_count']);

        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color']);

        $companies = Company::query()
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Segments/Show', [
            'segment' => $segment,
            'records' => $records,
            'sequences' => $sequences,
            'members' => $members,
            'companies' => $companies,
        ]);
    }

    public function preview(Request $request): JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateRulePayload($request, requireName: false);

        $query = Segment::buildQueryFor(
            $validated['entity_type'],
            $validated['match_mode'],
            $validated['rules'],
            $orgId
        );

        $count = (clone $query)->count();
        $sample = $this->applyDisplayEagerLoadsAndOrdering($query, $validated['entity_type'])
            ->limit(8)
            ->get();

        return response()->json([
            'count' => $count,
            'sample' => $sample,
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateRulePayload($request, requireName: true);

        $segment = Segment::create([
            'created_by' => $request->user()?->id,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'entity_type' => $validated['entity_type'],
            'match_mode' => $validated['match_mode'],
            'rules' => $validated['rules'],
        ]);

        $segment->evaluateQuery();

        $audit->record('segment.created', 'segment', $segment->id, [
            'name' => $segment->name,
            'entity_type' => $segment->entity_type,
            'cached_count' => $segment->cached_count,
        ]);

        return redirect()
            ->route('segments.show', $segment)
            ->with('success', 'Segment created.');
    }

    public function update(Request $request, Segment $segment, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateRulePayload($request, requireName: true);

        $segment->update([
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'entity_type' => $validated['entity_type'],
            'match_mode' => $validated['match_mode'],
            'rules' => $validated['rules'],
        ]);

        $segment->evaluateQuery();

        $audit->record('segment.updated', 'segment', $segment->id, [
            'name' => $segment->name,
            'entity_type' => $segment->entity_type,
            'cached_count' => $segment->cached_count,
        ]);

        return redirect()->back()->with('success', 'Segment updated.');
    }

    public function destroy(Segment $segment, AuditService $audit): RedirectResponse
    {
        $id = $segment->id;
        $name = $segment->name;
        $segment->delete();

        $audit->record('segment.deleted', 'segment', $id, [
            'name' => $name,
        ]);

        return redirect()->route('segments.index')->with('success', 'Segment deleted.');
    }

    public function exportCsv(Segment $segment): StreamedResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $query = $segment->evaluateQuery();
        $records = $this->applyDisplayEagerLoadsAndOrdering($query, $segment->entity_type)->get();

        $slug = Str::slug($segment->name) ?: 'segment';
        $filename = sprintf('%s-%s.csv', $slug, now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($segment, $records): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            if ($segment->entity_type === 'contact') {
                fputcsv($handle, ['ID', 'Name', 'Email', 'Phone', 'Role Title', 'Company', 'Owner', 'Lead Status', 'Lead Score']);
                foreach ($records as $contact) {
                    fputcsv($handle, [
                        $contact->id,
                        $contact->name,
                        $contact->email ?? '',
                        $contact->phone ?? '',
                        $contact->role_title ?? '',
                        $contact->company?->name ?? '',
                        $contact->owner?->name ?? '',
                        $contact->lead_status,
                        $contact->lead_score,
                    ]);
                }
            } elseif ($segment->entity_type === 'deal') {
                fputcsv($handle, ['ID', 'Title', 'Company', 'Contact', 'Owner', 'Stage', 'Value', 'Probability', 'AI Win Score', 'Expected Close Date']);
                foreach ($records as $deal) {
                    fputcsv($handle, [
                        $deal->id,
                        $deal->title,
                        $deal->company?->name ?? '',
                        $deal->contact?->name ?? '',
                        $deal->owner?->name ?? '',
                        $deal->stage,
                        $deal->value,
                        $deal->probability,
                        $deal->ai_win_score ?? '',
                        $deal->expected_close_date?->toDateString() ?? '',
                    ]);
                }
            } else {
                fputcsv($handle, ['ID', 'Name', 'Domain', 'Industry', 'Size', 'ARR', 'Location']);
                foreach ($records as $company) {
                    fputcsv($handle, [
                        $company->id,
                        $company->name,
                        $company->domain ?? '',
                        $company->industry ?? '',
                        $company->size ?? '',
                        $company->arr,
                        $company->location ?? '',
                    ]);
                }
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function enrollSequence(
        Request $request,
        Segment $segment,
        AuditService $audit
    ): RedirectResponse {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        if ($segment->entity_type !== 'contact') {
            throw ValidationException::withMessages([
                'segment' => 'Only contact segments can be enrolled into an email sequence.',
            ]);
        }

        $validated = $request->validate([
            'sequence_id' => [
                'required',
                'integer',
                Rule::exists('sequences', 'id')->where('org_id', $orgId),
            ],
        ]);

        $sequence = Sequence::query()->findOrFail((int) $validated['sequence_id']);
        $contactIds = $segment->evaluateQuery()->pluck('id');

        $firstStep = $sequence->steps()->orderBy('step_order')->first();
        $initialStepOrder = $firstStep ? $firstStep->step_order : 1;
        $nextSendAt = $firstStep ? now()->addDays((int) $firstStep->delay_days) : now();

        $added = 0;

        foreach ($contactIds as $contactId) {
            $alreadyEnrolled = SequenceEnrollment::query()
                ->where('sequence_id', $sequence->id)
                ->where('contact_id', (int) $contactId)
                ->exists();

            if ($alreadyEnrolled) {
                continue;
            }

            SequenceEnrollment::create([
                'sequence_id' => $sequence->id,
                'contact_id' => (int) $contactId,
                'enrolled_by' => $request->user()?->id,
                'current_step' => $initialStepOrder,
                'status' => 'active',
                'next_send_at' => $nextSendAt,
            ]);

            $added++;
        }

        if ($added > 0) {
            $sequence->increment('enrolled_count', $added);
        }

        $audit->record('segment.enrolled_sequence', 'segment', $segment->id, [
            'sequence_id' => $sequence->id,
            'sequence_name' => $sequence->name,
            'matched_contacts' => $contactIds->count(),
            'added_count' => $added,
        ]);

        return redirect()->back()->with(
            'success',
            $added > 0
                ? "Enrolled {$added} contact(s) into {$sequence->name}."
                : "All matching contacts are already enrolled in {$sequence->name}."
        );
    }

    /**
     * @return array{name?: string, description?: string|null, entity_type: string, match_mode: string, rules: array<int, array<string, mixed>>}
     */
    private function validateRulePayload(Request $request, bool $requireName): array
    {
        $entityType = (string) $request->input('entity_type', '');
        $allowedFields = Segment::allowedFieldsFor($entityType);

        $rules = [
            'entity_type' => ['required', 'string', Rule::in(Segment::ENTITY_TYPES)],
            'match_mode' => ['required', 'string', Rule::in(Segment::MATCH_MODES)],
            'rules' => ['present', 'array'],
            'rules.*.field' => ['required', 'string', Rule::in($allowedFields)],
            'rules.*.operator' => ['required', 'string', Rule::in(Segment::OPERATORS)],
            'rules.*.value' => ['required'],
        ];

        if ($requireName) {
            $rules['name'] = ['required', 'string', 'max:255'];
            $rules['description'] = ['nullable', 'string', 'max:2000'];
        }

        $validated = $request->validate($rules);

        $normalizedRules = [];
        foreach ($validated['rules'] as $rule) {
            $normalizedRules[] = [
                'field' => (string) $rule['field'],
                'operator' => (string) $rule['operator'],
                'value' => is_bool($rule['value']) ? ($rule['value'] ? '1' : '0') : (string) $rule['value'],
            ];
        }

        $validated['rules'] = $normalizedRules;

        return $validated;
    }

    private function applyDisplayEagerLoadsAndOrdering(Builder $query, string $entityType): Builder
    {
        return match ($entityType) {
            'contact' => $query
                ->with(['company:id,name', 'owner:id,name,avatar_color'])
                ->orderByDesc('lead_score')
                ->orderBy('id'),
            'deal' => $query
                ->with(['company:id,name', 'contact:id,name', 'owner:id,name,avatar_color'])
                ->orderByDesc('value')
                ->orderBy('id'),
            'company' => $query
                ->withCount(['contacts', 'deals'])
                ->orderByDesc('arr')
                ->orderBy('id'),
            default => $query->orderBy('id'),
        };
    }
}
