import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Calendar,
    CheckCircle2,
    CheckSquare,
    Clock,
    FolderKanban,
    Inbox,
    Layers,
    Search,
    User as UserIcon,
} from 'lucide-react';
import { Badge, PriorityBadge, TaskStatusBadge } from '@/Components/Badge';
import AppLayout from '@/Layouts/AppLayout';
import type { PageProps, Project, Task, TaskStatus, User } from '@/types';

interface TasksIndexProps {
    tasks: Task[] | { data: Task[] };
    projects: Project[];
    members: User[];
    filters?: {
        assignee_id?: string | number | null;
        project_id?: string | number | null;
        status?: string | null;
        search?: string | null;
    };
}

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
    { value: 'backlog', label: 'Backlog' },
    { value: 'todo', label: 'To Do' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'review', label: 'Review' },
    { value: 'done', label: 'Done' },
];

type GroupKey = 'overdue' | 'due_today' | 'upcoming' | 'backlog' | 'done';

const GROUP_CONFIG: {
    key: GroupKey;
    label: string;
    emptyText: string;
    accent: string;
    valueAccent: string;
    icon: React.ComponentType<{ className?: string }>;
}[] = [
    {
        key: 'overdue',
        label: 'Overdue',
        emptyText: 'No overdue tasks',
        accent: 'text-[#8E1F0B] dark:text-rose-400',
        valueAccent: 'text-[#8E1F0B] dark:text-rose-300',
        icon: AlertTriangle,
    },
    {
        key: 'due_today',
        label: 'Due Today',
        emptyText: 'Nothing due today',
        accent: 'text-[#66460D] dark:text-amber-400',
        valueAccent: 'text-[#66460D] dark:text-amber-300',
        icon: Clock,
    },
    {
        key: 'upcoming',
        label: 'Upcoming',
        emptyText: 'No upcoming tasks',
        accent: 'text-[#1E40AF] dark:text-indigo-400',
        valueAccent: 'text-[var(--crm-text)]',
        icon: Calendar,
    },
    {
        key: 'backlog',
        label: 'Backlog',
        emptyText: 'Backlog is empty',
        accent: 'text-[var(--crm-text-muted)]',
        valueAccent: 'text-[var(--crm-text)]',
        icon: Layers,
    },
    {
        key: 'done',
        label: 'Done',
        emptyText: 'No completed tasks matching filters',
        accent: 'text-[#0C5132] dark:text-emerald-400',
        valueAccent: 'text-[#0C5132] dark:text-emerald-300',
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
        filters?.assignee_id ? String(filters.assignee_id) : 'all',
    );
    const [projectFilter, setProjectFilter] = useState<string>(
        filters?.project_id ? String(filters.project_id) : 'all',
    );
    const [statusFilter, setStatusFilter] = useState<string>(filters?.status || 'all');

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
    }, [tasksList, assigneeFilter, projectFilter, statusFilter, search]);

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
        router.patch(
            `/tasks/${taskId}/status`,
            { status },
            { preserveScroll: true },
        );
    };

    const myUserId = auth.user?.id ? String(auth.user.id) : null;

    return (
        <AppLayout
            title="My Tasks"
            subtitle="Unified task inbox across all workspace projects, grouped by urgency."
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
            <div className="space-y-4">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
                    {GROUP_CONFIG.map((g) => {
                        const Icon = g.icon;
                        return (
                            <div key={g.key} className="px-4 py-3">
                                <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    <span>{g.label}</span>
                                    <Icon className={`h-3.5 w-3.5 ${g.accent}`} />
                                </div>
                                <p className={`mt-0.5 text-[17px] font-semibold tabular-nums ${g.valueAccent}`}>
                                    {grouped[g.key].length}
                                </p>
                            </div>
                        );
                    })}
                </div>

                {/* Filters Bar */}
                <div className="polaris-card flex flex-wrap items-center gap-2.5 px-4 py-3">
                    <div className="relative min-w-[220px] flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search tasks or projects..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <select
                        value={assigneeFilter}
                        onChange={(e) => setAssigneeFilter(e.target.value)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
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
                        value={projectFilter}
                        onChange={(e) => setProjectFilter(e.target.value)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                    >
                        <option value="all">All Projects</option>
                        {projects.map((p) => (
                            <option key={p.id} value={String(p.id)}>
                                {p.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                    >
                        <option value="all">All Statuses</option>
                        {STATUS_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                                {s.label}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Grouped Task Sections */}
                {filteredTasks.length === 0 ? (
                    <div className="polaris-card border-dashed px-6 py-14 text-center">
                        <Inbox className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                        <h3 className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">
                            No tasks match your filters
                        </h3>
                        <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                            Try clearing a filter or visit Projects to create new tasks.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {GROUP_CONFIG.map((group) => {
                            const groupTasks = grouped[group.key];
                            if (groupTasks.length === 0) return null;
                            const Icon = group.icon;

                            return (
                                <section
                                    key={group.key}
                                    className="polaris-card overflow-hidden"
                                >
                                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2.5">
                                        <div className="flex items-center gap-2">
                                            <Icon className={`h-3.5 w-3.5 ${group.accent}`} />
                                            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text)]">
                                                {group.label}
                                            </h2>
                                            <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--crm-text-muted)]">
                                                {groupTasks.length}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="divide-y divide-[var(--crm-border)]">
                                        {groupTasks.map((task) => {
                                            const subtasksCount = task.subtasks?.length ?? 0;
                                            const subtasksDone =
                                                task.subtasks?.filter((s) => s.status === 'done')
                                                    .length ?? 0;

                                            return (
                                                <div
                                                    key={task.id}
                                                    className="flex flex-col gap-3 px-4 py-3 transition hover:bg-[var(--crm-surface-muted)] sm:flex-row sm:items-center sm:justify-between"
                                                >
                                                    <div className="min-w-0 flex-1 space-y-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <Link
                                                                href={`/projects/${task.project_id}`}
                                                                className={`text-[14px] font-medium transition hover:text-[var(--crm-accent)] ${
                                                                    task.status === 'done'
                                                                        ? 'text-[var(--crm-text-muted)] line-through'
                                                                        : 'text-[var(--crm-text)]'
                                                                }`}
                                                            >
                                                                {task.title}
                                                            </Link>
                                                            <PriorityBadge priority={task.priority} />
                                                            {subtasksCount > 0 && (
                                                                <Badge variant="neutral">
                                                                    <CheckSquare className="h-3 w-3" />
                                                                    {subtasksDone}/{subtasksCount}
                                                                </Badge>
                                                            )}
                                                        </div>

                                                        <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--crm-text-muted)]">
                                                            {task.project && (
                                                                <Link
                                                                    href={`/projects/${task.project.id}`}
                                                                    className="inline-flex items-center gap-1 font-medium text-[var(--crm-accent)] hover:underline"
                                                                >
                                                                    <FolderKanban className="h-3 w-3" />
                                                                    {task.project.name}
                                                                </Link>
                                                            )}
                                                            {task.milestone && (
                                                                <span>
                                                                    &bull; {task.milestone.title}
                                                                </span>
                                                            )}
                                                            <span
                                                                className={`inline-flex items-center gap-1 ${
                                                                    group.key === 'overdue'
                                                                        ? 'font-medium text-[#8E1F0B] dark:text-rose-400'
                                                                        : group.key === 'due_today'
                                                                          ? 'font-medium text-[#66460D] dark:text-amber-300'
                                                                          : 'text-[var(--crm-text-muted)]'
                                                                }`}
                                                            >
                                                                <Calendar className="h-3 w-3" />
                                                                {formatDate(task.due_date)}
                                                            </span>
                                                            <span className="tabular-nums">
                                                                {Number(task.logged_hours || 0).toFixed(
                                                                    1,
                                                                )}
                                                                /
                                                                {Number(
                                                                    task.estimated_hours || 0,
                                                                ).toFixed(1)}
                                                                h
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="flex shrink-0 items-center gap-3">
                                                        {task.assignee ? (
                                                            <div className="flex items-center gap-1.5">
                                                                <span
                                                                    className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                                                                    style={{
                                                                        backgroundColor:
                                                                            task.assignee
                                                                                .avatar_color ||
                                                                            '#6366f1',
                                                                    }}
                                                                >
                                                                    {initials(task.assignee.name)}
                                                                </span>
                                                                <span className="hidden text-[13px] text-[var(--crm-text)] md:inline">
                                                                    {task.assignee.name}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-[13px] text-[var(--crm-text-muted)]">
                                                                Unassigned
                                                            </span>
                                                        )}

                                                        {canEdit ? (
                                                            <select
                                                                value={task.status}
                                                                onChange={(e) =>
                                                                    handleStatusChange(
                                                                        task.id,
                                                                        e.target.value as TaskStatus,
                                                                    )
                                                                }
                                                                aria-label={`Change status for ${task.title}`}
                                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                                            >
                                                                {STATUS_OPTIONS.map((opt) => (
                                                                    <option
                                                                        key={opt.value}
                                                                        value={opt.value}
                                                                    >
                                                                        {opt.label}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        ) : (
                                                            <TaskStatusBadge status={task.status} />
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
