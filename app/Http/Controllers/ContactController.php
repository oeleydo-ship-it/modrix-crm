<?php

namespace App\Http\Controllers;

use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\EmailTemplate;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ContactController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $leadStatus = trim((string) $request->query('lead_status', ''));
        $companyId = $request->query('company_id');
        $ownerId = $request->query('owner_id');
        $listId = $request->query('list_id');

        $contacts = Contact::query()
            ->where('is_lead', false)
            ->with([
                'company:id,name',
                'owner:id,name,email,avatar_color',
                'contactLists:id,name,color,audience_type',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(role_title, \'\')) LIKE ?', [$like]);
                });
            })
            ->when($leadStatus !== '', fn ($q) => $q->where('lead_status', $leadStatus))
            ->when($companyId, fn ($q) => $q->where('company_id', (int) $companyId))
            ->when($ownerId, fn ($q) => $q->where('owner_id', (int) $ownerId))
            ->when($listId, fn ($q) => $q->whereHas('contactLists', fn ($lq) => $lq->where('contact_lists.id', (int) $listId)))
            ->latest('id')
            ->paginate(15)
            ->withQueryString();

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $members = TenantContext::organization()
            ->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);
        $contactLists = ContactList::query()
            ->withCount(['contacts', 'subscribedContacts'])
            ->orderBy('name')
            ->get();
        $emailTemplates = EmailTemplate::query()
            ->orderBy('name')
            ->get(['id', 'name', 'subject', 'body', 'category']);

        return Inertia::render('Contacts/Index', [
            'contacts' => $contacts,
            'companies' => $companies,
            'members' => $members,
            'contactLists' => $contactLists,
            'emailTemplates' => $emailTemplates,
            'filters' => [
                'search' => $search,
                'lead_status' => $leadStatus,
                'company_id' => $companyId ? (string) $companyId : '',
                'owner_id' => $ownerId ? (string) $ownerId : '',
                'list_id' => $listId ? (string) $listId : '',
            ],
        ]);
    }

    public function show(Contact $contact): Response
    {
        $contact->load([
            'company',
            'owner:id,name,email,avatar_color,title',
            'contactLists:id,name,color,audience_type',
            'deals' => fn ($q) => $q->with(['company:id,name', 'owner:id,name,avatar_color'])->latest('id'),
            'activities' => fn ($q) => $q->with(['actor:id,name,avatar_color', 'deal:id,title', 'project:id,name'])->latest('id'),
        ]);

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $members = TenantContext::organization()
            ->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        $clientPortal = ClientPortal::query()
            ->where(function ($q) use ($contact) {
                $q->where('contact_id', $contact->id);
                if ($contact->company_id) {
                    $q->orWhere('company_id', $contact->company_id);
                }
            })
            ->orderByDesc('active')
            ->latest('id')
            ->first();

        $contactLists = ContactList::query()
            ->withCount(['contacts', 'subscribedContacts'])
            ->orderBy('name')
            ->get(['id', 'name', 'color', 'audience_type']);
        $emailTemplates = EmailTemplate::query()->orderBy('name')->get(['id', 'name', 'subject', 'body', 'category']);

        return Inertia::render('Contacts/Show', [
            'contact' => $contact,
            'companies' => $companies,
            'members' => $members,
            'clientPortal' => $clientPortal,
            'contactLists' => $contactLists,
            'emailTemplates' => $emailTemplates,
        ]);
    }

    public function store(Request $request, AuditService $audit, WebhookService $webhooks): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'role_title' => ['nullable', 'string', 'max:255'],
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
            'lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'lead_status' => ['nullable', 'in:new,contacted,qualified,customer,churned'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'notes' => ['nullable', 'string'],
            'portal_enabled' => ['nullable', 'boolean'],
            'portal_password' => ['nullable', 'string', 'min:6', 'max:255'],
            'contact_list_ids' => ['nullable', 'array'],
            'contact_list_ids.*' => ['integer', Rule::exists('contact_lists', 'id')->where('org_id', $orgId)],
        ]);

        $rawPassword = isset($validated['portal_password']) ? trim((string) $validated['portal_password']) : '';
        $portalEnabled = (bool) ($validated['portal_enabled'] ?? ($rawPassword !== ''));
        $listIds = $validated['contact_list_ids'] ?? null;

        unset($validated['portal_password'], $validated['portal_enabled'], $validated['contact_list_ids']);

        $contact = Contact::create([
            ...$validated,
            'is_lead' => false,
            'owner_id' => $validated['owner_id'] ?? $request->user()->id,
            'lead_score' => $validated['lead_score'] ?? 50,
            'lead_status' => $validated['lead_status'] ?? 'new',
            'tags' => $validated['tags'] ?? [],
            'portal_enabled' => $portalEnabled,
            'portal_password' => $rawPassword !== '' ? Hash::make($rawPassword) : null,
        ]);

        if (is_array($listIds)) {
            $this->syncContactLists($contact, $listIds, $orgId);
        }

        if ($portalEnabled || $rawPassword !== '') {
            $this->ensurePortalForContact($contact);
        }

        $audit->record('contact.created', 'contact', $contact->id, [
            'name' => $contact->name,
            'email' => $contact->email,
            'portal_enabled' => $contact->portal_enabled,
        ]);

        $webhooks->dispatch('contact.created', $contact->toArray());

        return redirect()->back()->with('success', "Contact \"{$contact->name}\" created.");
    }

    public function update(Request $request, Contact $contact, AuditService $audit, WebhookService $webhooks): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'role_title' => ['nullable', 'string', 'max:255'],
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
            'lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'lead_status' => ['nullable', 'in:new,contacted,qualified,customer,churned'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'notes' => ['nullable', 'string'],
            'portal_enabled' => ['nullable', 'boolean'],
            'portal_password' => ['nullable', 'string', 'min:6', 'max:255'],
            'contact_list_ids' => ['nullable', 'array'],
            'contact_list_ids.*' => ['integer', Rule::exists('contact_lists', 'id')->where('org_id', $orgId)],
        ]);

        $rawPassword = isset($validated['portal_password']) ? trim((string) $validated['portal_password']) : '';
        $hasPortalEnabledField = array_key_exists('portal_enabled', $validated);
        $portalEnabled = $hasPortalEnabledField
            ? (bool) $validated['portal_enabled']
            : ($rawPassword !== '' ? true : $contact->portal_enabled);
        $listIds = array_key_exists('contact_list_ids', $validated)
            ? ($validated['contact_list_ids'] ?? [])
            : null;

        unset($validated['portal_password'], $validated['portal_enabled'], $validated['contact_list_ids']);

        $updatePayload = [
            ...$validated,
            'lead_score' => $validated['lead_score'] ?? $contact->lead_score,
            'lead_status' => $validated['lead_status'] ?? $contact->lead_status,
            'portal_enabled' => $portalEnabled,
        ];

        if ($rawPassword !== '') {
            $updatePayload['portal_password'] = Hash::make($rawPassword);
        }

        $contact->update($updatePayload);

        if ($listIds !== null) {
            $this->syncContactLists($contact, $listIds, $orgId);
        }

        if ($portalEnabled || $rawPassword !== '') {
            $this->ensurePortalForContact($contact);
        }

        $audit->record('contact.updated', 'contact', $contact->id, [
            'name' => $contact->name,
            'portal_enabled' => $contact->portal_enabled,
        ]);

        $webhooks->dispatch('contact.updated', $contact->toArray());

        return redirect()->back()->with('success', "Contact \"{$contact->name}\" updated.");
    }

    public function updatePortalAccess(Request $request, Contact $contact, AuditService $audit): RedirectResponse
    {
        if ($contact->is_lead || $contact->lead_status !== 'customer') {
            return redirect()->back()->withErrors([
                'portal_enabled' => 'Client Portal login can only be offered to converted customers, not leads.',
            ])->with('error', 'Client Portal login can only be offered to converted customers, not leads.');
        }

        $validated = $request->validate([
            'email' => ['nullable', 'email', 'max:255'],
            'portal_enabled' => ['required', 'boolean'],
            'portal_password' => ['nullable', 'string', 'min:6', 'max:255'],
            'require_password' => ['nullable', 'boolean'],
        ]);

        if (! empty($validated['email']) && $validated['email'] !== $contact->email) {
            $contact->email = trim($validated['email']);
        }

        if ($validated['portal_enabled'] && empty($contact->email)) {
            return redirect()->back()->withErrors([
                'email' => 'An email address is required on the contact to enable Client Portal login.',
            ]);
        }

        $rawPassword = isset($validated['portal_password']) ? trim((string) $validated['portal_password']) : '';

        if ($validated['portal_enabled'] && $rawPassword === '' && empty($contact->getRawOriginal('portal_password'))) {
            return redirect()->back()->withErrors([
                'portal_password' => 'Please enter a password (at least 6 characters) to enable Client Portal login.',
            ]);
        }

        $contact->portal_enabled = (bool) $validated['portal_enabled'];
        if ($rawPassword !== '') {
            $contact->portal_password = Hash::make($rawPassword);
        }
        $contact->save();

        $portal = $this->ensurePortalForContact(
            $contact,
            array_key_exists('require_password', $validated)
                ? (bool) $validated['require_password']
                : null
        );

        $audit->record('contact.portal_access_updated', 'contact', $contact->id, [
            'name' => $contact->name,
            'email' => $contact->email,
            'portal_enabled' => $contact->portal_enabled,
            'password_changed' => $rawPassword !== '',
            'portal_id' => $portal->id,
        ]);

        $statusLabel = $contact->portal_enabled
            ? ($rawPassword !== '' ? 'Client Portal password saved and login enabled' : 'Client Portal login enabled')
            : 'Client Portal login disabled';

        return redirect()->back()->with('success', "{$statusLabel} for {$contact->name}.");
    }

    private function ensurePortalForContact(Contact $contact, ?bool $requirePassword = null): ClientPortal
    {
        $orgId = $contact->org_id ?? TenantContext::id();

        if (! $contact->company_id) {
            $company = Company::create([
                'org_id' => $orgId,
                'name' => "{$contact->name} Account",
            ]);
            $contact->update(['company_id' => $company->id]);
        }

        $portal = ClientPortal::query()
            ->where('company_id', $contact->company_id)
            ->orderByDesc('active')
            ->latest('id')
            ->first();

        if (! $portal) {
            $companyName = $contact->company?->name
                ?? Company::query()->find($contact->company_id)?->name
                ?? $contact->name;

            $portal = ClientPortal::create([
                'org_id' => $orgId,
                'company_id' => $contact->company_id,
                'contact_id' => $contact->id,
                'name' => "{$companyName} Client Portal",
                'token' => ClientPortal::generateUniqueToken(),
                'welcome_message' => "Welcome {$contact->name}! Access your projects, quotes, invoices, contracts, and support tickets below.",
                'allow_ticket_creation' => true,
                'allow_quote_acceptance' => true,
                'require_password' => $requirePassword ?? false,
                'active' => true,
            ]);
        } else {
            $updates = [];
            if (! $portal->contact_id) {
                $updates['contact_id'] = $contact->id;
            }
            if ($requirePassword !== null) {
                $updates['require_password'] = $requirePassword;
            }
            if (! empty($updates)) {
                $portal->update($updates);
            }
        }

        return $portal;
    }

    public function bulkAction(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'action' => ['required', Rule::in(['assign_owner', 'assign_company', 'delete'])],
            'owner_id' => ['nullable', 'integer'],
            'company_id' => ['nullable', 'integer'],
        ]);

        $query = Contact::query()
            ->where('org_id', $orgId)
            ->where('is_lead', false)
            ->whereIn('id', $validated['ids']);

        $count = (clone $query)->count();
        if ($count === 0) {
            return redirect()->back()->with('error', 'No matching contacts selected.');
        }

        if ($validated['action'] === 'assign_owner') {
            $ownerId = $validated['owner_id'] ?: null;
            $query->update(['owner_id' => $ownerId]);
            $audit->record('contacts.bulk_assign_owner', 'contact', null, ['count' => $count, 'owner_id' => $ownerId]);

            return redirect()->back()->with('success', "Updated owner for {$count} contact(s).");
        }

        if ($validated['action'] === 'assign_company') {
            $companyId = $validated['company_id'] ?: null;
            $query->update(['company_id' => $companyId]);
            $audit->record('contacts.bulk_assign_company', 'contact', null, ['count' => $count, 'company_id' => $companyId]);

            return redirect()->back()->with('success', "Updated company for {$count} contact(s).");
        }

        $query->delete();
        $audit->record('contacts.bulk_delete', 'contact', null, ['count' => $count]);

        return redirect()->back()->with('success', "Deleted {$count} contact(s).");
    }

    public function destroy(Contact $contact, AuditService $audit): RedirectResponse
    {
        $name = $contact->name;
        $id = $contact->id;

        $contact->delete();

        $audit->record('contact.deleted', 'contact', $id, [
            'name' => $name,
        ]);

        return redirect('/contacts')->with('success', "Contact \"{$name}\" deleted.");
    }

    /**
     * @param  array<int|string>  $listIds
     */
    private function syncContactLists(Contact $contact, array $listIds, int $orgId): void
    {
        $syncData = [];
        foreach (array_unique(array_map('intval', $listIds)) as $lid) {
            $syncData[$lid] = [
                'org_id' => $orgId,
                'subscribed' => true,
                'added_at' => now(),
            ];
        }
        $contact->contactLists()->sync($syncData);
    }
}
