<?php

namespace App\Http\Controllers;

use App\Models\Automation;
use App\Models\AutomationRun;
use App\Models\LeadForm;
use App\Models\Project;
use App\Services\AuditService;
use App\Services\AutomationEngine;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AutomationController extends Controller
{
    public function index(): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $automations = Automation::query()
            ->latest('id')
            ->get();

        $runsByAutomation = AutomationRun::query()
            ->whereIn('automation_id', $automations->pluck('id'))
            ->latest('executed_at')
            ->latest('id')
            ->get()
            ->groupBy('automation_id');

        $automations->each(function (Automation $automation) use ($runsByAutomation): void {
            $automation->setRelation(
                'runs',
                ($runsByAutomation->get($automation->id) ?? collect())->take(5)->values()
            );
        });

        $runs = AutomationRun::query()
            ->with('automation:id,name,trigger_event')
            ->latest('executed_at')
            ->latest('id')
            ->limit(30)
            ->get();

        $projects = Project::query()
            ->orderBy('name')
            ->get(['id', 'name', 'status']);

        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        $leadForms = LeadForm::query()
            ->orderBy('name')
            ->get(['id', 'name', 'slug']);

        return Inertia::render('Automations/Index', [
            'automations' => $automations,
            'runs' => $runs,
            'projects' => $projects,
            'members' => $members,
            'leadForms' => $leadForms,
            'recipes' => $this->recipes(),
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse|JsonResponse
    {
        $validated = $this->validateAutomation($request);

        $automation = Automation::create([
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'trigger_event' => $validated['trigger_event'],
            'conditions' => $this->sanitizeConditions($validated['conditions'] ?? null),
            'actions' => $validated['actions'],
            'active' => $validated['active'] ?? true,
        ]);

        $audit->record('automation.created', 'automation', $automation->id, [
            'name' => $automation->name,
            'trigger_event' => $automation->trigger_event,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['automation' => $automation], 201);
        }

        return redirect()->back()->with('success', "Automation \"{$automation->name}\" created.");
    }

    public function update(
        Request $request,
        Automation $automation,
        AuditService $audit
    ): RedirectResponse|JsonResponse {
        $validated = $this->validateAutomation($request);

        $automation->update([
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'trigger_event' => $validated['trigger_event'],
            'conditions' => $this->sanitizeConditions($validated['conditions'] ?? null),
            'actions' => $validated['actions'],
            'active' => $validated['active'] ?? $automation->active,
        ]);

        $audit->record('automation.updated', 'automation', $automation->id, [
            'name' => $automation->name,
            'trigger_event' => $automation->trigger_event,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['automation' => $automation->fresh()]);
        }

        return redirect()->back()->with('success', "Automation \"{$automation->name}\" updated.");
    }

    public function toggle(
        Request $request,
        Automation $automation,
        AuditService $audit
    ): RedirectResponse|JsonResponse {
        $nextActive = $request->has('active')
            ? $request->boolean('active')
            : ! $automation->active;

        $automation->update(['active' => $nextActive]);

        $audit->record('automation.toggled', 'automation', $automation->id, [
            'name' => $automation->name,
            'active' => $nextActive,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['automation' => $automation->fresh()]);
        }

        $stateLabel = $nextActive ? 'enabled' : 'paused';

        return redirect()->back()->with('success', "Automation \"{$automation->name}\" {$stateLabel}.");
    }

    public function destroy(Request $request, Automation $automation, AuditService $audit): RedirectResponse|JsonResponse
    {
        $id = $automation->id;
        $name = $automation->name;

        $automation->delete();

        $audit->record('automation.deleted', 'automation', $id, [
            'name' => $name,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['deleted' => true]);
        }

        return redirect()->back()->with('success', "Automation \"{$name}\" deleted.");
    }

    public function test(
        Request $request,
        Automation $automation,
        AutomationEngine $engine
    ): RedirectResponse|JsonResponse {
        $validated = $request->validate([
            'payload' => ['nullable', 'array'],
        ]);

        $run = $engine->testRun($automation, $validated['payload'] ?? []);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['run' => $run->load('automation:id,name,trigger_event')]);
        }

        $flashKey = $run->status === 'failed' ? 'error' : 'success';

        return redirect()->back()->with(
            $flashKey,
            "Test run ({$run->status}): {$run->summary}"
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function validateAutomation(Request $request): array
    {
        $orgId = TenantContext::id();

        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:1000'],
            'trigger_event' => ['required', 'string', Rule::in(Automation::TRIGGER_EVENTS)],
            'conditions' => ['nullable', 'array'],
            'conditions.min_value' => ['nullable', 'numeric', 'min:0'],
            'conditions.max_value' => ['nullable', 'numeric', 'min:0'],
            'conditions.stage' => ['nullable', 'string', 'max:64'],
            'conditions.lead_status' => ['nullable', 'string', 'max:64'],
            'conditions.priority' => ['nullable', 'string', 'max:64'],
            'conditions.min_lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'conditions.form_id' => ['nullable', 'integer', Rule::exists('lead_forms', 'id')->where('org_id', $orgId)],
            'actions' => ['required', 'array', 'min:1'],
            'actions.*.type' => ['required', 'string', Rule::in(Automation::ACTION_TYPES)],
            'actions.*.title' => ['nullable', 'string', 'max:255'],
            'actions.*.description' => ['nullable', 'string', 'max:1000'],
            'actions.*.body' => ['nullable', 'string', 'max:4000'],
            'actions.*.subject' => ['nullable', 'string', 'max:255'],
            'actions.*.to' => ['nullable', 'string', 'max:255'],
            'actions.*.demo_url' => ['nullable', 'string', 'max:500'],
            'actions.*.activity_type' => ['nullable', 'string', Rule::in(['call', 'email', 'meeting', 'note'])],
            'actions.*.project_id' => ['nullable', 'integer', Rule::exists('projects', 'id')->where('org_id', $orgId)],
            'actions.*.assignee_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $orgId)],
            'actions.*.user_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $orgId)],
            'actions.*.target' => ['nullable', 'string', Rule::in(['owner', 'admins'])],
            'actions.*.priority' => ['nullable', 'string', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'actions.*.due_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'actions.*.score_delta' => ['nullable', 'integer', 'min:-100', 'max:100'],
            'actions.*.lead_status' => ['nullable', 'string', Rule::in(['new', 'contacted', 'qualified', 'customer', 'churned'])],
            'actions.*.url' => ['nullable', 'string', 'max:255'],
            'active' => ['nullable', 'boolean'],
        ]);
    }

    /**
     * @param  array<string, mixed>|null  $conditions
     * @return array<string, mixed>|null
     */
    private function sanitizeConditions(?array $conditions): ?array
    {
        if (! is_array($conditions)) {
            return null;
        }

        $cleaned = [];
        foreach ($conditions as $key => $value) {
            if ($value === null || $value === '') {
                continue;
            }
            $cleaned[$key] = in_array($key, ['min_value', 'max_value'], true)
                ? (float) $value
                : ($key === 'min_lead_score' ? (int) $value : $value);
        }

        return $cleaned !== [] ? $cleaned : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function recipes(): array
    {
        return [
            [
                'id' => 'lead-form-send-demo-link',
                'name' => 'Lead Form Submitted → Send Demo Link Email',
                'description' => 'When a client submits a demo request form, automatically email them the demo URL and log the email activity.',
                'category' => 'Lead Capture & Sales',
                'trigger_event' => 'lead_form.submitted',
                'conditions' => null,
                'actions' => [
                    [
                        'type' => 'send_email',
                        'to' => '{{email}}',
                        'subject' => 'Your Demo Link — {{form_name}}',
                        'demo_url' => 'https://cal.com/your-team/demo',
                        'body' => "Hi {{name}},\n\nThank you for requesting a demo! You can access your demo link below:\n{{demo_url}}\n\nBest regards,\nThe Team",
                    ],
                    [
                        'type' => 'create_activity',
                        'activity_type' => 'email',
                        'subject' => 'Auto-sent demo link email',
                        'body' => 'Sent demo URL to {{email}} upon form submission.',
                    ],
                ],
            ],
            [
                'id' => 'enterprise-deal-kickoff',
                'name' => 'Enterprise Deal Won → Onboarding Kickoff',
                'description' => 'When a deal worth $25,000+ is won, create a high-priority onboarding task, log a deal activity, and notify leadership.',
                'category' => 'Revenue & Delivery',
                'trigger_event' => 'deal.won',
                'conditions' => ['min_value' => 25000],
                'actions' => [
                    [
                        'type' => 'create_task',
                        'title' => 'Kickoff onboarding for {{title}}',
                        'description' => 'Schedule technical kickoff and provisioning for won deal (${{value}}).',
                        'priority' => 'high',
                        'due_days' => 1,
                    ],
                    [
                        'type' => 'create_activity',
                        'activity_type' => 'note',
                        'subject' => 'Closed-won automation: {{title}}',
                        'body' => 'Automated handoff triggered on deal close (${{value}}).',
                    ],
                    [
                        'type' => 'send_notification',
                        'target' => 'admins',
                        'title' => 'Enterprise deal won: {{title}}',
                        'body' => 'Deal closed at ${{value}}. Onboarding task created automatically.',
                    ],
                ],
            ],
            [
                'id' => 'new-lead-enrichment',
                'name' => 'New Contact → Boost Lead Score & Intro Task',
                'description' => 'Automatically score newly created contacts, log an outreach note, and assign a day-1 discovery call task.',
                'category' => 'Lead Routing',
                'trigger_event' => 'contact.created',
                'conditions' => ['lead_status' => 'new'],
                'actions' => [
                    [
                        'type' => 'update_lead_score',
                        'score_delta' => 15,
                    ],
                    [
                        'type' => 'create_task',
                        'title' => 'Reach out to new lead: {{name}}',
                        'description' => 'Complete initial discovery call and qualify requirements.',
                        'priority' => 'medium',
                        'due_days' => 1,
                    ],
                    [
                        'type' => 'create_activity',
                        'activity_type' => 'note',
                        'subject' => 'Lead intake scored (+15 pts)',
                        'body' => 'New contact {{name}} entered the funnel and received automatic lead scoring.',
                    ],
                ],
            ],
            [
                'id' => 'negotiation-alert',
                'name' => 'Deal Enters Negotiation → Executive Alert',
                'description' => 'Alert admins and log a review note whenever a deal moves into the negotiation stage.',
                'category' => 'Pipeline Governance',
                'trigger_event' => 'deal.stage_changed',
                'conditions' => ['stage' => 'negotiation'],
                'actions' => [
                    [
                        'type' => 'send_notification',
                        'target' => 'admins',
                        'title' => 'Deal in negotiation: {{title}}',
                        'body' => 'Deal moved to negotiation (${{value}}). Review pricing & legal terms.',
                    ],
                    [
                        'type' => 'create_activity',
                        'activity_type' => 'note',
                        'subject' => 'Entered negotiation stage',
                        'body' => 'Automated executive alert dispatched for {{title}}.',
                    ],
                ],
            ],
            [
                'id' => 'invoice-paid-celebration',
                'name' => 'Invoice Paid → Customer Success Follow-Up',
                'description' => 'When an invoice is paid in full, notify the account owner and schedule a CS check-in task.',
                'category' => 'Billing & Retention',
                'trigger_event' => 'invoice.paid',
                'conditions' => ['min_value' => 1000],
                'actions' => [
                    [
                        'type' => 'send_notification',
                        'target' => 'owner',
                        'title' => 'Invoice {{number}} paid (${{total}})',
                        'body' => 'Payment settled. Customer success check-in scheduled.',
                    ],
                    [
                        'type' => 'create_task',
                        'title' => 'CS check-in after payment ({{number}})',
                        'description' => 'Confirm onboarding health and adoption metrics.',
                        'priority' => 'low',
                        'due_days' => 7,
                    ],
                ],
            ],
            [
                'id' => 'urgent-ticket-escalation',
                'name' => 'Urgent Ticket Created → Immediate Escalation',
                'description' => 'Escalate urgent incoming support tickets to admins and create an immediate triage task.',
                'category' => 'Support Escalation',
                'trigger_event' => 'ticket.created',
                'conditions' => ['priority' => 'urgent'],
                'actions' => [
                    [
                        'type' => 'send_notification',
                        'target' => 'admins',
                        'title' => 'Urgent ticket escalation: {{title}}',
                        'body' => 'Immediate triage required for urgent customer ticket.',
                    ],
                    [
                        'type' => 'create_task',
                        'title' => 'Triage urgent ticket: {{title}}',
                        'priority' => 'urgent',
                        'due_days' => 0,
                    ],
                ],
            ],
        ];
    }
}
