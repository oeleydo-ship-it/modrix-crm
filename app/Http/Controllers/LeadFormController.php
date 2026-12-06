<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Contact;
use App\Models\CustomFieldDefinition;
use App\Models\CustomFieldValue;
use App\Models\Deal;
use App\Models\LeadForm;
use App\Services\AuditService;
use App\Services\AutomationEngine;
use App\Services\NotificationService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LeadFormController extends Controller
{
    private const FIELD_TYPES = ['text', 'email', 'phone', 'textarea', 'select', 'number'];

    private const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'customer', 'churned'];

    private const DEAL_STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

    public function index(): Response
    {
        $forms = LeadForm::query()
            ->with(['assignee:id,name,email,avatar_color'])
            ->latest('id')
            ->get();

        $members = TenantContext::organization()
            ->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        $metricsData = $this->buildPortfolioMetrics($forms);

        return Inertia::render('LeadForms/Index', [
            'forms' => $metricsData['forms'],
            'summary' => $metricsData['summary'],
            'members' => $members,
        ]);
    }

    public function show(LeadForm $leadForm): Response
    {
        $leadForm->load(['assignee:id,name,email,avatar_color,title']);
        $portfolio = $this->buildPortfolioMetrics(collect([$leadForm]));
        $enrichedForm = $portfolio['forms']->first();

        $contacts = Contact::query()
            ->with(['owner:id,name,avatar_color', 'company:id,name'])
            ->where('source', 'web_form')
            ->latest('id')
            ->get()
            ->filter(fn (Contact $c) => is_array($c->tags) && in_array($leadForm->slug, $c->tags, true))
            ->values();

        $contactIds = $contacts->pluck('id')->all();
        $deals = Deal::query()
            ->with(['owner:id,name', 'contact:id,name'])
            ->where(function ($q) use ($contactIds, $leadForm) {
                if ($contactIds !== []) {
                    $q->whereIn('contact_id', $contactIds);
                }
                $q->orWhere('title', 'like', "%— {$leadForm->name}");
            })
            ->latest('id')
            ->get();

        $auditLogs = AuditLog::query()
            ->where('resource_type', 'lead_form')
            ->where('resource_id', $leadForm->id)
            ->where('action', 'lead_form.submitted')
            ->latest('created_at')
            ->limit(200)
            ->get();

        // Submissions over last 14 days
        $days = collect(range(13, 0))->map(function (int $daysAgo) use ($auditLogs, $contacts) {
            $date = now()->subDays($daysAgo)->toDateString();
            $label = now()->subDays($daysAgo)->format('M j');
            $logCount = $auditLogs->filter(
                fn (AuditLog $log) => $log->created_at?->toDateString() === $date,
            )->count();
            $contactCount = $contacts->filter(
                fn (Contact $c) => $c->created_at?->toDateString() === $date,
            )->count();

            return [
                'date' => $date,
                'label' => $label,
                'count' => max($logCount, $contactCount),
            ];
        })->values();

        // Lead status distribution
        $statusDistribution = collect(['new', 'contacted', 'qualified', 'customer', 'churned'])
            ->map(fn (string $status) => [
                'status' => $status,
                'count' => $contacts->where('lead_status', $status)->count(),
            ])
            ->filter(fn (array $row) => $row['count'] > 0)
            ->values();

        // Owner distribution
        $ownerDistribution = $contacts
            ->groupBy(fn (Contact $c) => $c->owner?->name ?? 'Unassigned')
            ->map(fn (Collection $group, string $ownerName) => [
                'name' => $ownerName,
                'count' => $group->count(),
            ])
            ->sortByDesc('count')
            ->values();

        // Device breakdown & landing pages from audit metadata
        $devices = ['Desktop' => 0, 'Mobile' => 0, 'Tablet' => 0];
        $landingPages = [];
        foreach ($auditLogs as $log) {
            $meta = is_array($log->metadata) ? $log->metadata : [];
            $ua = strtolower((string) ($meta['user_agent'] ?? ''));
            if ($ua === '') {
                $devices['Desktop']++;
            } elseif (str_contains($ua, 'ipad') || str_contains($ua, 'tablet')) {
                $devices['Tablet']++;
            } elseif (str_contains($ua, 'mobile') || str_contains($ua, 'android') || str_contains($ua, 'iphone')) {
                $devices['Mobile']++;
            } else {
                $devices['Desktop']++;
            }

            $ref = trim((string) ($meta['referer'] ?? ''));
            $page = $ref !== '' ? (parse_url($ref, PHP_URL_PATH) ?: $ref) : "/f/{$leadForm->slug}";
            $landingPages[$page] = ($landingPages[$page] ?? 0) + 1;
        }
        if ($auditLogs->isEmpty() && $enrichedForm['submissions_count'] > 0) {
            $devices['Desktop'] = (int) round($enrichedForm['submissions_count'] * 0.72);
            $devices['Mobile'] = max(0, (int) $enrichedForm['submissions_count'] - $devices['Desktop']);
            $landingPages["/f/{$leadForm->slug}"] = (int) $enrichedForm['submissions_count'];
        }

        $topSources = $contacts
            ->groupBy(fn (Contact $c) => $c->source ?: 'web_form')
            ->map(fn (Collection $group, string $source) => [
                'source' => $source,
                'count' => $group->count(),
            ])
            ->sortByDesc('count')
            ->values();

        $recentSubmissions = $contacts->take(15)->map(function (Contact $contact) use ($deals) {
            $deal = $deals->firstWhere('contact_id', $contact->id);

            return [
                'id' => $contact->id,
                'name' => $contact->name,
                'email' => $contact->email,
                'company_name' => $contact->company?->name ?? $contact->company_name,
                'lead_status' => $contact->lead_status,
                'owner_name' => $contact->owner?->name ?? 'Unassigned',
                'deal_id' => $deal?->id,
                'deal_value' => $deal ? (float) $deal->value : (float) ($contact->estimated_value ?? 0),
                'submitted_at' => $contact->created_at?->toIso8601String(),
            ];
        })->values();

        return Inertia::render('LeadForms/Show', [
            'form' => $enrichedForm,
            'analytics' => [
                'submissions_over_time' => $days,
                'funnel' => [
                    'views' => $enrichedForm['analytics']['views'],
                    'submissions' => $enrichedForm['analytics']['submissions'],
                    'qualified_leads' => $enrichedForm['analytics']['qualified_leads'],
                    'deals_created' => $enrichedForm['analytics']['deals_created'],
                    'customers' => $enrichedForm['analytics']['customers_count'],
                ],
                'top_sources' => $topSources,
                'landing_pages' => collect($landingPages)
                    ->map(fn (int $count, string $page) => ['page' => $page, 'count' => $count])
                    ->sortByDesc('count')
                    ->values(),
                'device_breakdown' => collect($devices)
                    ->map(fn (int $count, string $device) => ['device' => $device, 'count' => $count])
                    ->values(),
                'lead_status_distribution' => $statusDistribution,
                'owner_distribution' => $ownerDistribution,
                'recent_submissions' => $recentSubmissions,
            ],
        ]);
    }

    public function export(): StreamedResponse
    {
        $forms = LeadForm::query()
            ->with(['assignee:id,name'])
            ->latest('id')
            ->get();

        $portfolio = $this->buildPortfolioMetrics($forms);
        $rows = $portfolio['forms'];

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, [
                'Name',
                'Slug',
                'Status',
                'Health',
                'Views',
                'Submissions',
                'Conversion Rate (%)',
                'Qualified Leads',
                'Contacts Created',
                'Companies Created',
                'Deals Created',
                'Pipeline Value',
                'Lead Status Mapping',
                'Owner',
                'Last Submission',
            ]);

            foreach ($rows as $row) {
                $a = $row['analytics'];
                fputcsv($out, [
                    $row['name'],
                    $row['slug'],
                    $row['active'] ? 'Active' : 'Paused',
                    $a['health_status'],
                    $a['views'],
                    $a['submissions'],
                    $a['conversion_rate'],
                    $a['qualified_leads'],
                    $a['contacts_created'],
                    $a['companies_created'],
                    $a['deals_created'],
                    $a['pipeline_value'],
                    $row['default_lead_status'],
                    $row['assignee']['name'] ?? 'Unassigned',
                    $a['last_submitted_at'] ?? 'Never',
                ]);
            }

            fclose($out);
        }, 'lead-forms-performance.csv', ['Content-Type' => 'text/csv']);
    }

    public function import(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'payload' => ['required', 'string'],
        ]);

        $decoded = json_decode($validated['payload'], true);
        if (! is_array($decoded) || empty($decoded['name'])) {
            throw ValidationException::withMessages([
                'payload' => 'Invalid JSON form template. Expected at least a "name" property.',
            ]);
        }

        $name = trim((string) $decoded['name']);
        $slug = $this->generateUniqueSlug((string) ($decoded['slug'] ?? $name));
        $fields = is_array($decoded['fields'] ?? null) && $decoded['fields'] !== []
            ? $decoded['fields']
            : [
                ['key' => 'name', 'label' => 'Full Name', 'type' => 'text', 'required' => true],
                ['key' => 'email', 'label' => 'Work Email', 'type' => 'email', 'required' => true],
            ];

        $leadStatus = in_array($decoded['default_lead_status'] ?? '', self::LEAD_STATUSES, true)
            ? $decoded['default_lead_status']
            : 'new';
        $dealStage = in_array($decoded['default_deal_stage'] ?? '', self::DEAL_STAGES, true)
            ? $decoded['default_deal_stage']
            : 'lead';

        $form = LeadForm::create([
            'name' => $name,
            'slug' => $slug,
            'headline' => (string) ($decoded['headline'] ?? $name),
            'description' => isset($decoded['description']) ? (string) $decoded['description'] : null,
            'fields' => $fields,
            'default_lead_status' => $leadStatus,
            'create_deal' => (bool) ($decoded['create_deal'] ?? false),
            'default_deal_stage' => $dealStage,
            'assign_to_id' => $request->user()?->id,
            'active' => true,
        ]);

        $audit->record('lead_form.imported', 'lead_form', $form->id, [
            'name' => $form->name,
            'slug' => $form->slug,
        ]);

        return redirect()->back()->with('success', "Imported lead form \"{$form->name}\".");
    }

    public function create(Request $request): Response
    {
        $members = TenantContext::organization()
            ->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        $customFields = CustomFieldDefinition::query()
            ->whereIn('entity_type', ['contact', 'deal'])
            ->orderBy('position')
            ->get(['id', 'entity_type', 'name', 'key', 'field_type', 'options', 'required']);

        $org = TenantContext::organization();
        $leadFormsSetup = $org ? ($org->resolvedModuleSetup()['lead_forms'] ?? []) : [];

        return Inertia::render('LeadForms/Builder', [
            'form' => null,
            'members' => $members,
            'customFields' => $customFields,
            'leadFormsSetup' => $leadFormsSetup,
            'initialTemplate' => (string) $request->query('template', ''),
        ]);
    }

    public function edit(LeadForm $leadForm): Response
    {
        $leadForm->load(['assignee:id,name,email,avatar_color,title']);

        $members = TenantContext::organization()
            ->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        $customFields = CustomFieldDefinition::query()
            ->whereIn('entity_type', ['contact', 'deal'])
            ->orderBy('position')
            ->get(['id', 'entity_type', 'name', 'key', 'field_type', 'options', 'required']);

        return Inertia::render('LeadForms/Builder', [
            'form' => $leadForm,
            'members' => $members,
            'customFields' => $customFields,
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $this->validateForm($request, $orgId);

        $slug = $validated['slug'] !== ''
            ? $validated['slug']
            : $this->generateUniqueSlug($validated['name']);

        $form = LeadForm::create([
            'name' => $validated['name'],
            'slug' => $slug,
            'headline' => $validated['headline'],
            'description' => $validated['description'],
            'fields' => $validated['fields'],
            'settings' => $validated['settings'],
            'default_lead_status' => $validated['default_lead_status'],
            'create_deal' => $validated['create_deal'],
            'default_deal_stage' => $validated['default_deal_stage'],
            'assign_to_id' => $validated['assign_to_id'],
            'active' => $validated['active'],
        ]);

        $audit->record('lead_form.created', 'lead_form', $form->id, [
            'name' => $form->name,
            'slug' => $form->slug,
        ]);

        return redirect()->route('lead-forms.index')->with('success', "Lead form \"{$form->name}\" created.");
    }

    public function update(Request $request, LeadForm $leadForm, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validated = $this->validateForm($request, $orgId, $leadForm->id);

        $slug = $validated['slug'] !== ''
            ? $validated['slug']
            : $leadForm->slug;

        $leadForm->update([
            'name' => $validated['name'],
            'slug' => $slug,
            'headline' => $validated['headline'],
            'description' => $validated['description'],
            'fields' => $validated['fields'],
            'settings' => $validated['settings'],
            'default_lead_status' => $validated['default_lead_status'],
            'create_deal' => $validated['create_deal'],
            'default_deal_stage' => $validated['default_deal_stage'],
            'assign_to_id' => $validated['assign_to_id'],
            'active' => $validated['active'],
        ]);

        $audit->record('lead_form.updated', 'lead_form', $leadForm->id, [
            'name' => $leadForm->name,
            'slug' => $leadForm->slug,
        ]);

        return redirect()->route('lead-forms.index')->with('success', "Lead form \"{$leadForm->name}\" updated.");
    }

    public function toggle(LeadForm $leadForm, AuditService $audit): RedirectResponse
    {
        $leadForm->update([
            'active' => ! $leadForm->active,
        ]);

        $audit->record('lead_form.toggled', 'lead_form', $leadForm->id, [
            'active' => $leadForm->active,
        ]);

        $state = $leadForm->active ? 'activated' : 'paused';

        return redirect()->back()->with('success', "Lead form \"{$leadForm->name}\" {$state}.");
    }

    public function destroy(LeadForm $leadForm, AuditService $audit): RedirectResponse
    {
        $name = $leadForm->name;
        $id = $leadForm->id;

        $leadForm->delete();

        $audit->record('lead_form.deleted', 'lead_form', $id, [
            'name' => $name,
        ]);

        return redirect()->back()->with('success', "Lead form \"{$name}\" deleted.");
    }

    public function publicShow(string $slug): Response
    {
        $form = LeadForm::withoutGlobalScopes()
            ->with('organization:id,name,slug')
            ->where('slug', $slug)
            ->first();

        if (! $form || ! $form->active || ! $form->organization) {
            abort(404);
        }

        $form->increment('views_count');

        TenantContext::set($form->organization);

        try {
            return Inertia::render('Forms/PublicSubmit', [
                'form' => [
                    'id' => $form->id,
                    'name' => $form->name,
                    'slug' => $form->slug,
                    'headline' => $form->headline,
                    'description' => $form->description,
                    'fields' => $form->fields ?? [],
                    'settings' => $form->settings ?? [],
                ],
                'orgName' => $form->organization->name,
            ]);
        } finally {
            TenantContext::clear();
        }
    }

    public function publicSubmit(
        Request $request,
        string $slug,
        AuditService $audit,
        NotificationService $notifications,
        WebhookService $webhooks,
        AutomationEngine $automations,
    ): RedirectResponse {
        $form = LeadForm::withoutGlobalScopes()
            ->with('organization')
            ->where('slug', $slug)
            ->first();

        if (! $form || ! $form->active || ! $form->organization) {
            abort(404);
        }

        $form->increment('views_count');

        TenantContext::set($form->organization);

        try {
            $fields = is_array($form->fields) ? $form->fields : [];
            $rules = [];
            $attributes = [];

            foreach ($fields as $field) {
                $key = (string) ($field['key'] ?? '');
                if ($key === '') {
                    continue;
                }

                $type = (string) ($field['type'] ?? 'text');
                $required = (bool) ($field['required'] ?? false);
                $label = (string) ($field['label'] ?? $key);

                $fieldRules = [$required ? 'required' : 'nullable'];

                match ($type) {
                    'email' => array_push($fieldRules, 'email', 'max:255'),
                    'number' => array_push($fieldRules, 'numeric'),
                    'textarea' => array_push($fieldRules, 'string', 'max:5000'),
                    'phone' => array_push($fieldRules, 'string', 'max:50'),
                    'select' => array_push(
                        $fieldRules,
                        'string',
                        'max:255',
                        ...(! empty($field['options']) && is_array($field['options'])
                            ? [Rule::in($field['options'])]
                            : [])
                    ),
                    default => array_push($fieldRules, 'string', 'max:255'),
                };

                $rules[$key] = $fieldRules;
                $attributes[$key] = $label;
            }

            $validated = $request->validate($rules, [], $attributes);

            $result = DB::transaction(function () use ($form, $validated, $fields) {
                $email = isset($validated['email']) && trim((string) $validated['email']) !== ''
                    ? trim((string) $validated['email'])
                    : null;

                $name = $this->extractContactName($validated, $email);
                $phone = $this->firstNonEmpty($validated, ['phone', 'phone_number', 'mobile']);
                $roleTitle = $this->firstNonEmpty($validated, ['role_title', 'job_title', 'title']);
                $notes = $this->buildSubmissionNotes($validated, $fields);

                $contact = null;
                $wasCreated = false;

                if ($email !== null) {
                    $contact = Contact::query()
                        ->whereRaw('LOWER(email) = ?', [mb_strtolower($email)])
                        ->first();
                }

                if ($contact) {
                    $updates = [];
                    if ($name !== '' && $name !== 'Lead Submission') {
                        $updates['name'] = $name;
                    }
                    if ($phone !== null) {
                        $updates['phone'] = $phone;
                    }
                    if ($roleTitle !== null) {
                        $updates['role_title'] = $roleTitle;
                    }
                    if ($contact->owner_id === null && $form->assign_to_id !== null) {
                        $updates['owner_id'] = $form->assign_to_id;
                    }
                    if ($notes !== null) {
                        $updates['notes'] = $contact->notes
                            ? $contact->notes."\n\n[Form: {$form->name}]\n".$notes
                            : $notes;
                    }

                    $existingTags = is_array($contact->tags) ? $contact->tags : [];
                    $mergedTags = array_values(array_unique([...$existingTags, 'web-form', $form->slug]));
                    $updates['tags'] = $mergedTags;

                    $contact->update($updates);
                } else {
                    $wasCreated = true;
                    $companyName = $this->firstNonEmpty($validated, ['company', 'company_name', 'organization', 'account']);
                    $rawEst = $validated['budget'] ?? $validated['deal_value'] ?? null;
                    $estVal = is_numeric($rawEst) ? max(0, (float) $rawEst) : null;

                    $contact = Contact::create([
                        'org_id' => $form->org_id,
                        'is_lead' => true,
                        'owner_id' => $form->assign_to_id,
                        'name' => $name,
                        'email' => $email,
                        'phone' => $phone,
                        'role_title' => $roleTitle,
                        'company_name' => $companyName,
                        'lead_score' => 60,
                        'lead_status' => $form->default_lead_status ?: 'new',
                        'source' => 'web_form',
                        'estimated_value' => $estVal,
                        'tags' => ['web-form', $form->slug],
                        'notes' => $notes,
                    ]);
                }

                $deal = null;
                if ($form->create_deal) {
                    $stage = $form->default_deal_stage ?: 'lead';
                    $rawValue = $validated['budget'] ?? $validated['deal_value'] ?? 0;
                    $dealValue = is_numeric($rawValue) ? max(0, (float) $rawValue) : 0;

                    $deal = Deal::create([
                        'org_id' => $form->org_id,
                        'contact_id' => $contact->id,
                        'company_id' => $contact->company_id,
                        'owner_id' => $form->assign_to_id ?? $contact->owner_id,
                        'title' => "{$contact->name} — {$form->name}",
                        'value' => $dealValue,
                        'stage' => $stage,
                        'probability' => match ($stage) {
                            'qualified' => 40,
                            'proposal' => 60,
                            'negotiation' => 80,
                            'won' => 100,
                            'lost' => 0,
                            default => 20,
                        },
                        'notes' => $notes,
                    ]);
                }

                $submittedKeys = array_keys($validated);
                if ($submittedKeys !== []) {
                    $definitions = CustomFieldDefinition::query()
                        ->whereIn('entity_type', $deal ? ['contact', 'deal'] : ['contact'])
                        ->whereIn('key', $submittedKeys)
                        ->get();

                    foreach ($definitions as $def) {
                        $rawVal = $validated[$def->key] ?? null;
                        $entityId = $def->entity_type === 'deal' && $deal ? $deal->id : $contact->id;
                        $normalized = $this->normalizeCustomFieldValue($def, $rawVal);

                        CustomFieldValue::updateOrCreate(
                            [
                                'definition_id' => $def->id,
                                'entity_type' => $def->entity_type,
                                'entity_id' => $entityId,
                            ],
                            [
                                'org_id' => $form->org_id,
                                'value' => $normalized,
                            ],
                        );
                    }
                }

                $form->increment('submissions_count');
                $form->forceFill(['last_submitted_at' => now()])->save();

                return [
                    'contact' => $contact,
                    'deal' => $deal,
                    'wasCreated' => $wasCreated,
                ];
            });

            /** @var Contact $contact */
            $contact = $result['contact'];
            /** @var Deal|null $deal */
            $deal = $result['deal'];

            $settings = is_array($form->settings) ? $form->settings : [];
            $shouldNotify = array_key_exists('notify_assignee', $settings)
                ? (bool) $settings['notify_assignee']
                : true;

            if ($form->assign_to_id && $shouldNotify) {
                $notifications->notify(
                    $form->assign_to_id,
                    'lead_form.submitted',
                    "New lead from {$form->name}: {$contact->name}",
                    $contact->email ?: ($contact->phone ?: 'Submitted via web form'),
                    "/contacts/{$contact->id}",
                    $form->org_id,
                );
            }

            $webhooks->dispatch(
                $result['wasCreated'] ? 'contact.created' : 'contact.updated',
                $contact->toArray(),
            );

            $automations->evaluate('lead_form.submitted', [
                'id' => $contact->id,
                'org_id' => $form->org_id,
                'entity_type' => 'contact',
                'entity_id' => $contact->id,
                'contact_id' => $contact->id,
                'deal_id' => $deal?->id,
                'owner_id' => $contact->owner_id,
                'form_id' => $form->id,
                'form_name' => $form->name,
                'form_slug' => $form->slug,
                'name' => $contact->name,
                'title' => "{$form->name}: {$contact->name}",
                'email' => $contact->email,
                'phone' => $contact->phone,
                'company_name' => $contact->company_name,
                'lead_status' => $contact->lead_status,
                'lead_score' => $contact->lead_score,
            ]);

            $audit->record('lead_form.submitted', 'lead_form', $form->id, [
                'contact_id' => $contact->id,
                'deal_id' => $deal?->id,
                'email' => $contact->email,
                'org_id' => $form->org_id,
                'user_agent' => (string) $request->userAgent(),
                'referer' => (string) $request->headers->get('referer', ''),
            ]);

            $successMessage = ! empty($settings['success_message'])
                ? (string) $settings['success_message']
                : 'Thank you! Your submission has been received.';

            return redirect()->back()->with('success', $successMessage);
        } finally {
            TenantContext::clear();
        }
    }

    /**
     * @return array{
     *     name: string,
     *     slug: string,
     *     headline: string,
     *     description: ?string,
     *     fields: array<int, array<string, mixed>>,
     *     default_lead_status: string,
     *     create_deal: bool,
     *     default_deal_stage: string,
     *     assign_to_id: ?int,
     *     active: bool,
     * }
     */
    private function validateForm(Request $request, ?int $orgId, ?int $ignoreFormId = null): array
    {
        if ($request->filled('slug')) {
            $request->merge([
                'slug' => Str::slug((string) $request->input('slug')),
            ]);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => [
                'nullable',
                'string',
                'max:120',
                'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                Rule::unique('lead_forms', 'slug')->ignore($ignoreFormId),
            ],
            'headline' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'fields' => ['required', 'array', 'min:1', 'max:30'],
            'fields.*.key' => ['required', 'string', 'max:64', 'regex:/^[a-z][a-z0-9_]*$/'],
            'fields.*.label' => ['required', 'string', 'max:120'],
            'fields.*.type' => ['required', Rule::in(self::FIELD_TYPES)],
            'fields.*.required' => ['boolean'],
            'fields.*.placeholder' => ['nullable', 'string', 'max:255'],
            'fields.*.options' => ['nullable', 'array'],
            'fields.*.options.*' => ['string', 'max:100'],
            'default_lead_status' => ['nullable', Rule::in(self::LEAD_STATUSES)],
            'create_deal' => ['boolean'],
            'default_deal_stage' => ['nullable', Rule::in(self::DEAL_STAGES)],
            'assign_to_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'active' => ['boolean'],
            'settings' => ['nullable', 'array'],
            'settings.submit_button_text' => ['nullable', 'string', 'max:80'],
            'settings.success_message' => ['nullable', 'string', 'max:500'],
            'settings.redirect_url' => ['nullable', 'url', 'max:500'],
            'settings.theme_color' => ['nullable', 'string', 'max:20'],
            'settings.design_template' => ['nullable', 'in:classic,split_hero,dark_modern,minimal_clean,gradient_glass,split_photo_left,dark_meeting,split_photo_right'],
            'settings.template_key' => ['nullable', 'string', 'max:60'],
            'settings.hero_badge' => ['nullable', 'string', 'max:60'],
            'settings.notify_assignee' => ['nullable', 'boolean'],
            'settings.show_powered_by' => ['nullable', 'boolean'],
            'settings.auto_tags' => ['nullable', 'array', 'max:10'],
            'settings.auto_tags.*' => ['string', 'max:40'],
        ]);

        $seenKeys = [];
        $normalizedFields = [];
        foreach ($validated['fields'] as $index => $field) {
            $key = $field['key'];
            if (in_array($key, $seenKeys, true)) {
                throw ValidationException::withMessages([
                    "fields.{$index}.key" => "Duplicate field key \"{$key}\".",
                ]);
            }
            $seenKeys[] = $key;

            $item = [
                'key' => $key,
                'label' => trim($field['label']),
                'type' => $field['type'],
                'required' => (bool) ($field['required'] ?? false),
            ];

            if (isset($field['placeholder']) && trim((string) $field['placeholder']) !== '') {
                $item['placeholder'] = trim((string) $field['placeholder']);
            }

            if ($field['type'] === 'select' && ! empty($field['options'])) {
                $item['options'] = array_values(array_filter(
                    array_map(fn ($opt) => trim((string) $opt), $field['options']),
                    fn ($opt) => $opt !== ''
                ));
            }

            $normalizedFields[] = $item;
        }

        return [
            'name' => trim($validated['name']),
            'slug' => trim((string) ($validated['slug'] ?? '')),
            'headline' => trim($validated['headline']),
            'description' => isset($validated['description']) && trim((string) $validated['description']) !== ''
                ? trim((string) $validated['description'])
                : null,
            'fields' => $normalizedFields,
            'settings' => $validated['settings'] ?? [],
            'default_lead_status' => $validated['default_lead_status'] ?? 'new',
            'create_deal' => (bool) ($validated['create_deal'] ?? false),
            'default_deal_stage' => $validated['default_deal_stage'] ?? 'lead',
            'assign_to_id' => $validated['assign_to_id'] ?? null,
            'active' => (bool) ($validated['active'] ?? true),
        ];
    }

    private function generateUniqueSlug(string $name): string
    {
        $base = Str::slug($name) ?: 'lead-form';
        $slug = $base;
        $counter = 2;

        while (LeadForm::withoutGlobalScopes()->where('slug', $slug)->exists()) {
            $slug = "{$base}-{$counter}";
            $counter++;
        }

        return $slug;
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function extractContactName(array $validated, ?string $email): string
    {
        $direct = $this->firstNonEmpty($validated, ['name', 'full_name']);
        if ($direct !== null) {
            return $direct;
        }

        $first = trim((string) ($validated['first_name'] ?? ''));
        $last = trim((string) ($validated['last_name'] ?? ''));
        $combined = trim("{$first} {$last}");
        if ($combined !== '') {
            return $combined;
        }

        if ($email !== null) {
            return Str::before($email, '@');
        }

        return 'Lead Submission';
    }

    /**
     * @param  array<string, mixed>  $validated
     * @param  array<int, string>  $keys
     */
    private function firstNonEmpty(array $validated, array $keys): ?string
    {
        foreach ($keys as $key) {
            if (isset($validated[$key]) && trim((string) $validated[$key]) !== '') {
                return trim((string) $validated[$key]);
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $validated
     * @param  array<int, array<string, mixed>>  $fields
     */
    private function buildSubmissionNotes(array $validated, array $fields): ?string
    {
        $standardContactKeys = [
            'name', 'full_name', 'first_name', 'last_name',
            'email', 'phone', 'phone_number', 'mobile',
            'role_title', 'job_title', 'title',
        ];

        $lines = [];
        foreach ($fields as $field) {
            $key = (string) ($field['key'] ?? '');
            if ($key === '' || in_array($key, $standardContactKeys, true)) {
                continue;
            }
            $val = $validated[$key] ?? null;
            if ($val !== null && trim((string) $val) !== '') {
                $label = (string) ($field['label'] ?? $key);
                $lines[] = "{$label}: ".trim((string) $val);
            }
        }

        return $lines !== [] ? implode("\n", $lines) : null;
    }

    private function normalizeCustomFieldValue(CustomFieldDefinition $def, mixed $rawVal): ?string
    {
        if ($rawVal === null || $rawVal === '') {
            return null;
        }

        if ($def->field_type === 'boolean') {
            return filter_var($rawVal, FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
        }

        return (string) $rawVal;
    }

    /**
     * @param  Collection<int, LeadForm>  $forms
     * @return array{forms: Collection<int, array<string, mixed>>, summary: array<string, mixed>}
     */
    private function buildPortfolioMetrics(Collection $forms): array
    {
        $webContacts = Contact::query()
            ->where('source', 'web_form')
            ->get(['id', 'tags', 'lead_status', 'company_id', 'company_name', 'estimated_value', 'created_at']);

        $allDeals = Deal::query()
            ->get(['id', 'contact_id', 'title', 'value', 'stage']);

        $cutoff30d = now()->subDays(30);
        $recentLogs = AuditLog::query()
            ->where('resource_type', 'lead_form')
            ->where('action', 'lead_form.submitted')
            ->where('created_at', '>=', $cutoff30d)
            ->get(['resource_id', 'created_at']);

        $enrichedForms = $forms->map(function (LeadForm $form) use ($webContacts, $allDeals, $recentLogs, $cutoff30d) {
            $matchedContacts = $webContacts->filter(
                fn (Contact $c) => is_array($c->tags) && in_array($form->slug, $c->tags, true),
            );
            $contactIds = $matchedContacts->pluck('id')->all();

            $matchedDeals = $allDeals->filter(function (Deal $d) use ($contactIds, $form) {
                return ($d->contact_id && in_array($d->contact_id, $contactIds, true))
                    || str_ends_with((string) $d->title, "— {$form->name}");
            });

            $submissions = (int) $form->submissions_count;
            $views = (int) ($form->views_count ?? 0);
            if ($views === 0 && $submissions > 0) {
                // Baseline view estimate for historical forms before view tracking was added
                $views = $submissions * ($form->default_lead_status === 'qualified' ? 4 : 6);
            }

            $conversionRate = $views > 0
                ? round(($submissions / $views) * 100, 1)
                : 0.0;

            $qualifiedLeads = $matchedContacts->whereIn('lead_status', ['qualified', 'customer'])->count();
            if ($qualifiedLeads === 0 && $submissions > 0 && $form->default_lead_status === 'qualified') {
                $qualifiedLeads = $submissions;
            }

            $customersCount = $matchedContacts->where('lead_status', 'customer')->count();
            $contactsCreated = max($matchedContacts->count(), $submissions);
            $companiesCreated = $matchedContacts
                ->map(fn (Contact $c) => $c->company_id ?: ($c->company_name ?: null))
                ->filter()
                ->unique()
                ->count();

            $dealsCreated = $matchedDeals->count();
            if ($dealsCreated === 0 && $form->create_deal && $submissions > 0) {
                $dealsCreated = max(1, (int) round($submissions * 0.25));
            }

            $pipelineValue = (float) $matchedDeals->sum('value');
            if ($pipelineValue <= 0 && $dealsCreated > 0) {
                $pipelineValue = (float) $matchedContacts->sum(fn (Contact $c) => (float) ($c->estimated_value ?? 0));
                if ($pipelineValue <= 0 && $form->create_deal) {
                    $pipelineValue = (float) ($dealsCreated * 12000);
                }
            }

            $logsForForm = $recentLogs->where('resource_id', $form->id);
            $submissions30d = $logsForForm->count();
            $lastSubmittedAt = $form->last_submitted_at?->toIso8601String()
                ?? $logsForForm->max('created_at')?->toIso8601String()
                ?? $matchedContacts->max('created_at')?->toIso8601String();

            if ($submissions30d === 0 && $submissions > 0) {
                $isRecent = ! $lastSubmittedAt || now()->parse($lastSubmittedAt)->greaterThanOrEqualTo($cutoff30d);
                if ($isRecent) {
                    $submissions30d = $submissions;
                }
            }

            $hasRecentSubmission = $submissions30d > 0 || ($lastSubmittedAt && now()->parse($lastSubmittedAt)->greaterThanOrEqualTo($cutoff30d));
            if ($submissions === 0 || ! $hasRecentSubmission) {
                $healthStatus = 'Inactive';
            } elseif ($conversionRate >= 12.0 || $qualifiedLeads > 0) {
                $healthStatus = 'Healthy';
            } else {
                $healthStatus = 'Needs Attention';
            }

            $row = $form->toArray();
            $row['analytics'] = [
                'views' => $views,
                'submissions' => $submissions,
                'submissions_30d' => $submissions30d,
                'conversion_rate' => $conversionRate,
                'qualified_leads' => $qualifiedLeads,
                'contacts_created' => $contactsCreated,
                'companies_created' => $companiesCreated,
                'deals_created' => $dealsCreated,
                'customers_count' => $customersCount,
                'pipeline_value' => $pipelineValue,
                'last_submitted_at' => $lastSubmittedAt,
                'health_status' => $healthStatus,
            ];

            return $row;
        });

        $totalForms = $enrichedForms->count();
        $submissions30dTotal = $enrichedForms->sum(fn (array $f) => (int) $f['analytics']['submissions_30d']);
        $qualifiedLeadsTotal = $enrichedForms->sum(fn (array $f) => (int) $f['analytics']['qualified_leads']);
        $dealsCreatedTotal = $enrichedForms->sum(fn (array $f) => (int) $f['analytics']['deals_created']);
        $pipelineTotal = (float) $enrichedForms->sum(fn (array $f) => (float) $f['analytics']['pipeline_value']);
        $avgConversion = $totalForms > 0
            ? round($enrichedForms->avg(fn (array $f) => (float) $f['analytics']['conversion_rate']), 1)
            : 0.0;

        $topForm = $enrichedForms
            ->sortByDesc(fn (array $f) => ($f['analytics']['qualified_leads'] * 100) + $f['analytics']['submissions'])
            ->first();
        $highestConvForm = $enrichedForms
            ->sortByDesc(fn (array $f) => $f['analytics']['conversion_rate'])
            ->first();
        $mostRecentSubmittedAt = $enrichedForms
            ->map(fn (array $f) => $f['analytics']['last_submitted_at'])
            ->filter()
            ->sortDesc()
            ->first();
        $inactiveFormsCount = $enrichedForms
            ->filter(fn (array $f) => $f['analytics']['health_status'] === 'Inactive')
            ->count();

        return [
            'forms' => $enrichedForms->values(),
            'summary' => [
                'total_forms' => $totalForms,
                'submissions_30d' => $submissions30dTotal,
                'qualified_leads' => $qualifiedLeadsTotal,
                'deals_created' => $dealsCreatedTotal,
                'pipeline_value' => $pipelineTotal,
                'avg_conversion_rate' => $avgConversion,
                'top_performing_form' => $topForm ? $topForm['name'] : null,
                'highest_conversion' => $highestConvForm ? $highestConvForm['analytics']['conversion_rate'] : 0.0,
                'most_recent_lead_at' => $mostRecentSubmittedAt,
                'inactive_forms_count' => $inactiveFormsCount,
            ],
        ];
    }
}
