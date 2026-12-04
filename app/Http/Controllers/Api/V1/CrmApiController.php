<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Project;
use App\Models\Task;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CrmApiController extends Controller
{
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
}
