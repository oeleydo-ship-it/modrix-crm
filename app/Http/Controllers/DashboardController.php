<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\AiInsight;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\Deal;
use App\Models\EmailCampaign;
use App\Models\Invoice;
use App\Models\PlatformSetting;
use App\Models\Product;
use App\Models\Project;
use App\Models\Quote;
use App\Models\Task;
use App\Models\Ticket;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    private const STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

    public function index(Request $request): Response
    {
        $deals = Deal::query()->get(['id', 'value', 'stage', 'probability']);

        $openDeals = $deals->whereNotIn('stage', ['won', 'lost']);
        $pipelineValue = (float) $openDeals->sum('value');
        $weightedForecast = (float) $openDeals->sum(
            fn (Deal $deal) => (float) $deal->value * (((int) $deal->probability) / 100)
        );

        $wonDeals = $deals->where('stage', 'won');
        $lostDeals = $deals->where('stage', 'lost');
        $closedCount = $wonDeals->count() + $lostDeals->count();
        $winRate = $closedCount > 0 ? round(($wonDeals->count() / $closedCount) * 100, 1) : 0.0;
        $wonRevenue = (float) $wonDeals->sum('value');

        $activeProjects = Project::query()->where('status', 'active')->count();
        $openTasks = Task::query()->where('status', '!=', 'done')->count();
        $overdueTasks = Task::query()
            ->where('status', '!=', 'done')
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<', now()->toDateString())
            ->count();
        $contactsCount = Contact::query()->count();

        $grouped = $deals->groupBy('stage');
        $pipelineByStage = collect(self::STAGES)->map(function (string $stage) use ($grouped) {
            $stageDeals = $grouped->get($stage, collect());

            return [
                'stage' => $stage,
                'count' => $stageDeals->count(),
                'value' => (float) $stageDeals->sum('value'),
            ];
        })->values();

        $upcomingTasks = Task::query()
            ->with(['project:id,name', 'assignee:id,name,avatar_color'])
            ->where('status', '!=', 'done')
            ->orderByRaw('CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC')
            ->orderBy('due_date')
            ->orderByDesc('id')
            ->limit(8)
            ->get();

        $recentActivities = Activity::query()
            ->with([
                'actor:id,name,avatar_color',
                'contact:id,name',
                'deal:id,title',
                'project:id,name',
            ])
            ->latest('id')
            ->limit(8)
            ->get();

        $insights = AiInsight::query()
            ->where('dismissed', false)
            ->orderByDesc('confidence')
            ->latest('id')
            ->limit(4)
            ->get();

        $recentDeals = Deal::query()
            ->with([
                'company:id,name',
                'contact:id,name,email',
                'owner:id,name,avatar_color',
            ])
            ->latest('updated_at')
            ->latest('id')
            ->limit(5)
            ->get();

        $plansMap = PlatformSetting::plansConfig();
        $billingCurrency = strtoupper((string) (PlatformSetting::getValue('payment.currency', 'USD') ?: 'USD'));
        $org = TenantContext::organization();
        $currentPlanKey = $org?->plan ?? 'free';
        $currentPlan = $plansMap[$currentPlanKey] ?? $plansMap['free'];

        return Inertia::render('Dashboard', [
            'kpis' => [
                'pipelineValue' => round($pipelineValue, 2),
                'weightedForecast' => round($weightedForecast, 2),
                'winRate' => $winRate,
                'wonRevenue' => round($wonRevenue, 2),
                'activeProjects' => $activeProjects,
                'openTasks' => $openTasks,
                'overdueTasks' => $overdueTasks,
                'contactsCount' => $contactsCount,
            ],
            'pipelineByStage' => $pipelineByStage,
            'upcomingTasks' => $upcomingTasks,
            'recentActivities' => $recentActivities,
            'insights' => $insights,
            'recentDeals' => $recentDeals,
            'plans' => array_values($plansMap),
            'billingCurrency' => $billingCurrency,
            'planSummary' => [
                'plan' => $currentPlan['key'],
                'name' => $currentPlan['name'],
                'tagline' => $currentPlan['tagline'],
                'badge' => $currentPlan['badge'],
                'price_monthly' => $currentPlan['price_monthly'],
                'price_yearly' => $currentPlan['price_yearly'],
                'seats_used' => $org ? $org->users()->count() : 0,
                'seats_limit' => (int) ($org?->seats_limit ?? $currentPlan['seats_limit']),
                'ai_credits_used' => (int) ($org?->ai_credits_used ?? 0),
                'ai_credits_limit' => (int) ($org?->ai_credits_limit ?? $currentPlan['ai_credits_limit']),
                'features' => $currentPlan['features'],
                'is_owner' => TenantContext::role() === 'owner',
            ],
            'twoFactorEnabled' => $request->user()?->two_factor_confirmed_at !== null,
        ]);
    }

    public function search(Request $request): JsonResponse
    {
        $query = trim((string) $request->query('q', ''));

        if ($query === '') {
            return response()->json([
                'companies' => [],
                'leads' => [],
                'contacts' => [],
                'deals' => [],
                'products' => [],
                'quotes' => [],
                'invoices' => [],
                'contracts' => [],
                'projects' => [],
                'tasks' => [],
                'tickets' => [],
                'campaigns' => [],
            ]);
        }

        $like = '%'.mb_strtolower($query).'%';

        $companies = Company::query()
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(domain, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(industry, \'\')) LIKE ?', [$like]);
            })
            ->orderBy('name')
            ->limit(5)
            ->get(['id', 'name', 'domain', 'industry', 'arr']);

        $leads = Contact::query()
            ->with('company:id,name')
            ->where('is_lead', true)
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(company_name, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(role_title, \'\')) LIKE ?', [$like]);
            })
            ->orderBy('name')
            ->limit(5)
            ->get(['id', 'company_id', 'company_name', 'name', 'email', 'role_title', 'lead_status']);

        $contacts = Contact::query()
            ->with('company:id,name')
            ->where('is_lead', false)
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(role_title, \'\')) LIKE ?', [$like]);
            })
            ->orderBy('name')
            ->limit(5)
            ->get(['id', 'company_id', 'name', 'email', 'role_title', 'lead_status']);

        $deals = Deal::query()
            ->with('company:id,name')
            ->whereRaw('LOWER(title) LIKE ?', [$like])
            ->orderByDesc('value')
            ->limit(5)
            ->get(['id', 'company_id', 'title', 'value', 'stage']);

        $products = Product::query()
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(sku, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(category, \'\')) LIKE ?', [$like]);
            })
            ->orderBy('name')
            ->limit(5)
            ->get(['id', 'name', 'sku', 'unit_price', 'currency', 'category']);

        $quotes = Quote::query()
            ->with('company:id,name')
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(number) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(notes, \'\')) LIKE ?', [$like]);
            })
            ->latest('id')
            ->limit(5)
            ->get(['id', 'company_id', 'number', 'total', 'status']);

        $invoices = Invoice::query()
            ->with('company:id,name')
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(number) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(notes, \'\')) LIKE ?', [$like]);
            })
            ->latest('id')
            ->limit(5)
            ->get(['id', 'company_id', 'number', 'total', 'status']);

        $contracts = Contract::query()
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(number) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(title) LIKE ?', [$like]);
            })
            ->latest('id')
            ->limit(5)
            ->get(['id', 'number', 'title', 'status', 'value']);

        $projects = Project::query()
            ->with('company:id,name')
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(description, \'\')) LIKE ?', [$like]);
            })
            ->orderBy('name')
            ->limit(5)
            ->get(['id', 'company_id', 'name', 'status', 'priority']);

        $tasks = Task::query()
            ->with('project:id,name')
            ->whereRaw('LOWER(title) LIKE ?', [$like])
            ->orderByDesc('id')
            ->limit(5)
            ->get(['id', 'project_id', 'title', 'status', 'priority']);

        $tickets = Ticket::query()
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(number) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(subject) LIKE ?', [$like]);
            })
            ->latest('id')
            ->limit(5)
            ->get(['id', 'number', 'subject', 'status', 'priority']);

        $campaigns = EmailCampaign::query()
            ->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(subject) LIKE ?', [$like]);
            })
            ->latest('id')
            ->limit(5)
            ->get(['id', 'name', 'subject', 'status']);

        return response()->json([
            'companies' => $companies,
            'leads' => $leads,
            'contacts' => $contacts,
            'deals' => $deals,
            'products' => $products,
            'quotes' => $quotes,
            'invoices' => $invoices,
            'contracts' => $contracts,
            'projects' => $projects,
            'tasks' => $tasks,
            'tickets' => $tickets,
            'campaigns' => $campaigns,
        ]);
    }
}
