<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\ContractTemplate;
use App\Models\Deal;
use App\Services\AiService;
use App\Services\AuditService;
use App\Services\ContractPdfService;
use App\Services\NotificationService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ContractController extends Controller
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
        $status = trim((string) $request->query('status', ''));

        $contracts = Contract::query()
            ->with([
                'company:id,name',
                'contact:id,name,email',
                'deal:id,title,value',
                'owner:id,name,email,avatar_color,title',
            ])
            ->when($search !== '', function ($query) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $query->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(number) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($q) => $q->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('contact', fn ($q) => $q->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('deal', fn ($q) => $q->whereRaw('LOWER(title) LIKE ?', [$like]));
                });
            })
            ->when($status !== '', fn ($query) => $query->where('status', $status))
            ->latest('id')
            ->get();

        $allContracts = Contract::query()->get(['id', 'status', 'value', 'end_date']);
        $today = now()->toDateString();
        $in30Days = now()->addDays(30)->toDateString();

        $expiringSoon = $allContracts->filter(function (Contract $c) use ($today, $in30Days): bool {
            if (! $c->end_date || in_array($c->status, ['expired', 'cancelled'], true)) {
                return false;
            }
            $end = $c->end_date->toDateString();

            return $end >= $today && $end <= $in30Days;
        })->count();

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
        $deals = Deal::query()->orderBy('title')->get(['id', 'company_id', 'contact_id', 'title', 'value']);
        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        $templates = ContractTemplate::forOrganization($org->id);

        return Inertia::render('Contracts/Index', [
            'contracts' => $contracts,
            'kpis' => [
                'total' => $allContracts->count(),
                'awaitingSignature' => $allContracts->where('status', 'sent')->count(),
                'signedValue' => round((float) $allContracts->where('status', 'signed')->sum('value'), 2),
                'expiringSoon' => $expiringSoon,
            ],
            'companies' => $companies,
            'contacts' => $contacts,
            'deals' => $deals,
            'members' => $members,
            'templates' => $templates,
            'orgName' => $org->name,
            'filters' => [
                'search' => $search,
                'status' => $status,
            ],
        ]);
    }

    public function show(Contract $contract): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $contract->load([
            'company:id,name,domain,location,address,city,state,postal_code,country,phone,email,tax_id',
            'contact:id,name,email,phone,role_title',
            'deal:id,title,value,stage',
            'owner:id,name,email,avatar_color,title',
        ]);

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
        $deals = Deal::query()->orderBy('title')->get(['id', 'company_id', 'contact_id', 'title', 'value']);
        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);
        $templates = ContractTemplate::forOrganization($org->id);

        return Inertia::render('Contracts/Show', [
            'contract' => $contract,
            'publicSignUrl' => $contract->sign_token ? url("/sign/{$contract->sign_token}") : null,
            'companies' => $companies,
            'contacts' => $contacts,
            'deals' => $deals,
            'members' => $members,
            'templates' => $templates,
            'orgName' => $org->name,
        ]);
    }

    public function downloadPdf(Contract $contract, ContractPdfService $pdf): HttpResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $contract->load([
            'company:id,name,domain,location,address,city,state,postal_code,country,phone,email,tax_id',
            'contact:id,name,email,phone,role_title',
            'deal:id,title,value,stage',
            'owner:id,name,email,avatar_color,title',
        ]);

        $binary = $pdf->renderPdf($contract, $org->name);
        $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) $contract->number).'.pdf';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            'Content-Length' => (string) strlen($binary),
        ]);
    }

    public function print(Contract $contract): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $contract->load([
            'company:id,name,domain,location,address,city,state,postal_code,country,phone,email,tax_id',
            'contact:id,name,email,phone,role_title',
            'deal:id,title,value,stage',
            'owner:id,name,email,avatar_color,title',
        ]);

        return Inertia::render('Contracts/Print', [
            'contract' => $contract,
            'orgName' => $org->name,
        ]);
    }

    public function publicPdf(string $token, ContractPdfService $pdf): HttpResponse
    {
        $contract = Contract::withoutGlobalScopes()
            ->with([
                'organization:id,name,slug',
                'company:id,name,domain,location,address,city,state,postal_code,country,phone,email,tax_id',
                'contact:id,name,email,phone,role_title',
                'deal:id,title,value,stage',
                'owner:id,name,email,title',
            ])
            ->where('sign_token', $token)
            ->first();

        if (! $contract || ! $contract->organization) {
            abort(404);
        }

        $binary = $pdf->renderPdf($contract, $contract->organization->name);
        $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) $contract->number).'.pdf';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            'Content-Length' => (string) strlen($binary),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateContract($request, $orgId, true);

        $contract = Contract::create([
            'org_id' => $orgId,
            'title' => $validated['title'],
            'company_id' => $validated['company_id'] ?? null,
            'contact_id' => $validated['contact_id'] ?? null,
            'deal_id' => $validated['deal_id'] ?? null,
            'owner_id' => array_key_exists('owner_id', $validated)
                ? $validated['owner_id']
                : $request->user()->id,
            'status' => $validated['status'] ?? 'draft',
            'value' => $validated['value'] ?? 0,
            'start_date' => $validated['start_date'] ?? null,
            'end_date' => $validated['end_date'] ?? null,
            'auto_renew' => (bool) ($validated['auto_renew'] ?? false),
            'terms' => $validated['terms'],
        ]);

        $this->audit->record('contract.created', 'contract', $contract->id, [
            'number' => $contract->number,
            'title' => $contract->title,
            'value' => (float) $contract->value,
        ]);

        return redirect("/contracts/{$contract->id}")
            ->with('success', "Contract {$contract->number} created.");
    }

    public function update(Request $request, Contract $contract): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateContract($request, $orgId, false, $contract);

        $contract->update([
            'title' => $validated['title'] ?? $contract->title,
            'company_id' => array_key_exists('company_id', $validated) ? $validated['company_id'] : $contract->company_id,
            'contact_id' => array_key_exists('contact_id', $validated) ? $validated['contact_id'] : $contract->contact_id,
            'deal_id' => array_key_exists('deal_id', $validated) ? $validated['deal_id'] : $contract->deal_id,
            'owner_id' => array_key_exists('owner_id', $validated) ? $validated['owner_id'] : $contract->owner_id,
            'status' => $validated['status'] ?? $contract->status,
            'value' => $validated['value'] ?? $contract->value,
            'start_date' => array_key_exists('start_date', $validated) ? $validated['start_date'] : $contract->start_date,
            'end_date' => array_key_exists('end_date', $validated) ? $validated['end_date'] : $contract->end_date,
            'auto_renew' => array_key_exists('auto_renew', $validated) ? (bool) $validated['auto_renew'] : $contract->auto_renew,
            'terms' => $validated['terms'] ?? $contract->terms,
        ]);

        $this->audit->record('contract.updated', 'contract', $contract->id, [
            'number' => $contract->number,
            'title' => $contract->title,
            'status' => $contract->status,
        ]);

        return redirect()->back()->with('success', "Contract {$contract->number} updated.");
    }

    public function destroy(Contract $contract): RedirectResponse
    {
        $id = $contract->id;
        $number = $contract->number;

        $contract->delete();

        $this->audit->record('contract.deleted', 'contract', $id, [
            'number' => $number,
        ]);

        return redirect('/contracts')->with('success', "Contract {$number} deleted.");
    }

    public function send(Contract $contract): RedirectResponse
    {
        if ($contract->status === 'signed') {
            return redirect()->back()->with('error', "Contract {$contract->number} is already signed.");
        }

        if ($contract->status === 'cancelled') {
            return redirect()->back()->with('error', 'Cancelled contracts cannot be sent for signature.');
        }

        $token = $contract->sign_token ?: $this->generateUniqueSignToken();

        $contract->update([
            'status' => 'sent',
            'sent_at' => now(),
            'sign_token' => $token,
        ]);

        $this->audit->record('contract.sent', 'contract', $contract->id, [
            'number' => $contract->number,
            'sent_at' => $contract->sent_at?->toIso8601String(),
        ]);

        return redirect()->back()->with('success', "Contract {$contract->number} sent for e-signature.");
    }

    public function duplicate(Request $request, Contract $contract): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $copy = Contract::create([
            'org_id' => $orgId,
            'title' => $contract->title.' (Copy)',
            'company_id' => $contract->company_id,
            'contact_id' => $contract->contact_id,
            'deal_id' => $contract->deal_id,
            'owner_id' => $contract->owner_id ?? $request->user()->id,
            'status' => 'draft',
            'value' => $contract->value,
            'start_date' => $contract->start_date?->toDateString() ?? now()->toDateString(),
            'end_date' => $contract->end_date?->toDateString() ?? now()->addYear()->toDateString(),
            'auto_renew' => $contract->auto_renew,
            'terms' => $contract->terms,
        ]);

        $this->audit->record('contract.duplicated', 'contract', $copy->id, [
            'source_contract_id' => $contract->id,
            'number' => $copy->number,
        ]);

        return redirect("/contracts/{$copy->id}")
            ->with('success', "Duplicated {$contract->number} as {$copy->number}.");
    }

    public function renew(Request $request, Contract $contract): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $nextStart = $contract->end_date
            ? $contract->end_date->copy()->addDay()
            : now();
        $nextEnd = $nextStart->copy()->addYear()->subDay();

        $renewal = Contract::create([
            'org_id' => $orgId,
            'title' => preg_replace('/\s*\(Renewal.*\)$/i', '', $contract->title).' (Renewal '.$nextStart->format('Y').')',
            'company_id' => $contract->company_id,
            'contact_id' => $contract->contact_id,
            'deal_id' => $contract->deal_id,
            'owner_id' => $contract->owner_id ?? $request->user()->id,
            'status' => 'draft',
            'value' => $contract->value,
            'start_date' => $nextStart->toDateString(),
            'end_date' => $nextEnd->toDateString(),
            'auto_renew' => $contract->auto_renew,
            'terms' => $contract->terms,
        ]);

        $this->audit->record('contract.renewed', 'contract', $renewal->id, [
            'prior_contract_id' => $contract->id,
            'number' => $renewal->number,
        ]);

        return redirect("/contracts/{$renewal->id}")
            ->with('success', "Created renewal contract {$renewal->number} ({$nextStart->toDateString()} – {$nextEnd->toDateString()}).");
    }

    public function storeTemplate(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'category' => ['nullable', 'string', Rule::in(ContractTemplate::CATEGORIES)],
            'description' => ['nullable', 'string', 'max:500'],
            'content' => ['required', 'string'],
        ]);

        $tpl = ContractTemplate::create([
            'org_id' => $orgId,
            'name' => $validated['name'],
            'category' => $validated['category'] ?? 'custom',
            'description' => $validated['description'] ?? null,
            'content' => $validated['content'],
            'is_system' => false,
        ]);

        $this->audit->record('contract_template.created', 'contract_template', $tpl->id, [
            'name' => $tpl->name,
        ]);

        return redirect()->back()->with('success', "Contract template \"{$tpl->name}\" saved.");
    }

    public function updateTemplate(Request $request, ContractTemplate $contractTemplate): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'category' => ['nullable', 'string', Rule::in(ContractTemplate::CATEGORIES)],
            'description' => ['nullable', 'string', 'max:500'],
            'content' => ['required', 'string'],
        ]);

        $contractTemplate->update([
            'name' => $validated['name'],
            'category' => $validated['category'] ?? $contractTemplate->category,
            'description' => $validated['description'] ?? null,
            'content' => $validated['content'],
        ]);

        return redirect()->back()->with('success', "Contract template \"{$contractTemplate->name}\" updated.");
    }

    public function destroyTemplate(ContractTemplate $contractTemplate): RedirectResponse
    {
        $name = $contractTemplate->name;
        $contractTemplate->delete();

        return redirect()->back()->with('success', "Contract template \"{$name}\" deleted.");
    }

    public function aiConstruct(Request $request): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'prompt' => ['required', 'string', 'max:2000'],
            'contract_type' => ['nullable', 'string', 'in:auto,msa,sow,nda,sla,dpa,retainer'],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $org->id),
            ],
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $org->id),
            ],
            'deal_id' => [
                'nullable',
                'integer',
                Rule::exists('deals', 'id')->where('org_id', $org->id),
            ],
            'value' => ['nullable', 'numeric', 'min:0'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'auto_renew' => ['nullable', 'boolean'],
            'save_immediately' => ['nullable', 'boolean'],
        ]);

        $rawPrompt = trim($validated['prompt']);
        $lowerPrompt = mb_strtolower($rawPrompt);

        // 1. Resolve or auto-detect Deal, Company, Contact from prompt if not explicitly passed
        $deal = ! empty($validated['deal_id'])
            ? Deal::query()->find((int) $validated['deal_id'])
            : Deal::query()->get()->first(fn (Deal $d) => str_contains($lowerPrompt, mb_strtolower($d->title)));

        $company = ! empty($validated['company_id'])
            ? Company::query()->find((int) $validated['company_id'])
            : ($deal?->company_id
                ? Company::query()->find($deal->company_id)
                : Company::query()->get()->first(fn (Company $c) => str_contains($lowerPrompt, mb_strtolower($c->name))));

        $contact = ! empty($validated['contact_id'])
            ? Contact::query()->find((int) $validated['contact_id'])
            : ($deal?->contact_id
                ? Contact::query()->find($deal->contact_id)
                : ($company
                    ? Contact::query()->where('company_id', $company->id)->first()
                    : null));

        // 2. Resolve or extract Contract Value from prompt
        $resolvedValue = isset($validated['value']) && $validated['value'] !== null && (float) $validated['value'] > 0
            ? (float) $validated['value']
            : null;

        if ($resolvedValue === null) {
            if (preg_match('/\$\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+(?:\.[0-9]{1,2})?)\s*([kKmM])?/', $rawPrompt, $m)) {
                $num = (float) str_replace(',', '', $m[1]);
                $suffix = strtolower($m[2] ?? '');
                if ($suffix === 'k') {
                    $num *= 1000;
                } elseif ($suffix === 'm') {
                    $num *= 1000000;
                }
                $resolvedValue = $num;
            } elseif (preg_match('/\b([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{2,9})\s*(?:USD|usd|dollars)\b/', $rawPrompt, $m)) {
                $resolvedValue = (float) str_replace(',', '', $m[1]);
            } elseif ($deal && (float) $deal->value > 0) {
                $resolvedValue = (float) $deal->value;
            } else {
                $resolvedValue = 25000.0;
            }
        }

        // 3. Resolve Contract Type from prompt
        $requestedType = $validated['contract_type'] ?? 'auto';
        $resolvedType = $requestedType !== 'auto'
            ? $requestedType
            : $this->detectContractTypeFromPrompt($lowerPrompt);

        // 4. Resolve Dates & Auto-Renew from prompt
        $startDate = ! empty($validated['start_date'])
            ? $validated['start_date']
            : now()->toDateString();

        if (! empty($validated['end_date'])) {
            $endDate = $validated['end_date'];
        } elseif (preg_match('/(\d{1,2})\s*(?:-|\s)?\s*month/i', $rawPrompt, $m)) {
            $months = max(1, min(120, (int) $m[1]));
            $endDate = now()->parse($startDate)->addMonths($months)->toDateString();
        } elseif (preg_match('/(\d{1,2})\s*(?:-|\s)?\s*year/i', $rawPrompt, $m)) {
            $years = max(1, min(10, (int) $m[1]));
            $endDate = now()->parse($startDate)->addYears($years)->toDateString();
        } else {
            $endDate = now()->parse($startDate)->addYear()->toDateString();
        }

        $autoRenew = array_key_exists('auto_renew', $validated) && $validated['auto_renew'] !== null
            ? (bool) $validated['auto_renew']
            : (! str_contains($lowerPrompt, 'fixed term') && ! str_contains($lowerPrompt, 'no auto-renew') && $resolvedType !== 'nda');

        // 5. Construct Title
        $typeTitleMap = [
            'msa' => 'Master Services Agreement',
            'sow' => 'Statement of Work & Delivery Schedule',
            'nda' => 'Mutual Non-Disclosure Agreement',
            'sla' => 'SaaS Subscription & Service Level Agreement',
            'dpa' => 'Data Processing & Security Addendum',
            'retainer' => 'Monthly Advisory & Managed Services Retainer',
        ];
        $typeHeading = $typeTitleMap[$resolvedType] ?? 'Commercial Agreement';
        $subjectPrefix = $deal?->title
            ?: ($company?->name ?: $this->extractPromptHeadline($rawPrompt));
        $constructedTitle = $subjectPrefix
            ? "{$subjectPrefix} — {$typeHeading}"
            : $typeHeading;

        $companyName = $company?->name ?? 'Customer Organization';
        $contactName = $contact?->name ?? 'Authorized Signatory';
        $valueFormatted = '$'.number_format($resolvedValue, 2);
        $renewLabel = $autoRenew
            ? 'Auto-renews annually unless cancelled 30 days prior'
            : 'Fixed term; requires mutual written renewal';

        $aiMessage = "Construct a complete {$typeHeading} for '{$constructedTitle}'. "
            ."Vendor: {$org->name}. Client: {$companyName} (Signatory: {$contactName}). "
            ."Contract Value: {$valueFormatted}. Term: {$startDate} to {$endDate}. Renewal: {$renewLabel}. "
            ."User Prompt / Specific Request: {$rawPrompt}";

        try {
            $result = $this->ai->chat(
                org: $org,
                user: $request->user(),
                message: $aiMessage,
                contextType: $deal ? 'deal' : 'organization',
                contextId: $deal ? $deal->id : $org->id,
            );
        } catch (DomainException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['ai' => [$e->getMessage()]],
            ], 422);
        }

        $assistant = $result['assistantMessage'];
        $provider = data_get($assistant->metadata, 'provider');
        $termsHtml = $provider === 'modrix-local'
            ? $this->buildStructuredContractHtml(
                orgName: $org->name,
                contractNumber: 'CTR-DRAFT',
                title: $constructedTitle,
                contractType: $resolvedType,
                companyName: $companyName,
                contactName: $contactName,
                valueFormatted: $valueFormatted,
                startStr: $startDate,
                endStr: $endDate,
                renewLabel: $renewLabel,
                extraPrompt: $rawPrompt,
            )
            : $assistant->content;

        $savedContract = null;
        if (! empty($validated['save_immediately'])) {
            $savedContract = Contract::create([
                'org_id' => $org->id,
                'title' => $constructedTitle,
                'company_id' => $company?->id,
                'contact_id' => $contact?->id,
                'deal_id' => $deal?->id,
                'owner_id' => $request->user()->id,
                'status' => 'draft',
                'value' => $resolvedValue,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'auto_renew' => $autoRenew,
                'terms' => $termsHtml,
            ]);

            $this->audit->record('contract.ai_constructed', 'contract', $savedContract->id, [
                'number' => $savedContract->number,
                'contract_type' => $resolvedType,
                'provider' => $provider,
            ]);
        }

        return response()->json([
            'title' => $constructedTitle,
            'contract_type' => $resolvedType,
            'company_id' => $company?->id,
            'contact_id' => $contact?->id,
            'deal_id' => $deal?->id,
            'value' => $resolvedValue,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'auto_renew' => $autoRenew,
            'terms' => $termsHtml,
            'aiQuota' => $result['aiQuota'],
            'saved_contract_id' => $savedContract?->id,
            'redirect_url' => $savedContract ? "/contracts/{$savedContract->id}" : null,
        ]);
    }

    public function aiDraft(Request $request, Contract $contract): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'instructions' => ['nullable', 'string', 'max:2000'],
            'contract_type' => ['nullable', 'string', 'in:auto,msa,sow,nda,sla,dpa,retainer'],
        ]);

        $contract->loadMissing(['company', 'contact', 'deal', 'owner']);

        $companyName = $contract->company?->name ?? 'Client Organization';
        $contactName = $contract->contact?->name ?? 'Authorized Signatory';
        $valueFormatted = '$'.number_format((float) $contract->value, 2);
        $startStr = $contract->start_date?->toDateString() ?? now()->toDateString();
        $endStr = $contract->end_date?->toDateString() ?? now()->addYear()->toDateString();
        $renewLabel = $contract->auto_renew ? 'Auto-renews annually unless cancelled 30 days prior' : 'Fixed term; requires mutual written renewal';
        $extra = trim((string) ($validated['instructions'] ?? ''));
        $requestedType = $validated['contract_type'] ?? 'auto';
        $resolvedType = $requestedType !== 'auto'
            ? $requestedType
            : $this->detectContractTypeFromPrompt(mb_strtolower($extra.' '.$contract->title));

        $prompt = "Draft comprehensive commercial {$resolvedType} / contract terms for '{$contract->title}' ({$contract->number}). "
            ."Vendor: {$org->name}. Client: {$companyName} (Primary contact: {$contactName}). "
            ."Total Contract Value: {$valueFormatted}. Term: {$startStr} to {$endStr}. Renewal: {$renewLabel}. "
            .($contract->deal ? "Linked Deal: {$contract->deal->title}. " : '')
            .($extra !== '' ? "Special clauses requested: {$extra}. " : '')
            .'Include clear structured sections: Scope of Services, Fees & Payment Terms, Term & Renewal, Confidentiality & Data Security, Intellectual Property, Limitation of Liability, and Governing Law.';

        try {
            $result = $this->ai->chat(
                org: $org,
                user: $request->user(),
                message: $prompt,
                contextType: $contract->deal_id ? 'deal' : 'organization',
                contextId: $contract->deal_id ?: $org->id,
            );
        } catch (DomainException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['ai' => [$e->getMessage()]],
            ], 422);
        }

        $assistant = $result['assistantMessage'];
        $provider = data_get($assistant->metadata, 'provider');
        $terms = $provider === 'modrix-local'
            ? $this->buildStructuredContractHtml(
                orgName: $org->name,
                contractNumber: $contract->number,
                title: $contract->title,
                contractType: $resolvedType,
                companyName: $companyName,
                contactName: $contactName,
                valueFormatted: $valueFormatted,
                startStr: $startStr,
                endStr: $endStr,
                renewLabel: $renewLabel,
                extraPrompt: $extra,
            )
            : $assistant->content;

        $this->audit->record('contract.ai_drafted', 'contract', $contract->id, [
            'number' => $contract->number,
            'contract_type' => $resolvedType,
            'provider' => $provider,
        ]);

        return response()->json([
            'terms' => $terms,
            'contract_type' => $resolvedType,
            'aiQuota' => $result['aiQuota'],
        ]);
    }

    public function publicShow(string $token): Response
    {
        $contract = Contract::withoutGlobalScopes()
            ->with([
                'organization:id,name,slug',
                'company:id,name',
                'contact:id,name,email,role_title',
                'deal:id,title',
                'owner:id,name,email,title',
            ])
            ->where('sign_token', $token)
            ->first();

        if (! $contract || ! $contract->organization) {
            abort(404);
        }

        TenantContext::set($contract->organization);

        try {
            return Inertia::render('Contracts/PublicSign', [
                'contract' => $contract,
                'orgName' => $contract->organization->name,
            ]);
        } finally {
            TenantContext::clear();
        }
    }

    public function publicSign(
        Request $request,
        string $token,
        NotificationService $notifications,
        WebhookService $webhooks,
    ): RedirectResponse {
        $contract = Contract::withoutGlobalScopes()
            ->with(['organization', 'company:id,name', 'contact:id,name,email'])
            ->where('sign_token', $token)
            ->first();

        if (! $contract || ! $contract->organization) {
            abort(404);
        }

        TenantContext::set($contract->organization);

        try {
            if ($contract->status === 'signed') {
                return redirect()->back()->with('error', 'This contract has already been signed.');
            }

            if (in_array($contract->status, ['expired', 'cancelled'], true)) {
                return redirect()->back()->with('error', 'This contract is no longer open for signature.');
            }

            $validated = $request->validate([
                'signed_by_name' => ['required', 'string', 'max:255'],
                'agreed' => ['accepted'],
            ]);

            $signedByName = trim($validated['signed_by_name']);

            $contract->update([
                'status' => 'signed',
                'signed_at' => now(),
                'signed_by_name' => $signedByName,
                'signed_ip' => $request->ip(),
            ]);

            if ($contract->owner_id) {
                $notifications->notify(
                    user: $contract->owner_id,
                    type: 'contract_signed',
                    title: "Contract {$contract->number} signed",
                    body: "{$signedByName} executed \"{$contract->title}\".",
                    url: "/contracts/{$contract->id}",
                    orgId: $contract->org_id,
                );
            }

            $this->audit->record('contract.signed', 'contract', $contract->id, [
                'org_id' => $contract->org_id,
                'number' => $contract->number,
                'signed_by_name' => $signedByName,
                'signed_ip' => $contract->signed_ip,
            ]);

            $webhooks->dispatch('contract.signed', [
                'contract_id' => $contract->id,
                'number' => $contract->number,
                'title' => $contract->title,
                'value' => (float) $contract->value,
                'company' => $contract->company?->name,
                'signed_by_name' => $signedByName,
                'signed_at' => $contract->signed_at?->toIso8601String(),
                'signed_ip' => $contract->signed_ip,
            ]);

            return redirect()->back()->with('success', "Contract {$contract->number} has been signed and recorded.");
        } finally {
            TenantContext::clear();
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function validateContract(Request $request, int $orgId, bool $isCreate, ?Contract $existing = null): array
    {
        $presence = $isCreate ? 'required' : 'sometimes';
        $startReference = $request->input('start_date') ?? $existing?->start_date?->toDateString();

        return $request->validate([
            'title' => [$presence, 'required', 'string', 'max:255'],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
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
            'owner_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'status' => ['sometimes', 'required', Rule::in(Contract::STATUSES)],
            'value' => [$presence, 'numeric', 'min:0'],
            'start_date' => ['nullable', 'date'],
            'end_date' => array_filter([
                'nullable',
                'date',
                $startReference ? 'after_or_equal:'.$startReference : null,
            ]),
            'auto_renew' => ['sometimes', 'boolean'],
            'terms' => [$presence, 'required', 'string'],
        ]);
    }

    private function generateUniqueSignToken(): string
    {
        do {
            $token = Str::random(48);
        } while (Contract::withoutGlobalScopes()->where('sign_token', $token)->exists());

        return $token;
    }

    private function detectContractTypeFromPrompt(string $lowerPrompt): string
    {
        if (str_contains($lowerPrompt, 'nda') || str_contains($lowerPrompt, 'non-disclosure') || str_contains($lowerPrompt, 'confidentiality agreement')) {
            return 'nda';
        }
        if (str_contains($lowerPrompt, 'sow') || str_contains($lowerPrompt, 'statement of work') || str_contains($lowerPrompt, 'milestone')) {
            return 'sow';
        }
        if (str_contains($lowerPrompt, 'dpa') || str_contains($lowerPrompt, 'data processing') || str_contains($lowerPrompt, 'gdpr')) {
            return 'dpa';
        }
        if (str_contains($lowerPrompt, 'retainer') || str_contains($lowerPrompt, 'advisory')) {
            return 'retainer';
        }
        if (str_contains($lowerPrompt, 'sla') || str_contains($lowerPrompt, 'service level')) {
            return 'sla';
        }

        return 'msa';
    }

    private function extractPromptHeadline(string $rawPrompt): string
    {
        $clean = preg_replace('/^(please\s+)?(draft|create|construct|write|build|generate)\s+(a|an|the)?\s*/i', '', trim($rawPrompt)) ?? '';
        $firstClause = preg_split('/[.;\n]/', $clean)[0] ?? '';
        $words = array_slice(preg_split('/\s+/', trim($firstClause)) ?: [], 0, 6);
        $headline = ucwords(implode(' ', $words));

        return $headline !== '' ? $headline : 'Enterprise Commercial';
    }

    private function buildStructuredContractHtml(
        string $orgName,
        string $contractNumber,
        string $title,
        string $contractType,
        string $companyName,
        string $contactName,
        string $valueFormatted,
        string $startStr,
        string $endStr,
        string $renewLabel,
        string $extraPrompt,
    ): string {
        $safeExtra = e($extraPrompt);
        $safeTitle = e($title);
        $safeOrg = e($orgName);
        $safeCompany = e($companyName);
        $safeContact = e($contactName);

        $headingMap = [
            'msa' => 'MASTER SERVICES AGREEMENT',
            'sow' => 'STATEMENT OF WORK & DELIVERY SCHEDULE',
            'nda' => 'MUTUAL NON-DISCLOSURE AGREEMENT',
            'sla' => 'SAAS SUBSCRIPTION & SERVICE LEVEL AGREEMENT',
            'dpa' => 'DATA PROCESSING & PRIVACY ADDENDUM',
            'retainer' => 'MONTHLY ADVISORY & MANAGED SERVICES RETAINER',
        ];
        $docHeading = $headingMap[$contractType] ?? 'MASTER SERVICES AGREEMENT';

        $customSection = $extraPrompt !== ''
            ? "<h3>8. Custom Commercial &amp; Requested Terms</h3><p>Pursuant to the specific engagement instructions, the parties additionally agree to the following bespoke provisions:</p><blockquote><strong>Requested Provisions:</strong> {$safeExtra}</blockquote>"
            : '';

        if ($contractType === 'nda') {
            return <<<HTML
<h2>{$docHeading} — {$contractNumber}</h2>
<p><strong>Title:</strong> {$safeTitle}<br /><strong>Disclosing / Receiving Party A:</strong> {$safeOrg}<br /><strong>Disclosing / Receiving Party B:</strong> {$safeCompany} (Attn: {$safeContact})<br /><strong>Effective Term:</strong> {$startStr} through {$endStr}</p>
<hr />
<h3>1. Purpose of Disclosure</h3>
<p>The parties wish to evaluate and execute commercial initiatives under <strong>{$safeTitle}</strong> and may exchange proprietary technical, financial, and operational information.</p>
<h3>2. Confidential Information &amp; Security Controls</h3>
<p>Each party shall hold Confidential Information in strict confidence using at least reasonable care and SOC 2 aligned security controls, restricting access solely to authorized personnel bound by written confidentiality obligations.</p>
<h3>3. Survival &amp; Return of Materials</h3>
<p>Confidentiality obligations survive for three (3) years following {$endStr}. Upon request, all Confidential Information shall be promptly returned or destroyed.</p>
{$customSection}
HTML;
        }

        if ($contractType === 'sow') {
            return <<<HTML
<h2>{$docHeading} — {$contractNumber}</h2>
<p><strong>Project Title:</strong> {$safeTitle}<br /><strong>Service Provider:</strong> {$safeOrg}<br /><strong>Client:</strong> {$safeCompany} (Signatory: {$safeContact})<br /><strong>Project Investment:</strong> {$valueFormatted} USD ({$startStr} to {$endStr})</p>
<hr />
<h3>1. Scope of Work &amp; Deliverables</h3>
<p>{$safeOrg} will execute the implementation, configuration, testing, and production deployment defined under <strong>{$safeTitle}</strong> for {$safeCompany}:</p>
<ul>
<li><strong>Phase 1 — Discovery &amp; Solution Architecture:</strong> Requirements alignment, technical specification, and security review.</li>
<li><strong>Phase 2 — Implementation &amp; Systems Integration:</strong> Core platform build, data migration, and workflow automation.</li>
<li><strong>Phase 3 — UAT, Training &amp; Go-Live:</strong> End-to-end validation, team enablement, and production launch.</li>
</ul>
<h3>2. Commercial Investment &amp; Payment Schedule</h3>
<p>Total Contract Value: <strong>{$valueFormatted} USD</strong>. Invoices are payable Net-30 from issue date according to project milestones.</p>
<h3>3. Acceptance, Confidentiality &amp; Security</h3>
<p>Deliverables are deemed accepted within five (5) business days of delivery unless material non-conformities are reported in writing. Provider maintains SOC 2 aligned encryption at rest and in transit.</p>
{$customSection}
HTML;
        }

        return <<<HTML
<h2>{$docHeading} — {$contractNumber}</h2>
<p><strong>Agreement Title:</strong> {$safeTitle}<br /><strong>Provider:</strong> {$safeOrg} ("Provider")<br /><strong>Customer:</strong> {$safeCompany} ("Customer"), Attn: {$safeContact}<br /><strong>Total Contract Value:</strong> {$valueFormatted} USD &nbsp;|&nbsp; <strong>Term:</strong> {$startStr} to {$endStr}</p>
<hr />
<h3>1. Scope of Services</h3>
<p>Provider agrees to deliver the software platform subscriptions, onboarding services, and technical support defined under <strong>"{$safeTitle}"</strong> in accordance with mutually agreed service levels and commercial schedules.</p>
<h3>2. Fees &amp; Payment Terms</h3>
<p>Total Contract Value: <strong>{$valueFormatted} USD</strong>. Unless otherwise stated in an executed Order Form, fees are invoiced annually in advance and payable Net-30 from the invoice date. Late balances may accrue interest at 1.5% per month or the maximum rate permitted by law.</p>
<h3>3. Term &amp; Renewal</h3>
<p>This Agreement commences on <strong>{$startStr}</strong> and continues through <strong>{$endStr}</strong> ("Initial Term"). Renewal Policy: {$renewLabel}.</p>
<h3>4. Confidentiality &amp; Data Security</h3>
<p>Each party shall hold the other party's Confidential Information in strict confidence using at least the same degree of care it uses for its own sensitive information, and no less than reasonable care. Provider maintains industry-standard encryption at rest and in transit along with SOC 2 aligned access controls.</p>
<h3>5. Intellectual Property</h3>
<p>Customer retains all right, title, and interest in Customer Data. Provider retains all right, title, and interest in its platform, pre-existing technology, workflows, and improvements thereto.</p>
<h3>6. Warranties &amp; Limitation of Liability</h3>
<p>Provider warrants that services will be delivered in a professional and workmanlike manner. Except for indemnification or confidentiality breaches, neither party's aggregate liability under this Agreement shall exceed the fees paid or payable by Customer in the twelve (12) months preceding the claim.</p>
<h3>7. Governing Law &amp; Electronic Execution</h3>
<p>This Agreement is governed by applicable commercial law without regard to conflict-of-law principles and may be executed electronically with full legal force and effect.</p>
{$customSection}
HTML;
    }
}
