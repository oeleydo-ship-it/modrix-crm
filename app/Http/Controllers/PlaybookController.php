<?php

namespace App\Http\Controllers;

use App\Models\Playbook;
use App\Services\AiService;
use App\Services\AuditService;
use App\Support\TenantContext;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class PlaybookController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly AiService $ai,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $category = trim((string) $request->query('category', ''));

        $playbooks = Playbook::query()
            ->with('author:id,name,email,avatar_color,title')
            ->when($search !== '', function ($query) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $query->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(title) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(summary, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(content) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(category) LIKE ?', [$like])
                        ->orWhereHas('author', fn ($q) => $q->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->when($category !== '', fn ($query) => $query->where('category', $category))
            ->orderByDesc('pinned')
            ->orderByDesc('views_count')
            ->latest('id')
            ->get();

        return Inertia::render('Playbooks/Index', [
            'playbooks' => $playbooks,
            'filters' => [
                'search' => $search,
                'category' => $category,
            ],
            'categories' => Playbook::CATEGORIES,
        ]);
    }

    public function view(Playbook $playbook): JsonResponse
    {
        $playbook->increment('views_count');

        return response()->json([
            'id' => $playbook->id,
            'views_count' => (int) $playbook->fresh()->views_count,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validatePlaybook($request, true);

        $slugSource = trim((string) ($validated['slug'] ?? '')) !== ''
            ? (string) $validated['slug']
            : (string) $validated['title'];

        $playbook = Playbook::create([
            'org_id' => $orgId,
            'author_id' => $request->user()->id,
            'title' => $validated['title'],
            'slug' => Playbook::uniqueSlugForOrg($slugSource, $orgId),
            'category' => $validated['category'],
            'summary' => $validated['summary'] ?? null,
            'content' => $validated['content'],
            'pinned' => (bool) ($validated['pinned'] ?? false),
        ]);

        $this->audit->record('playbook.created', 'playbook', $playbook->id, [
            'title' => $playbook->title,
            'slug' => $playbook->slug,
            'category' => $playbook->category,
        ]);

        return redirect()->back()->with('success', "Playbook \"{$playbook->title}\" published.");
    }

    public function update(Request $request, Playbook $playbook): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validatePlaybook($request, false);

        $nextSlug = $playbook->slug;
        if (array_key_exists('slug', $validated) && trim((string) $validated['slug']) !== '') {
            $nextSlug = Playbook::uniqueSlugForOrg((string) $validated['slug'], $orgId, $playbook->id);
        } elseif (isset($validated['title']) && $validated['title'] !== $playbook->title && ! array_key_exists('slug', $validated)) {
            $nextSlug = Playbook::uniqueSlugForOrg((string) $validated['title'], $orgId, $playbook->id);
        }

        $playbook->update([
            'title' => $validated['title'] ?? $playbook->title,
            'slug' => $nextSlug,
            'category' => $validated['category'] ?? $playbook->category,
            'summary' => array_key_exists('summary', $validated) ? $validated['summary'] : $playbook->summary,
            'content' => $validated['content'] ?? $playbook->content,
            'pinned' => array_key_exists('pinned', $validated) ? (bool) $validated['pinned'] : $playbook->pinned,
        ]);

        $this->audit->record('playbook.updated', 'playbook', $playbook->id, [
            'title' => $playbook->title,
            'category' => $playbook->category,
        ]);

        return redirect()->back()->with('success', "Playbook \"{$playbook->title}\" updated.");
    }

    public function pin(Playbook $playbook): RedirectResponse
    {
        $playbook->update([
            'pinned' => ! $playbook->pinned,
        ]);

        $this->audit->record($playbook->pinned ? 'playbook.pinned' : 'playbook.unpinned', 'playbook', $playbook->id, [
            'title' => $playbook->title,
            'pinned' => $playbook->pinned,
        ]);

        $verb = $playbook->pinned ? 'pinned' : 'unpinned';

        return redirect()->back()->with('success', "Playbook \"{$playbook->title}\" {$verb}.");
    }

    public function destroy(Playbook $playbook): RedirectResponse
    {
        $id = $playbook->id;
        $title = $playbook->title;

        $playbook->delete();

        $this->audit->record('playbook.deleted', 'playbook', $id, [
            'title' => $title,
        ]);

        return redirect()->back()->with('success', "Playbook \"{$title}\" deleted.");
    }

    public function aiGenerate(Request $request): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'topic' => ['required', 'string', 'max:255'],
            'category' => ['nullable', Rule::in(Playbook::CATEGORIES)],
            'context' => ['nullable', 'string', 'max:1000'],
        ]);

        $topic = trim($validated['topic']);
        $category = $validated['category'] ?? 'sales';
        $extraContext = trim((string) ($validated['context'] ?? ''));

        $prompt = "Create a structured internal operational playbook for '{$topic}' (category: {$category}) for {$org->name}. "
            .($extraContext !== '' ? "Additional context: {$extraContext}. " : '')
            .'Include clear sections: Purpose & Outcome, Trigger Criteria, Step-by-Step Execution Checklist, Key Messaging / Scripts, and Success Metrics & Escalation Paths.';

        try {
            $result = $this->ai->chat(
                org: $org,
                user: $request->user(),
                message: $prompt,
                contextType: 'organization',
                contextId: $org->id,
            );
        } catch (DomainException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['ai' => [$e->getMessage()]],
            ], 422);
        }

        $assistant = $result['assistantMessage'];
        $provider = data_get($assistant->metadata, 'provider');
        $generatedTitle = Str::title($topic);
        $summary = "Actionable {$category} playbook covering {$topic}, standard operating steps, and KPI benchmarks for {$org->name}.";

        $content = $provider === 'modrix-local'
            ? $this->buildStructuredPlaybook($org->name, $generatedTitle, $category, $extraContext)
            : $assistant->content;

        $this->audit->record('playbook.ai_generated', 'playbook', null, [
            'topic' => $topic,
            'category' => $category,
            'provider' => $provider,
        ]);

        return response()->json([
            'title' => $generatedTitle,
            'category' => $category,
            'summary' => $summary,
            'content' => $content,
            'aiQuota' => $result['aiQuota'],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validatePlaybook(Request $request, bool $isCreate): array
    {
        $presence = $isCreate ? 'required' : 'sometimes';

        return $request->validate([
            'title' => [$presence, 'required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255'],
            'category' => [$presence, 'required', Rule::in(Playbook::CATEGORIES)],
            'summary' => ['nullable', 'string', 'max:1000'],
            'content' => [$presence, 'required', 'string'],
            'pinned' => ['sometimes', 'boolean'],
        ]);
    }

    private function buildStructuredPlaybook(string $orgName, string $title, string $category, string $extraContext): string
    {
        $catLabel = Str::ucfirst($category);
        $contextSection = $extraContext !== ''
            ? "\n\n## Workspace Context\n{$extraContext}"
            : '';

        return <<<MD
## 1. Objective & Outcome
Standardize how the {$orgName} {$catLabel} team executes **{$title}** so every stakeholder receives a consistent, measurable experience with clear accountability.{$contextSection}

## 2. When to Use This Playbook
- Triggered when an account, deal, or customer milestone enters the **{$catLabel}** workflow.
- Required before executive handoffs, commercial approvals, or SLA escalations.

## 3. Step-by-Step Execution Checklist
1. **Context Audit (Day 0):** Review CRM history, open activities, and primary stakeholder goals before initiating outreach.
2. **Alignment & Plan (Day 1–2):** Confirm scope, target timeline, and success criteria with internal and external owners.
3. **Core Execution (Day 3–5):** Deliver primary assets, validate technical or commercial requirements, and log notes in ModrixCRM.
4. **Verification & Handoff (Day 6+):** Confirm sign-off, update deal/project stages, and schedule a 14-day health check-in.

## 4. Key Talking Points & Best Practices
- Anchor every touchpoint on quantified customer impact and agreed target dates.
- Keep documentation concise, shared in writing within 24 hours of any live call.
- Escalate blockers exceeding 48 hours of inactivity to the team lead immediately.

## 5. Success Metrics & Escalation
- **Primary KPI:** On-time completion rate >= 90% and stakeholder responsiveness within 2 business days.
- **Escalation Path:** Loop in the Account Owner and Delivery Lead if timeline risk or commercial objections emerge.
MD;
    }
}
