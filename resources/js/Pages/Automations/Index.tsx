import React, { useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import {
    Activity as ActivityIcon,
    AlertTriangle,
    ArrowRight,
    Bell,
    CheckCircle2,
    CheckSquare,
    Clock,
    Edit2,
    History,
    Play,
    Plus,
    Search,
    SkipForward,
    Sparkles,
    Trash2,
    TrendingUp,
    X,
    XCircle,
    Zap,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge, { type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type {
    Automation,
    AutomationAction,
    AutomationActionType,
    AutomationConditions,
    AutomationRecipe,
    AutomationRun,
    AutomationRunStatus,
    AutomationTriggerEvent,
    AutomationsPageProps,
} from '@/types/automations';

const TRIGGER_OPTIONS: Array<{
    value: AutomationTriggerEvent;
    label: string;
    description: string;
    badge: BadgeVariant;
}> = [
    {
        value: 'deal.won',
        label: 'Deal Won',
        description: 'Fires when a deal moves to the won stage',
        badge: 'emerald',
    },
    {
        value: 'deal.stage_changed',
        label: 'Deal Stage Changed',
        description: 'Fires whenever a deal moves between pipeline stages',
        badge: 'indigo',
    },
    {
        value: 'deal.created',
        label: 'Deal Created',
        description: 'Fires when a new deal is added to the pipeline',
        badge: 'sky',
    },
    {
        value: 'contact.created',
        label: 'Contact Created',
        description: 'Fires when a new CRM contact is created',
        badge: 'violet',
    },
    {
        value: 'task.completed',
        label: 'Task Completed',
        description: 'Fires when a project task is marked done',
        badge: 'emerald',
    },
    {
        value: 'invoice.paid',
        label: 'Invoice Paid',
        description: 'Fires when an invoice is paid in full',
        badge: 'amber',
    },
    {
        value: 'ticket.created',
        label: 'Ticket Created',
        description: 'Fires when a support ticket is opened',
        badge: 'rose',
    },
];

const ACTION_OPTIONS: Array<{
    value: AutomationActionType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    variant: BadgeVariant;
}> = [
    {
        value: 'create_task',
        label: 'Create Task',
        icon: CheckSquare,
        variant: 'indigo',
    },
    {
        value: 'send_notification',
        label: 'Send Notification',
        icon: Bell,
        variant: 'amber',
    },
    {
        value: 'update_lead_score',
        label: 'Update Lead Score',
        icon: TrendingUp,
        variant: 'emerald',
    },
    {
        value: 'create_activity',
        label: 'Log Activity',
        icon: ActivityIcon,
        variant: 'sky',
    },
];

const RUN_STATUS_CONFIG: Record<
    AutomationRunStatus,
    {
        label: string;
        variant: BadgeVariant;
        icon: React.ComponentType<{ className?: string }>;
    }
> = {
    success: { label: 'Success', variant: 'emerald', icon: CheckCircle2 },
    skipped: { label: 'Skipped', variant: 'amber', icon: SkipForward },
    failed: { label: 'Failed', variant: 'rose', icon: XCircle },
};

function defaultAction(type: AutomationActionType = 'create_task'): AutomationAction {
    switch (type) {
        case 'create_task':
            return {
                type: 'create_task',
                title: 'Follow up: {{title}}',
                description: '',
                priority: 'medium',
                due_days: 2,
                project_id: '',
                assignee_id: '',
            };
        case 'send_notification':
            return {
                type: 'send_notification',
                target: 'owner',
                title: 'Workflow triggered: {{title}}',
                body: '',
                user_id: '',
            };
        case 'update_lead_score':
            return {
                type: 'update_lead_score',
                score_delta: 15,
                lead_status: '',
            };
        case 'create_activity':
            return {
                type: 'create_activity',
                activity_type: 'note',
                subject: 'Automated CRM update',
                body: '',
            };
    }
}

function formatDateTime(value: string | null | undefined): string {
    if (!value) return 'Never';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function getTriggerMeta(event: AutomationTriggerEvent) {
    return (
        TRIGGER_OPTIONS.find((t) => t.value === event) ?? {
            value: event,
            label: event,
            description: '',
            badge: 'neutral' as BadgeVariant,
        }
    );
}

function getActionMeta(type: AutomationActionType) {
    return (
        ACTION_OPTIONS.find((a) => a.value === type) ?? {
            value: type,
            label: type,
            icon: Zap,
            variant: 'neutral' as BadgeVariant,
        }
    );
}

function summarizeConditions(conditions: AutomationConditions | null): string[] {
    if (!conditions) return [];
    const pills: string[] = [];
    if (
        conditions.min_value !== undefined &&
        conditions.min_value !== null &&
        conditions.min_value !== ''
    ) {
        pills.push(`Value ≥ $${Number(conditions.min_value).toLocaleString()}`);
    }
    if (
        conditions.max_value !== undefined &&
        conditions.max_value !== null &&
        conditions.max_value !== ''
    ) {
        pills.push(`Value ≤ $${Number(conditions.max_value).toLocaleString()}`);
    }
    if (conditions.stage) {
        pills.push(`Stage = ${conditions.stage}`);
    }
    if (conditions.lead_status) {
        pills.push(`Lead Status = ${conditions.lead_status}`);
    }
    if (conditions.priority) {
        pills.push(`Priority = ${conditions.priority}`);
    }
    if (
        conditions.min_lead_score !== undefined &&
        conditions.min_lead_score !== null &&
        conditions.min_lead_score !== ''
    ) {
        pills.push(`Lead Score ≥ ${conditions.min_lead_score}`);
    }
    return pills;
}

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-sm text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none';

export default function AutomationsIndex({
    automations,
    runs,
    projects,
    members,
    recipes,
}: AutomationsPageProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [activeTab, setActiveTab] = useState<'workflows' | 'history'>(
        'workflows',
    );
    const [search, setSearch] = useState('');
    const [triggerFilter, setTriggerFilter] = useState<string>('');
    const [testingId, setTestingId] = useState<number | null>(null);
    const [installingRecipeId, setInstallingRecipeId] = useState<string | null>(
        null,
    );
    const [historyDrawerAutomation, setHistoryDrawerAutomation] =
        useState<Automation | null>(null);

    // Builder modal state
    const [builderOpen, setBuilderOpen] = useState(false);
    const [editingAutomation, setEditingAutomation] =
        useState<Automation | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [triggerEvent, setTriggerEvent] =
        useState<AutomationTriggerEvent>('deal.won');
    const [active, setActive] = useState(true);
    const [conditions, setConditions] = useState<AutomationConditions>({
        min_value: '',
        stage: '',
        lead_status: '',
        priority: '',
    });
    const [actions, setActions] = useState<AutomationAction[]>([
        defaultAction('create_task'),
    ]);

    const filteredAutomations = useMemo(() => {
        const q = search.trim().toLowerCase();
        return automations.filter((item) => {
            if (triggerFilter && item.trigger_event !== triggerFilter) {
                return false;
            }
            if (!q) return true;
            return (
                item.name.toLowerCase().includes(q) ||
                (item.description ?? '').toLowerCase().includes(q) ||
                item.trigger_event.toLowerCase().includes(q)
            );
        });
    }, [automations, search, triggerFilter]);

    const stats = useMemo(() => {
        const activeCount = automations.filter((a) => a.active).length;
        const totalRuns = automations.reduce(
            (sum, a) => sum + (a.runs_count || 0),
            0,
        );
        const executedRuns = runs.filter((r) => r.status !== 'skipped');
        const successCount = executedRuns.filter(
            (r) => r.status === 'success',
        ).length;
        const successRate =
            executedRuns.length > 0
                ? Math.round((successCount / executedRuns.length) * 100)
                : 100;

        return {
            activeCount,
            totalCount: automations.length,
            totalRuns,
            successRate,
        };
    }, [automations, runs]);

    const openCreateModal = () => {
        setEditingAutomation(null);
        setFormErrors({});
        setName('');
        setDescription('');
        setTriggerEvent('deal.won');
        setActive(true);
        setConditions({
            min_value: '',
            stage: '',
            lead_status: '',
            priority: '',
        });
        setActions([defaultAction('create_task')]);
        setBuilderOpen(true);
    };

    const openEditModal = (automation: Automation) => {
        setEditingAutomation(automation);
        setFormErrors({});
        setName(automation.name);
        setDescription(automation.description ?? '');
        setTriggerEvent(automation.trigger_event);
        setActive(automation.active);
        setConditions({
            min_value: automation.conditions?.min_value ?? '',
            stage: automation.conditions?.stage ?? '',
            lead_status: automation.conditions?.lead_status ?? '',
            priority: automation.conditions?.priority ?? '',
        });
        setActions(
            automation.actions && automation.actions.length > 0
                ? automation.actions.map((a) => ({ ...a }))
                : [defaultAction('create_task')],
        );
        setBuilderOpen(true);
    };

    const openFromRecipe = (recipe: AutomationRecipe) => {
        setEditingAutomation(null);
        setFormErrors({});
        setName(recipe.name);
        setDescription(recipe.description);
        setTriggerEvent(recipe.trigger_event);
        setActive(true);
        setConditions({
            min_value: recipe.conditions?.min_value ?? '',
            stage: recipe.conditions?.stage ?? '',
            lead_status: recipe.conditions?.lead_status ?? '',
            priority: recipe.conditions?.priority ?? '',
        });
        setActions(recipe.actions.map((a) => ({ ...a })));
        setBuilderOpen(true);
    };

    const installRecipeDirectly = (recipe: AutomationRecipe) => {
        if (!canMutate) return;
        setInstallingRecipeId(recipe.id);
        router.post(
            '/automations',
            {
                name: recipe.name,
                description: recipe.description,
                trigger_event: recipe.trigger_event,
                conditions: (recipe.conditions ?? {}) as Record<string, string | number | null>,
                actions: recipe.actions.map((a) => ({ ...a })) as unknown as Record<string, string | number | null>[],
                active: true,
            },
            {
                preserveScroll: true,
                onFinish: () => setInstallingRecipeId(null),
            },
        );
    };

    const handleSubmitBuilder = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setFormErrors({});

        const cleanConditions: Record<string, string | number> = {};
        if (conditions.min_value !== '' && conditions.min_value !== null && conditions.min_value !== undefined) {
            cleanConditions.min_value = Number(conditions.min_value);
        }
        if (conditions.stage) cleanConditions.stage = conditions.stage;
        if (conditions.lead_status) cleanConditions.lead_status = conditions.lead_status;
        if (conditions.priority) cleanConditions.priority = conditions.priority;

        const cleanActions = actions.map((action) => {
            const cleaned: Record<string, string | number> = {
                type: action.type,
            };
            if (action.title) cleaned.title = action.title;
            if (action.description) cleaned.description = action.description;
            if (action.body) cleaned.body = action.body;
            if (action.subject) cleaned.subject = action.subject;
            if (action.activity_type) cleaned.activity_type = action.activity_type;
            if (action.project_id) cleaned.project_id = Number(action.project_id);
            if (action.assignee_id) cleaned.assignee_id = Number(action.assignee_id);
            if (action.user_id) cleaned.user_id = Number(action.user_id);
            if (action.target) cleaned.target = action.target;
            if (action.priority) cleaned.priority = action.priority;
            if (
                action.due_days !== undefined &&
                action.due_days !== null &&
                action.due_days !== ''
            ) {
                cleaned.due_days = Number(action.due_days);
            }
            if (
                action.score_delta !== undefined &&
                action.score_delta !== null &&
                action.score_delta !== ''
            ) {
                cleaned.score_delta = Number(action.score_delta);
            }
            if (action.lead_status) cleaned.lead_status = action.lead_status;
            return cleaned;
        });

        const payload = {
            name,
            description: description || null,
            trigger_event: triggerEvent,
            conditions: Object.keys(cleanConditions).length > 0 ? cleanConditions : null,
            actions: cleanActions,
            active,
        };

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                setBuilderOpen(false);
            },
            onError: (errors: Record<string, string>) => {
                setFormErrors(errors);
            },
            onFinish: () => {
                setSubmitting(false);
            },
        };

        if (editingAutomation) {
            router.put(`/automations/${editingAutomation.id}`, payload, options);
        } else {
            router.post('/automations', payload, options);
        }
    };

    const handleToggle = (automation: Automation) => {
        if (!canMutate) return;
        router.patch(
            `/automations/${automation.id}/toggle`,
            { active: !automation.active },
            { preserveScroll: true },
        );
    };

    const handleTestRun = (automation: Automation) => {
        if (!canMutate) return;
        setTestingId(automation.id);
        router.post(
            `/automations/${automation.id}/test`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setTestingId(null),
            },
        );
    };

    const handleDelete = (automation: Automation) => {
        if (!canMutate) return;
        if (!window.confirm(`Delete workflow "${automation.name}"?`)) {
            return;
        }
        router.delete(`/automations/${automation.id}`, {
            preserveScroll: true,
        });
    };

    const updateActionAt = (
        index: number,
        patch: Partial<AutomationAction>,
    ) => {
        setActions((prev) =>
            prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
        );
    };

    const changeActionTypeAt = (index: number, nextType: AutomationActionType) => {
        setActions((prev) =>
            prev.map((item, idx) =>
                idx === index ? defaultAction(nextType) : item,
            ),
        );
    };

    const removeActionAt = (index: number) => {
        setActions((prev) =>
            prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index),
        );
    };

    const drawerRuns = useMemo(() => {
        if (!historyDrawerAutomation) return [];
        const fromList = runs.filter(
            (r) => r.automation_id === historyDrawerAutomation.id,
        );
        if (fromList.length > 0) return fromList;
        return historyDrawerAutomation.runs ?? [];
    }, [historyDrawerAutomation, runs]);

    return (
        <AppLayout
            title="Workflow Automations"
            subtitle="Build event-driven CRM rules, automated follow-ups, and lead scoring pipelines."
            headerIcon={
                <Zap className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" />
                        New Automation
                    </button>
                ) : null
            }
        >
            <div className="space-y-5">
                {/* Compact Metric Summary Strip */}
                <div className="grid grid-cols-1 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                    <div className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Active Workflows
                            </span>
                            <Zap className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-1.5 flex items-baseline gap-2">
                            <span className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {stats.activeCount}
                            </span>
                            <span className="text-xs text-[var(--crm-text-muted)]">
                                / {stats.totalCount} total
                            </span>
                        </div>
                    </div>

                    <div className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Total Executions
                            </span>
                            <Play className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div className="mt-1.5 flex items-baseline gap-2">
                            <span className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {stats.totalRuns}
                            </span>
                            <span className="text-xs text-[var(--crm-text-muted)]">
                                automated runs
                            </span>
                        </div>
                    </div>

                    <div className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Execution Success
                            </span>
                            <CheckCircle2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                        </div>
                        <div className="mt-1.5 flex items-baseline gap-2">
                            <span className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {stats.successRate}%
                            </span>
                            <span className="text-xs text-[var(--crm-text-muted)]">
                                recent 30 runs
                            </span>
                        </div>
                    </div>

                    <div className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                SaaS Recipes
                            </span>
                            <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        </div>
                        <div className="mt-1.5 flex items-baseline gap-2">
                            <span className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {recipes.length}
                            </span>
                            <span className="text-xs text-[var(--crm-text-muted)]">
                                1-click templates
                            </span>
                        </div>
                    </div>
                </div>

                {/* Tabs & Filters */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1">
                        <button
                            type="button"
                            onClick={() => setActiveTab('workflows')}
                            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-[13px] font-semibold transition ${
                                activeTab === 'workflows'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <Zap className="h-3.5 w-3.5" />
                            Workflows ({automations.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('history')}
                            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-[13px] font-semibold transition ${
                                activeTab === 'history'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <History className="h-3.5 w-3.5" />
                            Run History ({runs.length})
                        </button>
                    </div>

                    {activeTab === 'workflows' && (
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search workflows..."
                                    className="w-56 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>
                            <select
                                value={triggerFilter}
                                onChange={(e) =>
                                    setTriggerFilter(e.target.value)
                                }
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">All Triggers</option>
                                {TRIGGER_OPTIONS.map((t) => (
                                    <option key={t.value} value={t.value}>
                                        {t.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>

                {activeTab === 'workflows' ? (
                    <div className="space-y-6">
                        {/* Rules List */}
                        {filteredAutomations.length === 0 ? (
                            <div className="polaris-card border-dashed p-10 text-center">
                                <Zap className="mx-auto h-9 w-9 text-[var(--crm-text-muted)]" />
                                <h3 className="mt-3 text-sm font-semibold text-[var(--crm-text)]">
                                    No automation rules found
                                </h3>
                                <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                    Create a custom rule or install one of the
                                    1-click SaaS recipes below.
                                </p>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={openCreateModal}
                                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <Plus className="h-4 w-4" />
                                        Create First Rule
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {filteredAutomations.map((automation) => {
                                    const trigger = getTriggerMeta(
                                        automation.trigger_event,
                                    );
                                    const conditionPills = summarizeConditions(
                                        automation.conditions,
                                    );
                                    const latestRun = automation.runs?.[0];

                                    return (
                                        <div
                                            key={automation.id}
                                            className={`polaris-card p-5 transition ${
                                                automation.active
                                                    ? 'hover:border-[var(--crm-border-strong)]'
                                                    : 'opacity-75'
                                            }`}
                                        >
                                            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                                <div className="min-w-0 flex-1 space-y-2.5">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                            {automation.name}
                                                        </h3>
                                                        <Badge
                                                            variant={
                                                                automation.active
                                                                    ? 'emerald'
                                                                    : 'neutral'
                                                            }
                                                            dot
                                                        >
                                                            {automation.active
                                                                ? 'Active'
                                                                : 'Paused'}
                                                        </Badge>
                                                        {latestRun && (
                                                            <Badge
                                                                variant={
                                                                    RUN_STATUS_CONFIG[
                                                                        latestRun
                                                                            .status
                                                                    ]?.variant ??
                                                                    'neutral'
                                                                }
                                                            >
                                                                Last:{' '}
                                                                {
                                                                    latestRun.status
                                                                }
                                                            </Badge>
                                                        )}
                                                    </div>

                                                    {automation.description && (
                                                        <p className="text-[14px] text-[var(--crm-text-muted)]">
                                                            {
                                                                automation.description
                                                            }
                                                        </p>
                                                    )}

                                                    {/* Visual Trigger -> Conditions -> Actions flow */}
                                                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                                        <Badge
                                                            variant={
                                                                trigger.badge
                                                            }
                                                            size="md"
                                                        >
                                                            <Zap className="h-3 w-3" />
                                                            When:{' '}
                                                            {trigger.label}
                                                        </Badge>

                                                        {conditionPills.map(
                                                            (pill) => (
                                                                <Badge
                                                                    key={pill}
                                                                    variant="neutral"
                                                                    size="md"
                                                                >
                                                                    If: {pill}
                                                                </Badge>
                                                            ),
                                                        )}

                                                        <ArrowRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />

                                                        {(
                                                            automation.actions ??
                                                            []
                                                        ).map((action, idx) => {
                                                            const meta =
                                                                getActionMeta(
                                                                    action.type,
                                                                );
                                                            const Icon =
                                                                meta.icon;
                                                            return (
                                                                <Badge
                                                                    key={`${action.type}-${idx}`}
                                                                    variant={
                                                                        meta.variant
                                                                    }
                                                                    size="md"
                                                                >
                                                                    <Icon className="h-3 w-3" />
                                                                    {meta.label}
                                                                </Badge>
                                                            );
                                                        })}
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--crm-text-muted)]">
                                                        <span className="inline-flex items-center gap-1">
                                                            <Play className="h-3 w-3" />
                                                            {
                                                                automation.runs_count
                                                            }{' '}
                                                            executions
                                                        </span>
                                                        <span className="inline-flex items-center gap-1">
                                                            <Clock className="h-3 w-3" />
                                                            Last run:{' '}
                                                            {formatDateTime(
                                                                automation.last_run_at,
                                                            )}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Action Controls */}
                                                <div className="flex flex-wrap items-center gap-2">
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleToggle(
                                                                    automation,
                                                                )
                                                            }
                                                            role="switch"
                                                            aria-checked={
                                                                automation.active
                                                            }
                                                            aria-label={`Toggle ${automation.name}`}
                                                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                                                                automation.active
                                                                    ? 'bg-[var(--crm-accent)]'
                                                                    : 'bg-[var(--crm-border-strong)]'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                                                                    automation.active
                                                                        ? 'translate-x-5'
                                                                        : 'translate-x-0'
                                                                }`}
                                                            />
                                                        </button>
                                                    )}

                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleTestRun(
                                                                    automation,
                                                                )
                                                            }
                                                            disabled={
                                                                testingId ===
                                                                automation.id
                                                            }
                                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-accent)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                        >
                                                            <Play className="h-3.5 w-3.5" />
                                                            {testingId ===
                                                            automation.id
                                                                ? 'Running...'
                                                                : 'Test Run'}
                                                        </button>
                                                    )}

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setHistoryDrawerAutomation(
                                                                automation,
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <History className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                        Runs
                                                    </button>

                                                    {canMutate && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditModal(
                                                                        automation,
                                                                    )
                                                                }
                                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                aria-label="Edit automation"
                                                            >
                                                                <Edit2 className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleDelete(
                                                                        automation,
                                                                    )
                                                                }
                                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:border-rose-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                                                aria-label="Delete automation"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* 1-Click SaaS Recipe Templates */}
                        <div className="space-y-3 pt-2">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--crm-text)]">
                                        <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                        1-Click SaaS Recipe Templates
                                    </h2>
                                    <p className="text-xs text-[var(--crm-text-muted)]">
                                        Install battle-tested CRM workflows in
                                        one click or customize them first.
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                                {recipes.map((recipe) => {
                                    const trigger = getTriggerMeta(
                                        recipe.trigger_event,
                                    );
                                    return (
                                        <div
                                            key={recipe.id}
                                            className="polaris-card flex flex-col justify-between p-4 transition hover:border-[var(--crm-border-strong)]"
                                        >
                                            <div className="space-y-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <Badge variant="indigo">
                                                        {recipe.category}
                                                    </Badge>
                                                    <Badge
                                                        variant={trigger.badge}
                                                    >
                                                        {trigger.label}
                                                    </Badge>
                                                </div>
                                                <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                    {recipe.name}
                                                </h3>
                                                <p className="text-[13px] leading-relaxed text-[var(--crm-text-muted)]">
                                                    {recipe.description}
                                                </p>
                                            </div>

                                            <div className="mt-4 flex items-center gap-2 border-t border-[var(--crm-border)] pt-3">
                                                {canMutate ? (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                installRecipeDirectly(
                                                                    recipe,
                                                                )
                                                            }
                                                            disabled={
                                                                installingRecipeId ===
                                                                recipe.id
                                                            }
                                                            className="flex-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                                                        >
                                                            {installingRecipeId ===
                                                            recipe.id
                                                                ? 'Installing...'
                                                                : 'Use Recipe'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openFromRecipe(
                                                                    recipe,
                                                                )
                                                            }
                                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            Customize
                                                        </button>
                                                    </>
                                                ) : (
                                                    <span className="text-xs text-[var(--crm-text-muted)]">
                                                        Member role required to
                                                        install
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                ) : (
                    /* Run History Tab */
                    <div className="polaris-card overflow-hidden">
                        {runs.length === 0 ? (
                            <div className="p-10 text-center">
                                <History className="mx-auto h-9 w-9 text-[var(--crm-text-muted)]" />
                                <p className="mt-2 text-sm text-[var(--crm-text-muted)]">
                                    No automation runs recorded yet. Trigger a
                                    CRM event or click Test Run on any rule.
                                </p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-[var(--crm-border)]">
                                    <thead className="bg-[var(--crm-surface-muted)] text-left text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-4 py-2.5">
                                                Status
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Workflow
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Trigger
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Entity
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Summary
                                            </th>
                                            <th className="px-4 py-2.5">
                                                Executed
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)] text-[14px]">
                                        {runs.map((run) => {
                                            const statusCfg =
                                                RUN_STATUS_CONFIG[run.status] ??
                                                RUN_STATUS_CONFIG.success;
                                            const trigger = getTriggerMeta(
                                                run.trigger_event,
                                            );
                                            return (
                                                <tr
                                                    key={run.id}
                                                    className="hover:bg-[var(--crm-surface-muted)]/60"
                                                >
                                                    <td className="whitespace-nowrap px-4 py-2.5">
                                                        <Badge
                                                            variant={
                                                                statusCfg.variant
                                                            }
                                                            dot
                                                        >
                                                            {statusCfg.label}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-2.5 font-medium text-[var(--crm-text)]">
                                                        {run.automation?.name ??
                                                            `Rule #${run.automation_id}`}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5">
                                                        <Badge
                                                            variant={
                                                                trigger.badge
                                                            }
                                                        >
                                                            {run.trigger_event}
                                                        </Badge>
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[var(--crm-text-muted)]">
                                                        {run.entity_type
                                                            ? `${run.entity_type} #${run.entity_id ?? '—'}`
                                                            : '—'}
                                                    </td>
                                                    <td className="max-w-md px-4 py-2.5 text-xs text-[var(--crm-text)]">
                                                        {run.summary || '—'}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[var(--crm-text-muted)]">
                                                        {formatDateTime(
                                                            run.executed_at,
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Rule Builder Modal */}
            <Modal
                open={builderOpen}
                onClose={() => setBuilderOpen(false)}
                title={
                    editingAutomation
                        ? `Edit Workflow: ${editingAutomation.name}`
                        : 'Create Workflow Automation'
                }
                subtitle="Configure a trigger event, optional filter conditions, and one or more automated actions."
                maxWidth="2xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setBuilderOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="automation-builder-form"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting
                                ? 'Saving...'
                                : editingAutomation
                                  ? 'Save Changes'
                                  : 'Create Workflow'}
                        </button>
                    </>
                }
            >
                <form
                    id="automation-builder-form"
                    onSubmit={handleSubmitBuilder}
                    className="space-y-5"
                >
                    {Object.keys(formErrors).length > 0 && (
                        <div className="flex items-start gap-2 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] p-3 text-xs text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <div>
                                {Object.values(formErrors).map((msg, idx) => (
                                    <div key={idx}>{msg}</div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Basic Details */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Workflow Name *
                            </label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Enterprise Deal Won → Onboarding"
                                className={inputCls}
                            />
                        </div>

                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Description
                            </label>
                            <input
                                type="text"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Optional summary of what this rule automates"
                                className={inputCls}
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Trigger Event *
                            </label>
                            <select
                                value={triggerEvent}
                                onChange={(e) =>
                                    setTriggerEvent(
                                        e.target
                                            .value as AutomationTriggerEvent,
                                    )
                                }
                                className={inputCls}
                            >
                                {TRIGGER_OPTIONS.map((t) => (
                                    <option key={t.value} value={t.value}>
                                        {t.label} ({t.value})
                                    </option>
                                ))}
                            </select>
                            <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                {getTriggerMeta(triggerEvent).description}
                            </p>
                        </div>

                        <div className="flex items-center pt-5">
                            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={active}
                                    onChange={(e) =>
                                        setActive(e.target.checked)
                                    }
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                />
                                Enable workflow immediately
                            </label>
                        </div>
                    </div>

                    {/* Conditions */}
                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Filter Conditions (Optional)
                        </h4>
                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                            Leave blank to run on every matching event.
                        </p>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                    Min Deal / Invoice Value ($)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="100"
                                    value={conditions.min_value ?? ''}
                                    onChange={(e) =>
                                        setConditions((c) => ({
                                            ...c,
                                            min_value: e.target.value,
                                        }))
                                    }
                                    placeholder="e.g. 10000"
                                    className={inputCls}
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                    Deal Stage
                                </label>
                                <select
                                    value={conditions.stage ?? ''}
                                    onChange={(e) =>
                                        setConditions((c) => ({
                                            ...c,
                                            stage: e.target.value,
                                        }))
                                    }
                                    className={inputCls}
                                >
                                    <option value="">Any stage</option>
                                    <option value="lead">Lead</option>
                                    <option value="qualified">Qualified</option>
                                    <option value="proposal">Proposal</option>
                                    <option value="negotiation">
                                        Negotiation
                                    </option>
                                    <option value="won">Won</option>
                                    <option value="lost">Lost</option>
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                    Contact Lead Status
                                </label>
                                <select
                                    value={conditions.lead_status ?? ''}
                                    onChange={(e) =>
                                        setConditions((c) => ({
                                            ...c,
                                            lead_status: e.target.value,
                                        }))
                                    }
                                    className={inputCls}
                                >
                                    <option value="">Any lead status</option>
                                    <option value="new">New</option>
                                    <option value="contacted">Contacted</option>
                                    <option value="qualified">Qualified</option>
                                    <option value="customer">Customer</option>
                                    <option value="churned">Churned</option>
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                    Priority
                                </label>
                                <select
                                    value={conditions.priority ?? ''}
                                    onChange={(e) =>
                                        setConditions((c) => ({
                                            ...c,
                                            priority: e.target.value,
                                        }))
                                    }
                                    className={inputCls}
                                >
                                    <option value="">Any priority</option>
                                    <option value="low">Low</option>
                                    <option value="medium">Medium</option>
                                    <option value="high">High</option>
                                    <option value="urgent">Urgent</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Multi-Action Builder */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Actions ({actions.length})
                                </h4>
                                <p className="text-[11px] text-[var(--crm-text-muted)]">
                                    Placeholders supported:{' '}
                                    <code className="text-[var(--crm-accent)]">
                                        {'{{title}}'}
                                    </code>
                                    ,{' '}
                                    <code className="text-[var(--crm-accent)]">
                                        {'{{name}}'}
                                    </code>
                                    ,{' '}
                                    <code className="text-[var(--crm-accent)]">
                                        {'{{value}}'}
                                    </code>
                                    ,{' '}
                                    <code className="text-[var(--crm-accent)]">
                                        {'{{stage}}'}
                                    </code>
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() =>
                                    setActions((prev) => [
                                        ...prev,
                                        defaultAction('send_notification'),
                                    ])
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add Action
                            </button>
                        </div>

                        <div className="space-y-3">
                            {actions.map((action, index) => (
                                <div
                                    key={index}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3.5"
                                >
                                    <div className="mb-3 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--crm-primary)] text-[11px] font-semibold text-[var(--crm-primary-fg)]">
                                                {index + 1}
                                            </span>
                                            <select
                                                value={action.type}
                                                onChange={(e) =>
                                                    changeActionTypeAt(
                                                        index,
                                                        e.target
                                                            .value as AutomationActionType,
                                                    )
                                                }
                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            >
                                                {ACTION_OPTIONS.map((opt) => (
                                                    <option
                                                        key={opt.value}
                                                        value={opt.value}
                                                    >
                                                        {opt.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {actions.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    removeActionAt(index)
                                                }
                                                className="rounded-lg p-1 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                                aria-label="Remove action"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    {action.type === 'create_task' && (
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div className="sm:col-span-2">
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Task Title
                                                </label>
                                                <input
                                                    type="text"
                                                    value={action.title ?? ''}
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            title: e.target
                                                                .value,
                                                        })
                                                    }
                                                    placeholder="Kickoff onboarding for {{title}}"
                                                    className={inputCls}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Project (optional)
                                                </label>
                                                <select
                                                    value={
                                                        action.project_id ?? ''
                                                    }
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            project_id:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="">
                                                        Auto-match deal/first
                                                        project
                                                    </option>
                                                    {projects.map((p) => (
                                                        <option
                                                            key={p.id}
                                                            value={p.id}
                                                        >
                                                            {p.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Assignee (optional)
                                                </label>
                                                <select
                                                    value={
                                                        action.assignee_id ?? ''
                                                    }
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            assignee_id:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="">
                                                        Event owner
                                                    </option>
                                                    {members.map((m) => (
                                                        <option
                                                            key={m.id}
                                                            value={m.id}
                                                        >
                                                            {m.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Priority
                                                </label>
                                                <select
                                                    value={
                                                        action.priority ??
                                                        'medium'
                                                    }
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            priority: e.target
                                                                .value as AutomationAction['priority'],
                                                        })
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="low">
                                                        Low
                                                    </option>
                                                    <option value="medium">
                                                        Medium
                                                    </option>
                                                    <option value="high">
                                                        High
                                                    </option>
                                                    <option value="urgent">
                                                        Urgent
                                                    </option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Due in (days)
                                                </label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={
                                                        action.due_days ?? 2
                                                    }
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            due_days:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className={inputCls}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {action.type === 'send_notification' && (
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Recipient Group
                                                </label>
                                                <select
                                                    value={
                                                        action.target ?? 'owner'
                                                    }
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            target: e.target
                                                                .value as
                                                                | 'owner'
                                                                | 'admins',
                                                        })
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="owner">
                                                        Record Owner
                                                    </option>
                                                    <option value="admins">
                                                        Owners & Admins
                                                    </option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Specific User (optional)
                                                </label>
                                                <select
                                                    value={action.user_id ?? ''}
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            user_id:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="">
                                                        Use group target
                                                    </option>
                                                    {members.map((m) => (
                                                        <option
                                                            key={m.id}
                                                            value={m.id}
                                                        >
                                                            {m.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="sm:col-span-2">
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Notification Title
                                                </label>
                                                <input
                                                    type="text"
                                                    value={action.title ?? ''}
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            title: e.target
                                                                .value,
                                                        })
                                                    }
                                                    placeholder="Deal won: {{title}}"
                                                    className={inputCls}
                                                />
                                            </div>
                                            <div className="sm:col-span-2">
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Message Body
                                                </label>
                                                <input
                                                    type="text"
                                                    value={action.body ?? ''}
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            body: e.target
                                                                .value,
                                                        })
                                                    }
                                                    placeholder="Optional context shown in notification bell"
                                                    className={inputCls}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {action.type === 'update_lead_score' && (
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Score Adjustment (+/-)
                                                </label>
                                                <input
                                                    type="number"
                                                    min="-100"
                                                    max="100"
                                                    value={
                                                        action.score_delta ?? 15
                                                    }
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            score_delta:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className={inputCls}
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Set Lead Status (optional)
                                                </label>
                                                <select
                                                    value={
                                                        action.lead_status ?? ''
                                                    }
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            lead_status: e
                                                                .target
                                                                .value as AutomationAction['lead_status'],
                                                        })
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="">
                                                        Keep unchanged
                                                    </option>
                                                    <option value="new">
                                                        New
                                                    </option>
                                                    <option value="contacted">
                                                        Contacted
                                                    </option>
                                                    <option value="qualified">
                                                        Qualified
                                                    </option>
                                                    <option value="customer">
                                                        Customer
                                                    </option>
                                                    <option value="churned">
                                                        Churned
                                                    </option>
                                                </select>
                                            </div>
                                        </div>
                                    )}

                                    {action.type === 'create_activity' && (
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Activity Type
                                                </label>
                                                <select
                                                    value={
                                                        action.activity_type ??
                                                        'note'
                                                    }
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            activity_type: e
                                                                .target
                                                                .value as AutomationAction['activity_type'],
                                                        })
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="note">
                                                        Note
                                                    </option>
                                                    <option value="call">
                                                        Call
                                                    </option>
                                                    <option value="email">
                                                        Email
                                                    </option>
                                                    <option value="meeting">
                                                        Meeting
                                                    </option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Subject
                                                </label>
                                                <input
                                                    type="text"
                                                    value={action.subject ?? ''}
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            subject:
                                                                e.target.value,
                                                        })
                                                    }
                                                    placeholder="Automated activity for {{title}}"
                                                    className={inputCls}
                                                />
                                            </div>
                                            <div className="sm:col-span-2">
                                                <label className="mb-1 block text-xs text-[var(--crm-text-muted)]">
                                                    Notes / Body
                                                </label>
                                                <input
                                                    type="text"
                                                    value={action.body ?? ''}
                                                    onChange={(e) =>
                                                        updateActionAt(index, {
                                                            body: e.target
                                                                .value,
                                                        })
                                                    }
                                                    placeholder="Details recorded on entity timeline"
                                                    className={inputCls}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Run History Slide-over Drawer */}
            {historyDrawerAutomation && (
                <div className="fixed inset-0 z-50 flex justify-end">
                    <div
                        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
                        onClick={() => setHistoryDrawerAutomation(null)}
                    />
                    <div className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl">
                        <div className="flex items-start justify-between border-b border-[var(--crm-border)] px-6 py-4">
                            <div>
                                <h3 className="text-base font-semibold text-[var(--crm-text)]">
                                    Run History
                                </h3>
                                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                    {historyDrawerAutomation.name} ·{' '}
                                    {historyDrawerAutomation.runs_count} total
                                    runs
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setHistoryDrawerAutomation(null)}
                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                aria-label="Close drawer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="flex-1 space-y-3 overflow-y-auto p-6">
                            {drawerRuns.length === 0 ? (
                                <div className="rounded-lg border border-dashed border-[var(--crm-border-strong)] p-8 text-center text-sm text-[var(--crm-text-muted)]">
                                    No runs recorded for this workflow yet.
                                </div>
                            ) : (
                                drawerRuns.map((run: AutomationRun) => {
                                    const cfg =
                                        RUN_STATUS_CONFIG[run.status] ??
                                        RUN_STATUS_CONFIG.success;
                                    return (
                                        <div
                                            key={run.id}
                                            className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <Badge
                                                    variant={cfg.variant}
                                                    dot
                                                >
                                                    {cfg.label}
                                                </Badge>
                                                <span className="text-xs text-[var(--crm-text-muted)]">
                                                    {formatDateTime(
                                                        run.executed_at,
                                                    )}
                                                </span>
                                            </div>
                                            <p className="mt-2 text-xs leading-relaxed text-[var(--crm-text)]">
                                                {run.summary || 'No summary'}
                                            </p>
                                            {run.entity_type && (
                                                <div className="mt-2 text-[11px] text-[var(--crm-text-muted)]">
                                                    Target: {run.entity_type} #
                                                    {run.entity_id ?? '—'}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
