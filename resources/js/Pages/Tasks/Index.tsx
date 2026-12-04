import React, { useEffect, useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Archive,
    Calendar,
    CheckCircle2,
    CheckSquare,
    ChevronDown,
    ChevronRight,
    Clock,
    Inbox,
    Layers,
    Search,
    User as UserIcon,
    X,
} from 'lucide-react';
import { Badge, PriorityBadge } from '@/Components/Badge';
import AppLayout from '@/Layouts/AppLayout';
import type { PageProps, PriorityLevel, Project, Task, TaskStatus, User } from '@/types';

interface TasksIndexProps {
    tasks: Task[] | { data: Task[] };
    projects: Project[];
    members: User[];
    filters?: {
        assignee_id?: string | number | null;
        project_id?: string | number | null;
        status?: string | null;
        priority?: string | null;
        search?: string | null;
        mine?: boolean;
    };
}

type DensityMode = 'compact' | 'comfortable' | 'detailed';
type GroupKey = 'overdue' | 'due_today' | 'upcoming' | 'backlog' | 'done';

const DENSITY_STORAGE_KEY = 'modrix_tasks_density_mode';
const COLLAPSED_STORAGE_KEY = 'modrix_tasks_collapsed_groups';

const STATUS_OPTIONS: {
    value: TaskStatus;
    label: string;
    pillClass: string;
    dotClass: string;
}[] = [
    {
        value: 'backlog',
        label: 'Backlog',
        pillClass:
            'border-[#DCDCDC] bg-[#EBEBEB] text-[#4A4A4A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
        dotClass: 'bg-slate-500',
    },
    {
        value: 'todo',
        label: 'To Do',
        pillClass:
            'border-[#C7DAFC] bg-[#E8F0FE] text-[#1E40AF] dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300',
        dotClass: 'bg-blue-600',
    },
    {
        value: 'in_progress',
        label: 'In Progress',
        pillClass:
            'border-[#E2C7FE] bg-[#F3E8FF] text-[#6B21A8] dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300',
        dotClass: 'bg-purple-600',
    },
    {
        value: 'review',
        label: 'Review',
        pillClass:
            'border-[#FDBA74] bg-[#FFF1D0] text-[#9A3412] dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
        dotClass: 'bg-orange-500',
    },
    {
        value: 'done',
        label: 'Done',
        pillClass:
            'border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
        dotClass: 'bg-emerald-600',
    },
];

const STATUS_STYLE_MAP: Record<TaskStatus, (typeof STATUS_OPTIONS)[number]> = STATUS_OPTIONS.reduce(
    (acc, item) => {
        acc[item.value] = item;
        return acc;
    },
    {} as Record<TaskStatus, (typeof STATUS_OPTIONS)[number]>,
);

const PRIORITY_OPTIONS: { value: PriorityLevel; label: string }[] = [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'urgent', label: 'Urgent' },
];

const PROJECT_COLORS = [
    '#2563EB', // Blue
    '#16A34A', // Green
    '#7C3AED', // Purple
    '#EA580C', // Orange
    '#0D9488', // Teal
    '#DB2777', // Pink
    '#4F46E5', // Indigo
    '#CA8A04', // Amber
];

function getProjectColor(projectId?: number | null): string {
    if (!projectId) return '#64748B';
    return PROJECT_COLORS[Math.abs(projectId) % PROJECT_COLORS.length];
}

const GROUP_CONFIG: {
    key: GroupKey;
    label: string;
    emptyText: string;
    accent: string;
    valueAccent: string;
    headerBg: string;
    icon: React.ComponentType<{ className?: string }>;
}[] = [
    {
        key: 'overdue',
        label: 'Overdue',
        emptyText: 'No overdue tasks',
        accent: 'text-[#8E1F0B] dark:text-rose-400',
        valueAccent: 'text-[#8E1F0B] dark:text-rose-300',
        headerBg: 'bg-rose-50/90 dark:bg-rose-950/30',
        icon: AlertTriangle,
    },
    {
        key: 'due_today',
        label: 'Due Today',
        emptyText: 'Nothing due today',
        accent: 'text-[#66460D] dark:text-amber-400',
        valueAccent: 'text-[#66460D] dark:text-amber-300',
        headerBg: 'bg-amber-50/90 dark:bg-amber-950/30',
        icon: Clock,
    },
    {
        key: 'upcoming',
        label: 'Upcoming',
        emptyText: 'No upcoming tasks',
        accent: 'text-[#102D84] dark:text-indigo-400',
        valueAccent: 'text-[var(--crm-text)]',
        headerBg: 'bg-[var(--crm-surface-muted)]/95',
        icon: Calendar,
    },
    {
        key: 'backlog',
        label: 'Backlog',
        emptyText: 'Backlog is empty',
        accent: 'text-[var(--crm-text-muted)]',
        valueAccent: 'text-[var(--crm-text)]',
        headerBg: 'bg-[var(--crm-surface-muted)]/95',
        icon: Layers,
    },
    {
        key: 'done',
        label: 'Done',
        emptyText: 'No completed tasks matching filters',
        accent: 'text-[#0C5132] dark:text-emerald-400',
        valueAccent: 'text-[#0C5132] dark:text-emerald-300',
        headerBg: 'bg-emerald-50/80 dark:bg-emerald-950/25',
        icon: CheckCircle2,
    },
];

function formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return 'No due date';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function initials(name?: string | null): string {
    if (!name) return '?';
    return name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

export default function TasksIndex({
    tasks: rawTasks,
    projects = [],
    members = [],
    filters,
}: TasksIndexProps) {
    const { auth, currentRole } = usePage<PageProps>().props;
    const canEdit = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters?.search || '');
    const [assigneeFilter, setAssigneeFilter] = useState<string>(
        filters?.assignee_id
            ? String(filters.assignee_id)
            : filters?.mine && auth.user?.id
              ? String(auth.user.id)
              : 'all',
    );
    const [projectFilter, setProjectFilter] = useState<string>(
        filters?.project_id ? String(filters.project_id) : 'all',
    );
    const [statusFilter, setStatusFilter] = useState<string>(filters?.status || 'all');
    const [priorityFilter, setPriorityFilter] = useState<string>(filters?.priority || 'all');

    useEffect(() => {
        setSearch(filters?.search || '');
        setAssigneeFilter(
            filters?.assignee_id
                ? String(filters.assignee_id)
                : filters?.mine && auth.user?.id
                  ? String(auth.user.id)
                  : 'all',
        );
        setProjectFilter(filters?.project_id ? String(filters.project_id) : 'all');
        setStatusFilter(filters?.status || 'all');
        setPriorityFilter(filters?.priority || 'all');
    }, [
        filters?.search,
        filters?.assignee_id,
        filters?.mine,
        filters?.project_id,
        filters?.status,
        filters?.priority,
        auth.user?.id,
    ]);

    const [density, setDensity] = useState<DensityMode>(() => {
        if (typeof window === 'undefined') return 'comfortable';
        const saved = window.localStorage.getItem(DENSITY_STORAGE_KEY);
        return saved === 'compact' || saved === 'comfortable' || saved === 'detailed'
            ? saved
            : 'comfortable';
    });

    const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
        if (typeof window === 'undefined') return { done: true };
        try {
            const raw = window.localStorage.getItem(COLLAPSED_STORAGE_KEY);
            return raw ? (JSON.parse(raw) as Record<string, boolean>) : { done: true };
        } catch {
            return { done: true };
        }
    });

    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkBusy, setBulkBusy] = useState(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
        }
    }, [density]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(collapsedGroups));
        }
    }, [collapsedGroups]);

    const toggleGroupCollapse = (key: GroupKey) => {
        setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const tasksList = useMemo<Task[]>(() => {
        const list = Array.isArray(rawTasks) ? rawTasks : (rawTasks?.data ?? []);
        if (assigneeFilter !== 'all') {
            return list;
        }
        return list.filter((t) => !t.parent_task_id);
    }, [rawTasks, assigneeFilter]);

    const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

    const filteredTasks = useMemo(() => {
        const q = search.trim().toLowerCase();
        return tasksList.filter((task) => {
            if (assigneeFilter !== 'all') {
                if (assigneeFilter === 'unassigned') {
                    if (task.assignee_id !== null) return false;
                } else if (String(task.assignee_id) !== assigneeFilter) {
                    return false;
                }
            }
            if (projectFilter !== 'all' && String(task.project_id) !== projectFilter) {
                return false;
            }
            if (statusFilter !== 'all' && task.status !== statusFilter) {
                return false;
            }
            if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
                return false;
            }
            if (q) {
                const hay = [
                    task.title,
                    task.description ?? '',
                    task.project?.name ?? '',
                    task.milestone?.title ?? '',
                    task.assignee?.name ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [tasksList, assigneeFilter, projectFilter, statusFilter, priorityFilter, search]);

    const grouped = useMemo<Record<GroupKey, Task[]>>(() => {
        const buckets: Record<GroupKey, Task[]> = {
            overdue: [],
            due_today: [],
            upcoming: [],
            backlog: [],
            done: [],
        };

        for (const task of filteredTasks) {
            if (task.status === 'done') {
                buckets.done.push(task);
                continue;
            }

            const due = task.due_date ? task.due_date.slice(0, 10) : null;
            if (due && due < todayStr) {
                buckets.overdue.push(task);
            } else if (due && due === todayStr) {
                buckets.due_today.push(task);
            } else if (task.status === 'backlog') {
                buckets.backlog.push(task);
            } else {
                buckets.upcoming.push(task);
            }
        }

        return buckets;
    }, [filteredTasks, todayStr]);

    const handleStatusChange = (taskId: number, status: TaskStatus) => {
        if (!canEdit) return;
        router.patch(`/tasks/${taskId}/status`, { status }, { preserveScroll: true });
    };

    const toggleSelectTask = (taskId: number) => {
        setSelectedIds((prev) =>
            prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
        );
    };

    const toggleSelectGroup = (groupTasks: Task[]) => {
        const ids = groupTasks.map((t) => t.id);
        const allSelected = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
        if (allSelected) {
            setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
        } else {
            setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
        }
    };

    const runBulkAction = (payload: {
        action: 'assign' | 'status' | 'priority' | 'archive';
        assignee_id?: number | null;
        status?: TaskStatus;
        priority?: PriorityLevel;
    }) => {
        if (!canEdit || selectedIds.length === 0 || bulkBusy) return;
        setBulkBusy(true);
        router.post(
            '/tasks/bulk',
            {
                task_ids: selectedIds,
                ...payload,
            },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => setBulkBusy(false),
            },
        );
    };

    const myUserId = auth.user?.id ? String(auth.user.id) : null;

    return (
        <AppLayout
            title="My Tasks"
            subtitle="High-volume task inbox grouped by urgency, project color, and workflow status."
            headerIcon={<CheckSquare className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                myUserId ? (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() =>
                                setAssigneeFilter(
                                    assigneeFilter === myUserId ? 'all' : myUserId,
                                )
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition ${
                                assigneeFilter === myUserId
                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                            }`}
                        >
                            <UserIcon className="h-3.5 w-3.5" />
                            {assigneeFilter === myUserId
                                ? 'Showing: Assigned to Me'
                                : 'Filter: Assigned to Me'}
                        </button>
                    </div>
                ) : undefined
            }
        >
            <div className="space-y-3">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
                    {GROUP_CONFIG.map((g) => {
                        const Icon = g.icon;
                        return (
                            <div key={g.key} className="px-4 py-2.5">
                                <div className="flex items-center justify-between text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    <span>{g.label}</span>
                                    <Icon className={`h-3.5 w-3.5 ${g.accent}`} />
                                </div>
                                <p className={`mt-0.5 text-[18px] font-bold tabular-nums ${g.valueAccent}`}>
                                    {grouped[g.key].length}
                                </p>
                            </div>
                        );
                    })}
                </div>

                {/* Filters & Density Bar */}
                <div className="polaris-card flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search tasks, phases, projects..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>

                        <select
                            value={projectFilter}
                            onChange={(e) => setProjectFilter(e.target.value)}
                            aria-label="Filter by project"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        >
                            <option value="all">All Projects</option>
                            {projects.map((p) => (
                                <option key={p.id} value={String(p.id)}>
                                    {p.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={assigneeFilter}
                            onChange={(e) => setAssigneeFilter(e.target.value)}
                            aria-label="Filter by assignee"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        >
                            <option value="all">All Assignees</option>
                            <option value="unassigned">Unassigned</option>
                            {members.map((m) => (
                                <option key={m.id} value={String(m.id)}>
                                    {m.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            aria-label="Filter by status"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        >
                            <option value="all">All Statuses</option>
                            {STATUS_OPTIONS.map((s) => (
                                <option key={s.value} value={s.value}>
                                    {s.label}
                                </option>
                            ))}
                        </select>

                        <select
                            value={priorityFilter}
                            onChange={(e) => setPriorityFilter(e.target.value)}
                            aria-label="Filter by priority"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        >
                            <option value="all">All Priorities</option>
                            {PRIORITY_OPTIONS.map((p) => (
                                <option key={p.value} value={p.value}>
                                    {p.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Density Modes */}
                    <div className="inline-flex shrink-0 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                        {(['compact', 'comfortable', 'detailed'] as DensityMode[]).map((mode) => (
                            <button
                                key={mode}
                                type="button"
                                onClick={() => setDensity(mode)}
                                className={`rounded-md px-2.5 py-1 text-[12px] font-medium capitalize transition ${
                                    density === mode
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                {mode}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Bulk Action Toolbar */}
                {canEdit && selectedIds.length > 0 && (
                    <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#102D84]/30 bg-[#102D84] px-3.5 py-2 text-white shadow-md">
                        <div className="flex items-center gap-2 text-[13px] font-semibold">
                            <span>{selectedIds.length} selected</span>
                            <button
                                type="button"
                                onClick={() => setSelectedIds([])}
                                className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-medium hover:bg-white/25"
                            >
                                <X className="h-3 w-3" />
                                Clear
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                defaultValue=""
                                disabled={bulkBusy}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    if (!val) return;
                                    runBulkAction({
                                        action: 'assign',
                                        assignee_id: val === 'unassigned' ? null : Number(val),
                                    });
                                    e.target.value = '';
                                }}
                                aria-label="Bulk assign"
                                className="rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-[12px] font-medium text-white focus:outline-none"
                            >
                                <option value="" className="text-slate-900">
                                    Assign to...
                                </option>
                                <option value="unassigned" className="text-slate-900">
                                    Unassigned
                                </option>
                                {members.map((m) => (
                                    <option key={m.id} value={String(m.id)} className="text-slate-900">
                                        {m.name}
                                    </option>
                                ))}
                            </select>

                            <select
                                defaultValue=""
                                disabled={bulkBusy}
                                onChange={(e) => {
                                    const val = e.target.value as TaskStatus | '';
                                    if (!val) return;
                                    runBulkAction({ action: 'status', status: val });
                                    e.target.value = '';
                                }}
                                aria-label="Bulk change status"
                                className="rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-[12px] font-medium text-white focus:outline-none"
                            >
                                <option value="" className="text-slate-900">
                                    Change Status...
                                </option>
                                {STATUS_OPTIONS.map((s) => (
                                    <option key={s.value} value={s.value} className="text-slate-900">
                                        {s.label}
                                    </option>
                                ))}
                            </select>

                            <select
                                defaultValue=""
                                disabled={bulkBusy}
                                onChange={(e) => {
                                    const val = e.target.value as PriorityLevel | '';
                                    if (!val) return;
                                    runBulkAction({ action: 'priority', priority: val });
                                    e.target.value = '';
                                }}
                                aria-label="Bulk change priority"
                                className="rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-[12px] font-medium text-white focus:outline-none"
                            >
                                <option value="" className="text-slate-900">
                                    Change Priority...
                                </option>
                                {PRIORITY_OPTIONS.map((p) => (
                                    <option key={p.value} value={p.value} className="text-slate-900">
                                        {p.label}
                                    </option>
                                ))}
                            </select>

                            <button
                                type="button"
                                disabled={bulkBusy}
                                onClick={() => runBulkAction({ action: 'archive' })}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1 text-[12px] font-semibold text-white transition hover:bg-white/25 disabled:opacity-50"
                            >
                                <Archive className="h-3.5 w-3.5" />
                                Archive
                            </button>
                        </div>
                    </div>
                )}

                {/* Grouped Task Sections */}
                {filteredTasks.length === 0 ? (
                    <div className="polaris-card border-dashed px-6 py-12 text-center">
                        <Inbox className="mx-auto h-8 w-8 text-[var(--crm-text-muted)] opacity-60" />
                        <h3 className="mt-2.5 text-[14px] font-semibold text-[var(--crm-text)]">
                            No tasks match your filters
                        </h3>
                        <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                            Try clearing a filter or visit Projects to create new tasks.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {GROUP_CONFIG.map((group) => {
                            const groupTasks = grouped[group.key];
                            if (groupTasks.length === 0) return null;

                            const Icon = group.icon;
                            const isCollapsed = Boolean(collapsedGroups[group.key]);
                            const allGroupSelected =
                                groupTasks.length > 0 &&
                                groupTasks.every((t) => selectedIds.includes(t.id));

                            const inProgressCount = groupTasks.filter(
                                (t) => t.status === 'in_progress',
                            ).length;
                            const todoCount = groupTasks.filter((t) => t.status === 'todo').length;
                            const reviewCount = groupTasks.filter(
                                (t) => t.status === 'review',
                            ).length;
                            const activePct = Math.round(
                                ((inProgressCount + reviewCount) / groupTasks.length) * 100,
                            );

                            return (
                                <section
                                    key={group.key}
                                    className="polaris-card overflow-x-clip"
                                >
                                    {/* Sticky Collapsible Section Header */}
                                    <div
                                        className={`sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] px-3.5 py-2 backdrop-blur-sm ${group.headerBg} ${
                                            isCollapsed ? 'rounded-[var(--crm-radius)] border-b-0' : 'rounded-t-[var(--crm-radius)]'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            {canEdit && (
                                                <input
                                                    type="checkbox"
                                                    checked={allGroupSelected}
                                                    onChange={() => toggleSelectGroup(groupTasks)}
                                                    aria-label={`Select all in ${group.label}`}
                                                    className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] text-[#102D84] focus:ring-[#102D84]"
                                                />
                                            )}

                                            <button
                                                type="button"
                                                onClick={() => toggleGroupCollapse(group.key)}
                                                className="flex items-center gap-1.5 text-left"
                                            >
                                                {isCollapsed ? (
                                                    <ChevronRight className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                                ) : (
                                                    <ChevronDown className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                                )}
                                                <Icon className={`h-3.5 w-3.5 ${group.accent}`} />
                                                <h2 className="text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text)]">
                                                    {group.label} ({groupTasks.length})
                                                </h2>
                                            </button>
                                        </div>

                                        {/* Section Summary Metrics + Progress Visualization */}
                                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                            <div className="flex items-center gap-2">
                                                {inProgressCount > 0 && (
                                                    <span className="text-[#6B21A8] dark:text-violet-300">
                                                        {inProgressCount} In Progress
                                                    </span>
                                                )}
                                                {todoCount > 0 && (
                                                    <span className="text-[#1E40AF] dark:text-sky-300">
                                                        {todoCount} To Do
                                                    </span>
                                                )}
                                                {reviewCount > 0 && (
                                                    <span className="text-[#9A3412] dark:text-amber-300">
                                                        {reviewCount} Review
                                                    </span>
                                                )}
                                            </div>
                                            {group.key !== 'done' && (
                                                <div
                                                    className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-black/10 sm:block dark:bg-white/10"
                                                    title={`${activePct}% active or in review`}
                                                >
                                                    <div
                                                        className="h-full rounded-full bg-[#102D84] dark:bg-blue-400"
                                                        style={{ width: `${activePct}%` }}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Task Rows */}
                                    {!isCollapsed && (
                                        <div className="divide-y divide-[var(--crm-border)]">
                                            {groupTasks.map((task) => {
                                                const subtasksCount = task.subtasks?.length ?? 0;
                                                const subtasksDone =
                                                    task.subtasks?.filter((s) => s.status === 'done')
                                                        .length ?? 0;
                                                const projectColor = getProjectColor(
                                                    task.project_id,
                                                );
                                                const statusCfg = STATUS_STYLE_MAP[task.status];
                                                const isSelected = selectedIds.includes(task.id);
                                                const rowPadding =
                                                    density === 'compact'
                                                        ? 'px-3 py-1.5'
                                                        : density === 'comfortable'
                                                          ? 'px-3.5 py-2'
                                                          : 'px-4 py-2.5';

                                                return (
                                                    <div
                                                        key={task.id}
                                                        className={`flex flex-col gap-2 transition hover:bg-[var(--crm-surface-muted)]/70 md:flex-row md:items-center md:justify-between ${rowPadding} ${
                                                            isSelected
                                                                ? 'bg-[#102D84]/5 dark:bg-[#102D84]/20'
                                                                : ''
                                                        }`}
                                                    >
                                                        {/* Left: Checkbox + Title + Priority + Metadata */}
                                                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                                            {canEdit && (
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isSelected}
                                                                    onChange={() =>
                                                                        toggleSelectTask(task.id)
                                                                    }
                                                                    aria-label={`Select ${task.title}`}
                                                                    className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-[var(--crm-border-strong)] text-[#102D84] focus:ring-[#102D84]"
                                                                />
                                                            )}

                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <Link
                                                                        href={`/projects/${task.project_id}`}
                                                                        className={`text-[14.5px] font-semibold leading-snug transition hover:text-[var(--crm-accent)] ${
                                                                            task.status === 'done'
                                                                                ? 'text-[var(--crm-text-muted)] line-through'
                                                                                : 'text-[var(--crm-text)]'
                                                                        }`}
                                                                    >
                                                                        {task.title}
                                                                    </Link>
                                                                    <PriorityBadge
                                                                        priority={task.priority}
                                                                    />
                                                                    {density === 'detailed' &&
                                                                        subtasksCount > 0 && (
                                                                            <Badge variant="neutral">
                                                                                <CheckSquare className="h-3 w-3" />
                                                                                {subtasksDone}/
                                                                                {subtasksCount}
                                                                            </Badge>
                                                                        )}
                                                                </div>

                                                                {/* Project & Phase Metadata */}
                                                                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--crm-text-muted)]">
                                                                    {task.project && (
                                                                        <Link
                                                                            href={`/projects/${task.project.id}`}
                                                                            className="inline-flex items-center gap-1.5 font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)] hover:underline"
                                                                        >
                                                                            <span
                                                                                className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]"
                                                                                style={{
                                                                                    backgroundColor:
                                                                                        projectColor,
                                                                                }}
                                                                            />
                                                                            <span className="truncate max-w-[220px]">
                                                                                {task.project.name}
                                                                            </span>
                                                                        </Link>
                                                                    )}

                                                                    {density === 'detailed' &&
                                                                        task.milestone && (
                                                                            <span className="hidden truncate sm:inline">
                                                                                {task.milestone.title}
                                                                            </span>
                                                                        )}

                                                                    {density !== 'compact' && (
                                                                        <span
                                                                            className={`inline-flex items-center gap-1 ${
                                                                                group.key ===
                                                                                'overdue'
                                                                                    ? 'font-semibold text-[#8E1F0B] dark:text-rose-400'
                                                                                    : group.key ===
                                                                                        'due_today'
                                                                                      ? 'font-semibold text-[#66460D] dark:text-amber-300'
                                                                                      : 'text-[var(--crm-text-muted)]'
                                                                            }`}
                                                                        >
                                                                            <Calendar className="h-3 w-3" />
                                                                            {formatDate(
                                                                                task.due_date,
                                                                            )}
                                                                        </span>
                                                                    )}

                                                                    {density === 'detailed' && (
                                                                        <span className="hidden tabular-nums sm:inline">
                                                                            {Number(
                                                                                task.logged_hours ||
                                                                                    0,
                                                                            ).toFixed(1)}{' '}
                                                                            /{' '}
                                                                            {Number(
                                                                                task.estimated_hours ||
                                                                                    0,
                                                                            ).toFixed(1)}
                                                                            h
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Right: Compact Assignee Avatar + Status */}
                                                        <div className="flex shrink-0 items-center justify-end gap-2.5 pl-6 md:pl-0">
                                                            {density !== 'compact' &&
                                                                (task.assignee ? (
                                                                    <div
                                                                        className="group/avatar relative flex items-center"
                                                                        title={`${task.assignee.name}${
                                                                            task.assignee.title
                                                                                ? ` · ${task.assignee.title}`
                                                                                : ''
                                                                        }`}
                                                                    >
                                                                        <span
                                                                            className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ring-2 ring-[var(--crm-surface)]"
                                                                            style={{
                                                                                backgroundColor:
                                                                                    task.assignee
                                                                                        .avatar_color ||
                                                                                    '#6366f1',
                                                                            }}
                                                                        >
                                                                            {initials(
                                                                                task.assignee.name,
                                                                            )}
                                                                        </span>
                                                                        <div className="pointer-events-none absolute bottom-full right-0 z-20 mb-1.5 hidden whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white shadow-md group-hover/avatar:block dark:bg-slate-700">
                                                                            {task.assignee.name}
                                                                            {task.assignee.title
                                                                                ? ` — ${task.assignee.title}`
                                                                                : ''}
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <span
                                                                        className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-[var(--crm-border-strong)] text-[10px] font-medium text-[var(--crm-text-muted)]"
                                                                        title="Unassigned"
                                                                    >
                                                                        —
                                                                    </span>
                                                                ))}

                                                            {canEdit ? (
                                                                <select
                                                                    value={task.status}
                                                                    onChange={(e) =>
                                                                        handleStatusChange(
                                                                            task.id,
                                                                            e.target
                                                                                .value as TaskStatus,
                                                                        )
                                                                    }
                                                                    aria-label={`Change status for ${task.title}`}
                                                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-[#102D84]/30 ${statusCfg.pillClass}`}
                                                                >
                                                                    {STATUS_OPTIONS.map((opt) => (
                                                                        <option
                                                                            key={opt.value}
                                                                            value={opt.value}
                                                                            className="bg-white text-slate-900"
                                                                        >
                                                                            {opt.label}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            ) : (
                                                                <span
                                                                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusCfg.pillClass}`}
                                                                >
                                                                    <span
                                                                        className={`h-1.5 w-1.5 rounded-full ${statusCfg.dotClass}`}
                                                                    />
                                                                    {statusCfg.label}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </section>
                            );
                        })}
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
