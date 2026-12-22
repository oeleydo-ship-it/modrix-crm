<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\Quote;
use App\Models\Task;
use App\Models\Ticket;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CrmApiController extends Controller
{
    public function companies(Request $request): JsonResponse
    {
        $companies = Company::query()
            ->withCount(['contacts', 'deals'])
            ->latest('id')
            ->paginate(min(100, max(1, (int) $request->query('per_page', 25))));

        return response()->json($companies);
    }

    public function storeCompany(
        Request $request,
        AuditService $audit,
        WebhookService $webhooks
    ): JsonResponse {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'domain' => ['nullable', 'string', 'max:255'],
            'website' => ['nullable', 'url', 'max:255'],
            'phone' => ['nullable', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:255'],
            'industry' => ['nullable', 'string', 'max:120'],
            'size' => ['nullable', 'string', 'max:60'],
            'arr' => ['nullable', 'numeric', 'min:0'],
            'location' => ['nullable', 'string', 'max:255'],
        ]);

        $company = Company::create($validated);

        $audit->record('company.created', 'company', $company->id, [
            'name' => $company->name,
            'via' => 'rest_api',
        ]);

        $webhooks->dispatch('company.created', $company->toArray());

        return response()->json(['data' => $company], 201);
    }

    public function contacts(Request $request): JsonResponse
    {
        $contacts = Contact::query()
            ->with(['company:id,name', 'owner:id,name,email'])
            ->latest('id')
            ->paginate(min(100, max(1, (int) $request->query('per_page', 25))));

        return response()->json($contacts);
    }

    public function storeContact(
        Request $request,
        AuditService $audit,
        WebhookService $webhooks
    ): JsonResponse {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'role_title' => ['nullable', 'string', 'max:255'],
            'salutation' => ['nullable', 'string', 'max:20'],
            'website' => ['nullable', 'string', 'max:255', 'regex:'.Contact::WEBSITE_PATTERN],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'lead_status' => ['nullable', 'in:new,contacted,qualified,customer,churned'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'notes' => ['nullable', 'string'],
        ]);

        $contact = Contact::create([
            ...$validated,
            'lead_score' => $validated['lead_score'] ?? 50,
            'lead_status' => $validated['lead_status'] ?? 'new',
            'tags' => $validated['tags'] ?? [],
        ]);

        $audit->record('contact.created', 'contact', $contact->id, [
            'name' => $contact->name,
            'via' => 'rest_api',
        ]);

        $webhooks->dispatch('contact.created', $contact->toArray());

        return response()->json([
            'data' => $contact->load('company:id,name'),
        ], 201);
    }

    public function deals(Request $request): JsonResponse
    {
        $deals = Deal::query()
            ->with(['company:id,name', 'contact:id,name,email', 'owner:id,name,email'])
            ->latest('id')
            ->paginate(min(100, max(1, (int) $request->query('per_page', 25))));

        return response()->json($deals);
    }

    public function storeDeal(
        Request $request,
        AuditService $audit,
        WebhookService $webhooks
    ): JsonResponse {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'value' => ['nullable', 'numeric', 'min:0'],
            'stage' => ['nullable', 'string', 'max:80'],
            'probability' => ['nullable', 'integer', 'min:0', 'max:100'],
            'expected_close_date' => ['nullable', 'date'],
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
            'notes' => ['nullable', 'string'],
        ]);

        $deal = Deal::create([
            ...$validated,
            'value' => $validated['value'] ?? 0,
            'stage' => $validated['stage'] ?? 'lead',
            'probability' => $validated['probability'] ?? 20,
        ]);

        $audit->record('deal.created', 'deal', $deal->id, [
            'title' => $deal->title,
            'via' => 'rest_api',
        ]);

        $webhooks->dispatch('deal.created', $deal->toArray());

        return response()->json([
            'data' => $deal->load(['company:id,name', 'contact:id,name,email']),
        ], 201);
    }

    public function updateDealStage(
        Request $request,
        Deal $deal,
        AuditService $audit,
        WebhookService $webhooks
    ): JsonResponse {
        $validated = $request->validate([
            'stage' => ['required', 'string', 'max:80'],
            'probability' => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);

        $previousStage = $deal->stage;
        $deal->update([
            'stage' => $validated['stage'],
            'probability' => $validated['probability'] ?? $deal->probability,
        ]);

        $audit->record('deal.stage_changed', 'deal', $deal->id, [
            'from' => $previousStage,
            'to' => $deal->stage,
            'via' => 'rest_api',
        ]);

        $webhooks->dispatch('deal.stage_changed', [
            'id' => $deal->id,
            'title' => $deal->title,
            'previous_stage' => $previousStage,
            'stage' => $deal->stage,
            'value' => $deal->value,
        ]);

        if ($deal->stage === 'won') {
            $webhooks->dispatch('deal.won', $deal->toArray());
        }

        return response()->json(['data' => $deal]);
    }

    public function quotes(Request $request): JsonResponse
    {
        $quotes = Quote::query()
            ->with(['company:id,name', 'contact:id,name,email', 'lineItems'])
            ->latest('id')
            ->paginate(min(100, max(1, (int) $request->query('per_page', 25))));

        return response()->json($quotes);
    }

    public function invoices(Request $request): JsonResponse
    {
        $invoices = Invoice::query()
            ->with(['company:id,name', 'contact:id,name,email', 'lineItems'])
            ->latest('id')
            ->paginate(min(100, max(1, (int) $request->query('per_page', 25))));

        return response()->json($invoices);
    }

    public function projects(Request $request): JsonResponse
    {
        $projects = Project::query()
            ->with(['company:id,name', 'deal:id,title', 'owner:id,name,email'])
            ->latest('id')
            ->paginate(min(100, max(1, (int) $request->query('per_page', 25))));

        return response()->json($projects);
    }

    public function tasks(Request $request): JsonResponse
    {
        $tasks = Task::query()
            ->with(['project:id,name', 'milestone:id,title', 'assignee:id,name,email'])
            ->latest('id')
            ->paginate(min(100, max(1, (int) $request->query('per_page', 25))));

        return response()->json($tasks);
    }

    public function tickets(Request $request): JsonResponse
    {
        $tickets = Ticket::query()
            ->with(['company:id,name', 'contact:id,name,email', 'assignee:id,name,email'])
            ->latest('id')
            ->paginate(min(100, max(1, (int) $request->query('per_page', 25))));

        return response()->json($tickets);
    }

    public function storeTicket(
        Request $request,
        AuditService $audit,
        WebhookService $webhooks
    ): JsonResponse {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'subject' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'priority' => ['nullable', 'in:low,medium,high,urgent'],
            'category' => ['nullable', 'string', 'max:80'],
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
        ]);

        $ticket = Ticket::create([
            ...$validated,
            'status' => 'open',
            'priority' => $validated['priority'] ?? 'medium',
            'channel' => 'api',
        ]);

        $audit->record('ticket.created', 'ticket', $ticket->id, [
            'number' => $ticket->number,
            'via' => 'rest_api',
        ]);

        $webhooks->dispatch('ticket.created', $ticket->toArray());

        return response()->json([
            'data' => $ticket->load(['company:id,name', 'contact:id,name,email']),
        ], 201);
    }
}
