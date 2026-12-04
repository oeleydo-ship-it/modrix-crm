<?php

namespace App\Http\Controllers;

use App\Models\Contact;
use App\Models\CustomFieldDefinition;
use App\Models\CustomFieldValue;
use App\Models\Deal;
use App\Models\LeadForm;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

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

        return Inertia::render('LeadForms/Index', [
            'forms' => $forms,
            'members' => $members,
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

        return redirect()->back()->with('success', "Lead form \"{$form->name}\" created.");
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

        return redirect()->back()->with('success', "Lead form \"{$leadForm->name}\" updated.");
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
    ): RedirectResponse {
        $form = LeadForm::withoutGlobalScopes()
            ->with('organization')
            ->where('slug', $slug)
            ->first();

        if (! $form || ! $form->active || ! $form->organization) {
            abort(404);
        }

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

            if ($form->assign_to_id) {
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

            $audit->record('lead_form.submitted', 'lead_form', $form->id, [
                'contact_id' => $contact->id,
                'deal_id' => $deal?->id,
                'email' => $contact->email,
                'org_id' => $form->org_id,
            ]);

            return redirect()->back()->with('success', 'Thank you! Your submission has been received.');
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
}
