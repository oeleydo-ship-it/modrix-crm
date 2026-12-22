<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\Project;
use App\Models\RecentView;
use App\Models\Task;
use App\Models\Ticket;
use App\Models\TicketReply;
use App\Models\TicketTimeEntry;
use App\Models\TicketWatcher;
use App\Services\AiService;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class TicketController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
        private readonly WebhookService $webhooks,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));
        $priority = trim((string) $request->query('priority', ''));
        $category = trim((string) $request->query('category', ''));
        $mine = $request->boolean('mine') || $request->query('mine') === '1';

        $tickets = Ticket::query()
            ->with([
                'company:id,name',
                'contact:id,name,email',
                'project:id,name',
                'assignee:id,name,email,avatar_color,title',
            ])
            ->withCount('replies')
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(number) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(subject) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(description, \'\')) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('contact', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('project', fn ($pq) => $pq->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->when($priority !== '', fn ($q) => $q->where('priority', $priority))
            ->when($category !== '', fn ($q) => $q->where('category', $category))
            ->when($mine && $request->user(), fn ($q) => $q->where('assignee_id', $request->user()->id))
            ->latest('id')
            ->get();

        $kpis = [
            'open' => Ticket::query()
                ->whereIn('status', ['open', 'in_progress', 'waiting_customer'])
                ->count(),
            'urgent' => Ticket::query()
                ->whereNotIn('status', ['resolved', 'closed'])
                ->where('priority', 'urgent')
                ->count(),
            'slaAtRisk' => Ticket::query()
                ->whereNotIn('status', ['resolved', 'closed'])
                ->whereNotNull('sla_due_at')
                ->where('sla_due_at', '<=', now()->addHours(Ticket::SLA_RISK_HOURS))
                ->count(),
            'resolvedThisWeek' => Ticket::query()
                ->whereIn('status', ['resolved', 'closed'])
                ->whereNotNull('resolved_at')
                ->where('resolved_at', '>=', now()->startOfWeek())
                ->count(),
        ];

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
        $projects = Project::query()->orderBy('name')->get(['id', 'company_id', 'name', 'status']);
        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        return Inertia::render('Tickets/Index', [
            'tickets' => $tickets,
            'kpis' => $kpis,
            'companies' => $companies,
            'contacts' => $contacts,
            'projects' => $projects,
            'members' => $members,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'priority' => $priority,
                'category' => $category,
                'mine' => $mine,
            ],
        ]);
    }

    public function show(Ticket $ticket): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');
        RecentView::record($ticket);

        $ticket->load([
            'company',
            'contact',
            'project',
            'assignee:id,name,email,avatar_color,title',
            'resolvedBy:id,name,avatar_color',
            'replies.author:id,name,email,avatar_color,title',
            'replies.contact:id,name,email',
            'timeEntries.user:id,name,avatar_color',
            'watchers.user:id,name,email,avatar_color',
        ]);

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
        $projects = Project::query()->orderBy('name')->get(['id', 'company_id', 'name', 'status']);
        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        if (empty($ticket->csat_token)) {
            $ticket->updateQuietly(['csat_token' => Str::random(40)]);
        }

        return Inertia::render('Tickets/Show', [
            'ticket' => $ticket,
            'companies' => $companies,
            'contacts' => $contacts,
            'projects' => $projects,
            'members' => $members,
            'csatSurveyUrl' => url("/csat/{$ticket->csat_token}"),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateTicket($request, $orgId, true);

        $org = TenantContext::organization();
        $supportSetup = $org ? ($org->resolvedModuleSetup()['support'] ?? []) : [];

        $status = $validated['status'] ?? 'open';
        $priority = $validated['priority'] ?? ($supportSetup['default_priority'] ?? 'medium');
        $category = $validated['category'] ?? ($supportSetup['default_category'] ?? 'support');
        $slaDueAt = $validated['sla_due_at'] ?? null;

        if ($slaDueAt === null && ! empty($supportSetup['auto_assign_sla'])) {
            $slaHours = (int) ($supportSetup['sla_hours'][$priority] ?? 24);
            $slaDueAt = now()->addHours(max(1, $slaHours));
        }

        $resolution = $this->resolveAndValidateResolution(
            $status,
            $validated['resolution'] ?? null,
            null
        );

        $ticket = Ticket::create([
            'org_id' => $orgId,
            'company_id' => $validated['company_id'] ?? null,
            'contact_id' => $validated['contact_id'] ?? null,
            'project_id' => $validated['project_id'] ?? null,
            'assignee_id' => $validated['assignee_id'] ?? null,
            'subject' => $validated['subject'],
            'description' => $validated['description'] ?? null,
            'resolution' => $resolution,
            'status' => $status,
            'priority' => $priority,
            'category' => $category,
            'sla_due_at' => $slaDueAt,
            'resolved_at' => in_array($status, ['resolved', 'closed'], true) ? now() : null,
            'resolved_by' => in_array($status, ['resolved', 'closed'], true) ? $request->user()?->id : null,
        ]);

        $this->audit->record('ticket.created', 'ticket', $ticket->id, [
            'number' => $ticket->number,
            'subject' => $ticket->subject,
            'priority' => $ticket->priority,
            'category' => $ticket->category,
        ]);

        $this->webhooks->dispatch('ticket.created', $ticket->toArray());

        if ($ticket->assignee_id && $ticket->assignee_id !== $request->user()?->id) {
            $this->notifications->notify(
                $ticket->assignee_id,
                'ticket.assigned',
                "Ticket assigned: {$ticket->number} — {$ticket->subject}",
                'Priority: '.ucfirst($ticket->priority),
                "/tickets/{$ticket->id}",
                $orgId,
            );
        }

        return redirect("/tickets/{$ticket->id}")
            ->with('success', "Ticket {$ticket->number} created.");
    }

    public function update(Request $request, Ticket $ticket): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validateTicket($request, $orgId, false);
        $previousAssigneeId = $ticket->assignee_id;

        $nextStatus = $validated['status'] ?? $ticket->status;
        $resolution = $this->resolveAndValidateResolution(
            $nextStatus,
            array_key_exists('resolution', $validated) ? $validated['resolution'] : null,
            $ticket->resolution
        );

        $resolvedAt = $ticket->resolved_at;
        $resolvedBy = $ticket->resolved_by;
        if (array_key_exists('status', $validated)) {
            $isResolvedState = in_array($nextStatus, ['resolved', 'closed'], true);
            $resolvedAt = $isResolvedState ? ($ticket->resolved_at ?? now()) : null;
            $resolvedBy = $isResolvedState ? ($ticket->resolved_by ?? $request->user()?->id) : null;
        }

        $ticket->update([
            'company_id' => array_key_exists('company_id', $validated) ? $validated['company_id'] : $ticket->company_id,
            'contact_id' => array_key_exists('contact_id', $validated) ? $validated['contact_id'] : $ticket->contact_id,
            'project_id' => array_key_exists('project_id', $validated) ? $validated['project_id'] : $ticket->project_id,
            'assignee_id' => array_key_exists('assignee_id', $validated) ? $validated['assignee_id'] : $ticket->assignee_id,
            'subject' => $validated['subject'] ?? $ticket->subject,
            'description' => array_key_exists('description', $validated) ? $validated['description'] : $ticket->description,
            'resolution' => $resolution,
            'status' => $nextStatus,
            'priority' => $validated['priority'] ?? $ticket->priority,
            'category' => $validated['category'] ?? $ticket->category,
            'sla_due_at' => array_key_exists('sla_due_at', $validated) ? $validated['sla_due_at'] : $ticket->sla_due_at,
            'resolved_at' => $resolvedAt,
            'resolved_by' => $resolvedBy,
        ]);

        if ($nextStatus === 'resolved' && $request->boolean('post_public_reply') && $resolution !== null) {
            TicketReply::create([
                'org_id' => $orgId,
                'ticket_id' => $ticket->id,
                'author_id' => $request->user()?->id,
                'body' => "Resolution: {$resolution}",
                'is_internal' => false,
            ]);
        }

        $this->audit->record('ticket.updated', 'ticket', $ticket->id, [
            'number' => $ticket->number,
            'status' => $ticket->status,
            'priority' => $ticket->priority,
            'resolution' => $ticket->resolution,
        ]);

        if (
            $ticket->assignee_id
            && $ticket->assignee_id !== $previousAssigneeId
            && $ticket->assignee_id !== $request->user()?->id
        ) {
            $this->notifications->notify(
                $ticket->assignee_id,
                'ticket.assigned',
                "Ticket assigned: {$ticket->number} — {$ticket->subject}",
                'Priority: '.ucfirst($ticket->priority),
                "/tickets/{$ticket->id}",
                $orgId,
            );
        }

        return redirect()->back()->with('success', "Ticket {$ticket->number} updated.");
    }

    public function updateStatus(Request $request, Ticket $ticket): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(Ticket::STATUSES)],
            'resolution' => ['nullable', 'string', 'max:5000'],
            'post_public_reply' => ['nullable', 'boolean'],
        ]);

        $nextStatus = $validated['status'];
        $resolution = $this->resolveAndValidateResolution(
            $nextStatus,
            array_key_exists('resolution', $validated) ? $validated['resolution'] : null,
            $ticket->resolution
        );

        $isResolvedState = in_array($nextStatus, ['resolved', 'closed'], true);
        $resolvedAt = $isResolvedState ? ($ticket->resolved_at ?? now()) : null;
        $resolvedBy = $isResolvedState ? ($ticket->resolved_by ?? $request->user()?->id) : null;

        $ticket->update([
            'status' => $nextStatus,
            'resolution' => $resolution,
            'resolved_at' => $resolvedAt,
            'resolved_by' => $resolvedBy,
        ]);

        if ($nextStatus === 'resolved' && $request->boolean('post_public_reply') && $resolution !== null) {
            TicketReply::create([
                'org_id' => $ticket->org_id,
                'ticket_id' => $ticket->id,
                'author_id' => $request->user()?->id,
                'body' => "Resolution: {$resolution}",
                'is_internal' => false,
            ]);
        }

        $this->audit->record('ticket.status_updated', 'ticket', $ticket->id, [
            'number' => $ticket->number,
            'status' => $ticket->status,
            'resolution' => $ticket->resolution,
        ]);

        return redirect()->back()->with('success', "Ticket {$ticket->number} moved to ".str_replace('_', ' ', $nextStatus).'.');
    }

    public function destroy(Ticket $ticket): RedirectResponse
    {
        $id = $ticket->id;
        $number = $ticket->number;

        $ticket->delete();

        $this->audit->record('ticket.deleted', 'ticket', $id, [
            'number' => $number,
        ]);

        return redirect()->route('tickets.index')
            ->with('success', "Ticket {$number} deleted.");
    }

    public function storeReply(Request $request, Ticket $ticket): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'body' => ['required', 'string', 'max:10000'],
            'is_internal' => ['nullable', 'boolean'],
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
        ]);

        $contactId = $validated['contact_id'] ?? null;
        $isInternal = (bool) ($validated['is_internal'] ?? false);

        $reply = TicketReply::create([
            'org_id' => $orgId,
            'ticket_id' => $ticket->id,
            'author_id' => $contactId ? null : $request->user()?->id,
            'contact_id' => $contactId,
            'body' => $validated['body'],
            'is_internal' => $isInternal,
        ]);

        $this->audit->record('ticket.reply_added', 'ticket', $ticket->id, [
            'number' => $ticket->number,
            'reply_id' => $reply->id,
            'is_internal' => $isInternal,
        ]);

        if ($ticket->assignee_id && $ticket->assignee_id !== $request->user()?->id) {
            $kind = $isInternal ? 'internal note' : 'reply';
            $this->notifications->notify(
                $ticket->assignee_id,
                'ticket.replied',
                "New {$kind} on {$ticket->number}: {$ticket->subject}",
                mb_substr(trim($reply->body), 0, 140),
                "/tickets/{$ticket->id}",
                $orgId,
            );
        }

        return redirect()->back()->with('success', $isInternal ? 'Internal note added.' : 'Reply posted.');
    }

    public function convertToTask(Request $request, Ticket $ticket): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'project_id' => [
                'nullable',
                'integer',
                Rule::exists('projects', 'id')->where('org_id', $orgId),
            ],
            'title' => ['nullable', 'string', 'max:255'],
            'priority' => ['nullable', Rule::in(Ticket::PRIORITIES)],
            'assignee_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'due_date' => ['nullable', 'date'],
        ]);

        $projectId = $validated['project_id'] ?? $ticket->project_id;
        if (! $projectId) {
            throw ValidationException::withMessages([
                'project_id' => 'Please select a project to convert this ticket into a task.',
            ]);
        }

        $project = Project::findOrFail($projectId);

        $task = DB::transaction(function () use ($orgId, $ticket, $project, $validated) {
            $nextPosition = ((int) ($project->tasks()->max('position') ?? 0)) + 1;
            $title = trim((string) ($validated['title'] ?? '')) ?: "[{$ticket->number}] {$ticket->subject}";
            $description = $ticket->description
                ? "Converted from support ticket {$ticket->number}:\n\n{$ticket->description}"
                : "Converted from support ticket {$ticket->number}.";

            $task = Task::create([
                'org_id' => $orgId,
                'project_id' => $project->id,
                'assignee_id' => $validated['assignee_id'] ?? $ticket->assignee_id,
                'title' => $title,
                'description' => $description,
                'status' => 'todo',
                'priority' => $validated['priority'] ?? $ticket->priority ?? 'medium',
                'due_date' => $validated['due_date'] ?? null,
                'estimated_hours' => 0,
                'logged_hours' => 0,
                'tags' => ['ticket', $ticket->category],
                'position' => $nextPosition,
            ]);

            if (! $ticket->project_id) {
                $ticket->update(['project_id' => $project->id]);
            }

            return $task;
        });

        $this->audit->record('ticket.converted_to_task', 'ticket', $ticket->id, [
            'number' => $ticket->number,
            'task_id' => $task->id,
            'project_id' => $project->id,
        ]);

        if ($task->assignee_id && $task->assignee_id !== $request->user()?->id) {
            $this->notifications->notify(
                $task->assignee_id,
                'task.assigned',
                "Task created from {$ticket->number}: {$task->title}",
                "Project: {$project->name}",
                "/projects/{$project->id}?task={$task->id}",
                $orgId,
            );
        }

        return redirect()->back()
            ->with('success', "Converted {$ticket->number} to task \"{$task->title}\" in {$project->name}.");
    }

    public function aiDraft(Request $request, Ticket $ticket, AiService $ai): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $ticket->loadMissing([
            'company:id,name',
            'contact:id,name,email,role_title',
            'project:id,name',
            'replies' => fn ($q) => $q
                ->where('is_internal', false)
                ->with(['author:id,name', 'contact:id,name'])
                ->latest('id')
                ->limit(5),
        ]);

        $recentReplies = $ticket->replies
            ->reverse()
            ->map(function (TicketReply $reply) {
                $sender = $reply->contact?->name ?? $reply->author?->name ?? 'Agent';

                return "{$sender}: {$reply->body}";
            })
            ->implode("\n");

        $customerName = $ticket->contact?->name ?? $ticket->company?->name ?? 'Customer';
        $prompt = "Draft a clear, empathetic, actionable customer support reply for ticket {$ticket->number}.\n"
            ."Subject: {$ticket->subject}\n"
            ."Category: {$ticket->category} | Priority: {$ticket->priority} | Status: {$ticket->status}\n"
            ."Customer: {$customerName}".($ticket->company ? " ({$ticket->company->name})" : '')."\n"
            .($ticket->project ? "Linked Project: {$ticket->project->name}\n" : '')
            .'Description: '.($ticket->description ?: 'No description provided.')."\n"
            .($recentReplies !== '' ? "Recent Conversation:\n{$recentReplies}\n" : '');

        $contextType = $ticket->contact_id
            ? 'contact'
            : ($ticket->company_id ? 'company' : null);
        $contextId = $ticket->contact_id ?? $ticket->company_id;

        try {
            $result = $ai->chat(
                org: $org,
                user: $request->user(),
                message: $prompt,
                contextType: $contextType,
                contextId: $contextId,
            );
        } catch (DomainException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['ai' => [$e->getMessage()]],
            ], 422);
        }

        return response()->json([
            'draft' => $result['assistantMessage']->content,
            'aiQuota' => $result['aiQuota'],
        ]);
    }

    public function storeTimeEntry(Request $request, Ticket $ticket): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'seconds' => ['required', 'integer', 'min:1', 'max:86400'],
            'is_billable' => ['boolean'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        TicketTimeEntry::create([
            'org_id' => $org->id,
            'ticket_id' => $ticket->id,
            'user_id' => $request->user()?->id,
            'seconds' => (int) $validated['seconds'],
            'is_billable' => (bool) ($validated['is_billable'] ?? true),
            'note' => trim((string) ($validated['note'] ?? '')) ?: "Support work on {$ticket->number}",
            'logged_at' => now(),
        ]);

        $this->audit->log($org, 'ticket.time_logged', $ticket, [
            'seconds' => (int) $validated['seconds'],
            'is_billable' => (bool) ($validated['is_billable'] ?? true),
        ]);

        return back()->with('success', 'Time entry logged.');
    }

    public function destroyTimeEntry(Ticket $ticket, TicketTimeEntry $entry): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $entry->ticket_id !== $ticket->id, 404);

        $entry->delete();

        return back()->with('success', 'Time entry removed.');
    }

    public function storeWatcher(Request $request, Ticket $ticket): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'user_id' => [
                'required',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $org->id),
            ],
        ]);

        TicketWatcher::firstOrCreate([
            'org_id' => $org->id,
            'ticket_id' => $ticket->id,
            'user_id' => (int) $validated['user_id'],
        ]);

        return back()->with('success', 'Watcher added.');
    }

    public function destroyWatcher(Ticket $ticket, int $user): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        TicketWatcher::query()
            ->where('org_id', $org->id)
            ->where('ticket_id', $ticket->id)
            ->where('user_id', $user)
            ->delete();

        return back()->with('success', 'Watcher removed.');
    }

    public function rateCsat(Request $request, Ticket $ticket): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'csat_score' => ['required', 'integer', 'min:1', 'max:5'],
            'csat_comment' => ['nullable', 'string', 'max:1000'],
        ]);

        $ticket->update([
            'csat_score' => (int) $validated['csat_score'],
            'csat_comment' => isset($validated['csat_comment']) ? trim((string) $validated['csat_comment']) : $ticket->csat_comment,
        ]);

        $this->audit->log($org, 'ticket.csat_rated', $ticket, [
            'csat_score' => (int) $validated['csat_score'],
        ]);

        return back()->with('success', 'CSAT rating saved.');
    }

    public function publicCsatShow(string $token): Response
    {
        $ticket = Ticket::withoutGlobalScopes()
            ->with(['company:id,name', 'contact:id,name'])
            ->where('csat_token', $token)
            ->firstOrFail();

        $org = Organization::query()->findOrFail($ticket->org_id);

        return Inertia::render('Tickets/PublicCsat', [
            'ticket' => [
                'id' => $ticket->id,
                'number' => $ticket->number,
                'subject' => $ticket->subject,
                'status' => $ticket->status,
                'csat_score' => $ticket->csat_score,
                'csat_comment' => $ticket->csat_comment,
                'csat_token' => $ticket->csat_token,
                'company' => $ticket->company,
                'contact' => $ticket->contact,
            ],
            'orgName' => $org->name,
        ]);
    }

    public function publicCsatSubmit(Request $request, string $token): RedirectResponse
    {
        $ticket = Ticket::withoutGlobalScopes()
            ->where('csat_token', $token)
            ->firstOrFail();

        $validated = $request->validate([
            'csat_score' => ['required', 'integer', 'min:1', 'max:5'],
            'csat_comment' => ['nullable', 'string', 'max:1000'],
        ]);

        $ticket->update([
            'csat_score' => (int) $validated['csat_score'],
            'csat_comment' => isset($validated['csat_comment']) && trim((string) $validated['csat_comment']) !== ''
                ? trim((string) $validated['csat_comment'])
                : null,
        ]);

        $org = Organization::query()->find($ticket->org_id);
        if ($org) {
            $this->audit->log($org, 'ticket.csat_submitted', $ticket, [
                'csat_score' => (int) $validated['csat_score'],
                'source' => 'public_survey',
            ]);
        }

        if ($ticket->assignee_id) {
            $this->notifications->notify(
                (int) $ticket->assignee_id,
                'ticket.csat_submitted',
                "CSAT Rating ({$ticket->csat_score}/5) on {$ticket->number}",
                $ticket->csat_comment ?: "Customer rated ticket {$ticket->number}: {$ticket->csat_score} stars.",
                "/tickets/{$ticket->id}",
                $ticket->org_id
            );
        }

        return back()->with('success', 'Thank you for rating our support!');
    }

    public function escalate(Request $request, Ticket $ticket): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $nextLevel = min(3, ((int) $ticket->escalation_level) + 1);
        $ticket->update([
            'escalation_level' => $nextLevel,
            'escalated_at' => now(),
            'priority' => 'urgent',
        ]);

        $this->audit->log($org, 'ticket.escalated', $ticket, [
            'escalation_level' => $nextLevel,
        ]);

        return back()->with('success', "Ticket escalated to Tier {$nextLevel}.");
    }

    public function toggleSlaPause(Request $request, Ticket $ticket): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        if ($ticket->sla_paused_at) {
            $pausedSeconds = max(0, (int) now()->diffInSeconds($ticket->sla_paused_at, true));
            $nextDue = $ticket->sla_due_at ? $ticket->sla_due_at->copy()->addSeconds($pausedSeconds) : null;

            $ticket->update([
                'sla_paused_at' => null,
                'sla_paused_seconds' => ((int) $ticket->sla_paused_seconds) + $pausedSeconds,
                'sla_due_at' => $nextDue,
            ]);

            return back()->with('success', 'SLA timer resumed.');
        }

        $ticket->update([
            'sla_paused_at' => now(),
        ]);

        return back()->with('success', 'SLA timer paused.');
    }

    private function validateTicket(Request $request, int $orgId, bool $isCreate): array
    {
        return $request->validate([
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
            'project_id' => [
                'nullable',
                'integer',
                Rule::exists('projects', 'id')->where('org_id', $orgId),
            ],
            'assignee_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'subject' => [$isCreate ? 'required' : 'sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'resolution' => ['nullable', 'string', 'max:5000'],
            'status' => ['nullable', Rule::in(Ticket::STATUSES)],
            'priority' => ['nullable', Rule::in(Ticket::PRIORITIES)],
            'category' => ['nullable', Rule::in(Ticket::CATEGORIES)],
            'sla_due_at' => ['nullable', 'date'],
        ]);
    }

    private function resolveAndValidateResolution(
        string $nextStatus,
        ?string $incomingResolution,
        ?string $existingResolution
    ): ?string {
        $resolvedText = $incomingResolution !== null
            ? trim($incomingResolution)
            : trim((string) ($existingResolution ?? ''));

        $org = TenantContext::organization();
        $requireResolution = (bool) ($org?->resolvedModuleSetup()['support']['require_resolution_on_resolved'] ?? true);

        if ($nextStatus === 'resolved' && $requireResolution && $resolvedText === '') {
            throw ValidationException::withMessages([
                'resolution' => 'Please enter a resolution summary before marking this ticket as resolved.',
            ]);
        }

        return $resolvedText !== '' ? $resolvedText : null;
    }
}
