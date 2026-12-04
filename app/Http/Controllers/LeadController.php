<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\Deal;
use App\Models\EmailTemplate;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LeadController extends Controller
{
    public const LEAD_SOURCES = [
        'manual',
        'web_form',
        'outbound',
        'referral',
        'linkedin',
        'partner',
        'import',
    ];

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $leadStatus = trim((string) $request->query('lead_status', ''));
        $source = trim((string) $request->query('source', ''));
        $ownerId = $request->query('owner_id');
        $listId = $request->query('list_id');

        $leadsQuery = Contact::query()
            ->with([
                'company:id,name,domain,industry,location',
                'owner:id,name,email,avatar_color',
                'contactLists:id,name,color,audience_type',
            ])
            ->withCount('deals')
            ->where('is_lead', true)
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(company_name, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(role_title, \'\')) LIKE ?', [$like]);
                });
            })
            ->when($leadStatus !== '', fn ($q) => $q->where('lead_status', $leadStatus))
            ->when($source !== '', fn ($q) => $q->where('source', $source))
            ->when($ownerId, fn ($q) => $q->where('owner_id', (int) $ownerId))
            ->when($listId, fn ($q) => $q->whereHas('contactLists', fn ($lq) => $lq->where('contact_lists.id', (int) $listId)))
            ->latest('id');

        $leads = $leadsQuery->paginate(15)->withQueryString();

        $allUnconverted = Contact::query()
            ->where('is_lead', true)
            ->get(['id', 'lead_status', 'lead_score', 'estimated_value']);

        $convertedCustomersCount = Contact::query()
            ->where('is_lead', false)
            ->count();

        $companies = Company::query()->orderBy('name')->get(['id', 'name', 'domain', 'industry']);
        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);
        $contactLists = ContactList::query()
            ->withCount(['contacts', 'subscribedContacts'])
            ->orderBy('name')
            ->get();
        $emailTemplates = EmailTemplate::query()
            ->orderBy('name')
            ->get(['id', 'name', 'subject', 'body', 'category']);

        return Inertia::render('Leads/Index', [
            'leads' => $leads,
            'kpis' => [
                'totalLeads' => $allUnconverted->count(),
                'newLeads' => $allUnconverted->where('lead_status', 'new')->count(),
                'qualifiedLeads' => $allUnconverted->where('lead_status', 'qualified')->count(),
                'pipelineEstimate' => round((float) $allUnconverted->sum('estimated_value'), 2),
                'convertedCustomers' => $convertedCustomersCount,
            ],
            'companies' => $companies,
            'members' => $members,
            'contactLists' => $contactLists,
            'emailTemplates' => $emailTemplates,
            'filters' => [
                'search' => $search,
                'lead_status' => $leadStatus,
                'source' => $source,
                'owner_id' => $ownerId ? (string) $ownerId : '',
                'list_id' => $listId ? (string) $listId : '',
            ],
        ]);
    }

    public function store(Request $request, AuditService $audit, WebhookService $webhooks): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'role_title' => ['nullable', 'string', 'max:255'],
            'company_name' => ['nullable', 'string', 'max:255'],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'owner_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'lead_status' => ['nullable', 'in:new,contacted,qualified,churned'],
            'lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'source' => ['nullable', 'string', 'max:60'],
            'estimated_value' => ['nullable', 'numeric', 'min:0'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'notes' => ['nullable', 'string'],
            'contact_list_ids' => ['nullable', 'array'],
            'contact_list_ids.*' => ['integer', Rule::exists('contact_lists', 'id')->where('org_id', $orgId)],
        ]);

        $lead = Contact::create([
            'org_id' => $orgId,
            'is_lead' => true,
            'name' => $validated['name'],
            'email' => $validated['email'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'role_title' => $validated['role_title'] ?? null,
            'company_name' => $validated['company_name'] ?? null,
            'company_id' => $validated['company_id'] ?? null,
            'owner_id' => $validated['owner_id'] ?? $request->user()->id,
            'lead_status' => $validated['lead_status'] ?? 'new',
            'lead_score' => $validated['lead_score'] ?? 50,
            'source' => $validated['source'] ?? 'manual',
            'estimated_value' => $validated['estimated_value'] ?? null,
            'tags' => $validated['tags'] ?? [],
            'notes' => $validated['notes'] ?? null,
        ]);

        if (! empty($validated['contact_list_ids'])) {
            $syncData = [];
            foreach (array_unique(array_map('intval', $validated['contact_list_ids'])) as $lid) {
                $syncData[$lid] = [
                    'org_id' => $orgId,
                    'subscribed' => true,
                    'added_at' => now(),
                ];
            }
            $lead->contactLists()->sync($syncData);
        }

        $audit->record('lead.created', 'contact', $lead->id, [
            'name' => $lead->name,
            'company_name' => $lead->company_name,
            'source' => $lead->source,
        ]);

        $webhooks->dispatch('contact.created', $lead->toArray());

        return redirect()->back()->with('success', "Lead \"{$lead->name}\" added to Leads pipeline.");
    }

    public function convert(
        Request $request,
        Contact $contact,
        AuditService $audit,
        WebhookService $webhooks,
    ): RedirectResponse {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'company_mode' => ['required', 'in:create,existing,none'],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'company_name' => ['nullable', 'string', 'max:255'],
            'company_domain' => ['nullable', 'string', 'max:255'],
            'company_industry' => ['nullable', 'string', 'max:255'],
            'company_phone' => ['nullable', 'string', 'max:100'],
            'company_address' => ['nullable', 'string', 'max:500'],
            'company_city' => ['nullable', 'string', 'max:150'],
            'company_country' => ['nullable', 'string', 'max:150'],
            'create_deal' => ['required', 'boolean'],
            'deal_title' => ['nullable', 'string', 'max:255'],
            'deal_value' => ['nullable', 'numeric', 'min:0'],
            'deal_stage' => ['nullable', 'in:lead,qualified,proposal,negotiation,won'],
            'expected_close_date' => ['nullable', 'date'],
            'enable_portal' => ['nullable', 'boolean'],
            'portal_password' => ['nullable', 'string', 'min:6', 'max:255'],
        ]);

        $result = DB::transaction(function () use ($request, $contact, $validated, $orgId) {
            $company = null;

            if ($validated['company_mode'] === 'existing' && ! empty($validated['company_id'])) {
                $company = Company::query()->find((int) $validated['company_id']);
            } elseif ($validated['company_mode'] === 'create') {
                $resolvedCompanyName = trim((string) ($validated['company_name'] ?? ''))
                    ?: ($contact->company_name ?: "{$contact->name} Organization");

                $domain = trim((string) ($validated['company_domain'] ?? ''));
                if ($domain === '' && $contact->email && str_contains($contact->email, '@')) {
                    $emailDomain = strtolower(substr(strrchr($contact->email, '@') ?: '', 1));
                    if (! in_array($emailDomain, ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com'], true)) {
                        $domain = $emailDomain;
                    }
                }

                $company = Company::query()
                    ->whereRaw('LOWER(name) = ?', [mb_strtolower($resolvedCompanyName)])
                    ->first();

                if (! $company) {
                    $company = Company::create([
                        'org_id' => $orgId,
                        'name' => $resolvedCompanyName,
                        'domain' => $domain ?: null,
                        'website' => $domain ? "https://{$domain}" : null,
                        'industry' => $validated['company_industry'] ?? null,
                        'phone' => $validated['company_phone'] ?? $contact->phone,
                        'email' => $contact->email,
                        'address' => $validated['company_address'] ?? null,
                        'city' => $validated['company_city'] ?? null,
                        'country' => $validated['company_country'] ?? null,
                        'location' => collect([
                            $validated['company_city'] ?? null,
                            $validated['company_country'] ?? null,
                        ])->filter()->implode(', ') ?: null,
                        'arr' => (float) ($validated['deal_value'] ?? $contact->estimated_value ?? 0),
                    ]);
                }
            } elseif ($contact->company_id) {
                $company = Company::query()->find($contact->company_id);
            }

            $rawPassword = isset($validated['portal_password']) ? trim((string) $validated['portal_password']) : '';
            $enablePortal = (bool) ($validated['enable_portal'] ?? ($rawPassword !== ''));

            $contactUpdates = [
                'is_lead' => false,
                'company_id' => $company?->id ?? $contact->company_id,
                'company_name' => $company?->name ?? $contact->company_name,
                'lead_status' => 'customer',
                'lead_score' => max(80, (int) $contact->lead_score),
                'converted_at' => now(),
                'last_contacted_at' => now(),
            ];

            if ($enablePortal) {
                $contactUpdates['portal_enabled'] = true;
            }
            if ($rawPassword !== '') {
                $contactUpdates['portal_password'] = Hash::make($rawPassword);
            }

            $contact->update($contactUpdates);

            // Provision Client Portal if company exists and portal enabled
            if ($company && ($enablePortal || $rawPassword !== '')) {
                ClientPortal::query()->firstOrCreate(
                    ['org_id' => $orgId, 'company_id' => $company->id],
                    [
                        'contact_id' => $contact->id,
                        'name' => "{$company->name} Client Portal",
                        'token' => ClientPortal::generateUniqueToken(),
                        'welcome_message' => "Welcome {$contact->name}!",
                        'allow_ticket_creation' => true,
                        'allow_quote_acceptance' => true,
                        'require_password' => $rawPassword !== '',
                        'active' => true,
                    ]
                );
            }

            $deal = null;
            if (! empty($validated['create_deal'])) {
                $dealTitle = trim((string) ($validated['deal_title'] ?? ''))
                    ?: (($company?->name ?? $contact->name).' — Commercial Deal');
                $dealStage = $validated['deal_stage'] ?? 'qualified';
                $stageProbabilities = [
                    'lead' => 15,
                    'qualified' => 35,
                    'proposal' => 60,
                    'negotiation' => 80,
                    'won' => 100,
                ];

                $deal = Deal::create([
                    'org_id' => $orgId,
                    'company_id' => $company?->id,
                    'contact_id' => $contact->id,
                    'owner_id' => $contact->owner_id ?? $request->user()->id,
                    'title' => $dealTitle,
                    'value' => (float) ($validated['deal_value'] ?? $contact->estimated_value ?? 0),
                    'stage' => $dealStage,
                    'probability' => $stageProbabilities[$dealStage] ?? 35,
                    'expected_close_date' => $validated['expected_close_date'] ?? now()->addDays(30)->toDateString(),
                    'notes' => "Converted from Lead {$contact->name}.",
                ]);
            }

            Activity::create([
                'org_id' => $orgId,
                'contact_id' => $contact->id,
                'deal_id' => $deal?->id,
                'actor_id' => $request->user()->id,
                'type' => 'note',
                'subject' => 'Converted Lead to Customer Contact',
                'body' => sprintf(
                    'Converted %s to a confirmed Customer Contact%s%s.',
                    $contact->name,
                    $company ? " wired to company \"{$company->name}\"" : '',
                    $deal ? " and created deal \"{$deal->title}\"" : ''
                ),
            ]);

            return [
                'company' => $company,
                'deal' => $deal,
            ];
        });

        $audit->record('lead.converted', 'contact', $contact->id, [
            'name' => $contact->name,
            'company_id' => $result['company']?->id,
            'deal_id' => $result['deal']?->id,
        ]);

        $webhooks->dispatch('contact.updated', $contact->fresh()->toArray());

        $companyMsg = $result['company'] ? " wired to \"{$result['company']->name}\"" : '';
        $dealMsg = $result['deal'] ? " with deal \"{$result['deal']->title}\"" : '';

        return redirect()->back()->with(
            'success',
            "Converted \"{$contact->name}\" to Customer Contact{$companyMsg}{$dealMsg}."
        );
    }

    public function updateStage(Request $request, Contact $contact, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contact->org_id !== $orgId, 404);
        abort_unless($contact->is_lead, 422, 'Only leads can update lead pipeline stage.');

        $validated = $request->validate([
            'lead_status' => ['required', Rule::in(['new', 'contacted', 'qualified', 'churned'])],
        ]);

        $previous = $contact->lead_status;
        $contact->update([
            'lead_status' => $validated['lead_status'],
            'last_contacted_at' => $validated['lead_status'] === 'contacted' ? now() : $contact->last_contacted_at,
        ]);

        if ($previous !== $validated['lead_status']) {
            Activity::create([
                'org_id' => $orgId,
                'actor_id' => $request->user()?->id,
                'contact_id' => $contact->id,
                'type' => 'note',
                'subject' => 'Lead stage updated',
                'body' => "Lead stage changed from {$previous} to {$validated['lead_status']}.",
            ]);
            $audit->record('lead.stage_updated', 'contact', $contact->id, [
                'from' => $previous,
                'to' => $validated['lead_status'],
            ]);
        }

        return redirect()->back()->with('success', "Moved \"{$contact->name}\" to {$validated['lead_status']}.");
    }

    public function quickActivity(Request $request, Contact $contact): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contact->org_id !== $orgId, 404);

        $validated = $request->validate([
            'type' => ['required', Rule::in(['call', 'note', 'meeting', 'email'])],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['nullable', 'string', 'max:2000'],
            'advance_to_contacted' => ['nullable', 'boolean'],
        ]);

        Activity::create([
            'org_id' => $orgId,
            'actor_id' => $request->user()?->id,
            'contact_id' => $contact->id,
            'type' => $validated['type'],
            'subject' => $validated['subject'],
            'body' => $validated['body'] ?? '',
        ]);

        $updates = ['last_contacted_at' => now()];
        if ($contact->is_lead && $contact->lead_status === 'new' && ($validated['advance_to_contacted'] ?? true)) {
            $updates['lead_status'] = 'contacted';
        }
        $contact->update($updates);

        return redirect()->back()->with('success', "Logged {$validated['type']} for {$contact->name}.");
    }

    public function bulkAction(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'action' => ['required', Rule::in(['stage', 'assign_owner', 'delete'])],
            'lead_status' => ['nullable', Rule::in(['new', 'contacted', 'qualified', 'churned'])],
            'owner_id' => ['nullable', 'integer'],
        ]);

        $query = Contact::query()
            ->where('org_id', $orgId)
            ->where('is_lead', true)
            ->whereIn('id', $validated['ids']);

        $count = (clone $query)->count();
        if ($count === 0) {
            return redirect()->back()->with('error', 'No matching leads selected.');
        }

        if ($validated['action'] === 'stage') {
            $status = $validated['lead_status'] ?? 'contacted';
            $query->update(['lead_status' => $status]);
            $audit->record('leads.bulk_stage', 'contact', null, ['count' => $count, 'lead_status' => $status]);

            return redirect()->back()->with('success', "Updated stage to \"{$status}\" for {$count} lead(s).");
        }

        if ($validated['action'] === 'assign_owner') {
            $ownerId = $validated['owner_id'] ?: null;
            $query->update(['owner_id' => $ownerId]);
            $audit->record('leads.bulk_assign', 'contact', null, ['count' => $count, 'owner_id' => $ownerId]);

            return redirect()->back()->with('success', "Updated owner for {$count} lead(s).");
        }

        $query->delete();
        $audit->record('leads.bulk_delete', 'contact', null, ['count' => $count]);

        return redirect()->back()->with('success', "Deleted {$count} lead(s).");
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $leads = Contact::query()
            ->with(['company:id,name', 'owner:id,name'])
            ->where('is_lead', true)
            ->orderByDesc('id')
            ->get();

        $filename = sprintf('modrix-leads-%s.csv', now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($leads): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }
            fputcsv($handle, [
                'name', 'email', 'phone', 'role_title', 'company',
                'lead_status', 'lead_score', 'estimated_value', 'source', 'owner', 'created_at',
            ]);
            foreach ($leads as $lead) {
                fputcsv($handle, [
                    $lead->name,
                    $lead->email,
                    $lead->phone,
                    $lead->role_title,
                    $lead->company?->name ?? $lead->company_name,
                    $lead->lead_status,
                    $lead->lead_score,
                    $lead->estimated_value,
                    $lead->source,
                    $lead->owner?->name,
                    $lead->created_at?->toIso8601String(),
                ]);
            }
            fclose($handle);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
