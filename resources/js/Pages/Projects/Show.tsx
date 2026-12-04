import React, { useEffect, useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity as ActivityIcon,
    ArrowLeft,
    Briefcase,
    Building2,
    Calendar,
    Check,
    CheckCircle2,
    Clock,
    Columns3,
    DollarSign,
    Flag,
    FolderKanban,
    List,
    Loader2,
    Mail,
    MessageSquare,
    Paperclip,
    Phone,
    Plus,
    Receipt,
    Send,
    Sparkles,
    StickyNote,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import {
    Badge,
    PriorityBadge,
    ProjectStatusBadge,
    TaskStatusBadge,
} from '@/Components/Badge';
import Modal from '@/Components/Modal';
import FilesPanel from '@/Components/FilesPanel';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import type { FileAttachmentRecord } from '@/types/perfex';
import type {
    Activity,
    ActivityType,
    Milestone,
    PageProps,
    PriorityLevel,
    Project,
    Task,
    TaskStatus,
    TimeEntry,
    User,
} from '@/types';

interface ProjectShowProps {
    project: Project;
    members: User[];
    files?: FileAttachmentRecord[];
}

type WorkspaceTab = 'tasks' | 'milestones' | 'time' | 'activity' | 'files';

const TASK_COLUMNS: { status: TaskStatus; label: string; accent: string }[] = [
    { status: 'backlog', label: 'Backlog', accent: 'border-t-[#9CA3AF]' },
    { status: 'todo', label: 'To Do', accent: 'border-t-sky-500' },
    { status: 'in_progress', label: 'In Progress', accent: 'border-t-indigo-500' },
    { status: 'review', label: 'Review', accent: 'border-t-amber-500' },
    { status: 'done', label: 'Done', accent: 'border-t-emerald-500' },
];

const ACTIVITY_TYPES: {
    value: ActivityType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
}[] = [
    { value: 'note', label: 'Note', icon: StickyNote },
    { value: 'call', label: 'Call', icon: Phone },
    { value: 'email', label: 'Email', icon: Mail },
    { value: 'meeting', label: 'Meeting', icon: Users },
];

function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '$0';
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(num);
}

function formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(dateStr: string | null | undefined): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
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

function isTaskOverdue(task: Task): boolean {
    if (!task.due_date || task.status === 'done') return false;
    const today = new Date().toISOString().slice(0, 10);
    return task.due_date.slice(0, 10) < today;
}

export default function ProjectShow({
    project,
    members = [],
    files = [],
}: ProjectShowProps) {
    const { currentRole, aiQuota } = usePage<PageProps>().props;
    const canEdit = currentRole !== 'viewer';

    const [activeTab, setActiveTab] = useState<WorkspaceTab>('tasks');
    const [taskView, setTaskView] = useState<'board' | 'list'>('board');
    const [draggingTaskId, setDraggingTaskId] = useState<number | null>(null);
    const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);
    const [recentlyMovedTaskId, setRecentlyMovedTaskId] = useState<number | null>(null);
    const [boardTasks, setBoardTasks] = useState<Task[]>(project.tasks ?? []);

    useEffect(() => {
        setBoardTasks(project.tasks ?? []);
    }, [project.tasks]);

    const [aiGenerating, setAiGenerating] = useState(false);
    const [taskModalOpen, setTaskModalOpen] = useState(false);
    const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
    const [invoiceTimeOpen, setInvoiceTimeOpen] = useState(false);
    const [hourlyRate, setHourlyRate] = useState('150');
    const [invoicingTime, setInvoicingTime] = useState(false);

    const allTasks = boardTasks;
    const topLevelTasks = useMemo(
        () => allTasks.filter((t) => !t.parent_task_id),
        [allTasks],
    );

    const getSubtasks = (task: Task): Task[] => {
        if (task.subtasks && task.subtasks.length > 0) return task.subtasks;
        return allTasks.filter((t) => t.parent_task_id === task.id);
    };

    const selectedTask = useMemo(
        () => allTasks.find((t) => t.id === selectedTaskId) ?? null,
        [allTasks, selectedTaskId],
    );

    const milestones = project.milestones ?? [];
    const timeEntries = project.time_entries ?? [];
    const activities = project.activities ?? [];

    const totalLoggedHours = useMemo(() => {
        if (timeEntries.length > 0) {
            return timeEntries.reduce((sum, te) => sum + Number(te.hours || 0), 0);
        }
        return topLevelTasks.reduce((sum, t) => sum + Number(t.logged_hours || 0), 0);
    }, [timeEntries, topLevelTasks]);

    const totalEstimatedHours = useMemo(
        () => topLevelTasks.reduce((sum, t) => sum + Number(t.estimated_hours || 0), 0),
        [topLevelTasks],
    );

    const completedTasksCount = useMemo(
        () => topLevelTasks.filter((t) => t.status === 'done').length,
        [topLevelTasks],
    );

    // Quick-add Task Modal form
    const newTaskForm = useForm({
        title: '',
        description: '',
        status: 'todo' as TaskStatus,
        priority: 'medium' as PriorityLevel,
        milestone_id: '',
        assignee_id: '',
        due_date: '',
        estimated_hours: '2',
        tags_text: '',
    });

    const openNewTaskModal = (defaultStatus: TaskStatus = 'todo') => {
        newTaskForm.clearErrors();
        newTaskForm.setData({
            title: '',
            description: '',
            status: defaultStatus,
            priority: 'medium',
            milestone_id: '',
            assignee_id: '',
            due_date: '',
            estimated_hours: '2',
            tags_text: '',
        });
        setTaskModalOpen(true);
    };

    const handleCreateTask = (e: React.FormEvent) => {
        e.preventDefault();
        newTaskForm.transform((data) => ({
            title: data.title,
            description: data.description || null,
            status: data.status,
            priority: data.priority,
            milestone_id: data.milestone_id ? Number(data.milestone_id) : null,
            assignee_id: data.assignee_id ? Number(data.assignee_id) : null,
            due_date: data.due_date || null,
            estimated_hours: Number(data.estimated_hours || 0),
            tags: data.tags_text
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
        }));
        newTaskForm.post(`/projects/${project.id}/tasks`, {
            preserveScroll: true,
            onSuccess: () => {
                newTaskForm.reset();
                setTaskModalOpen(false);
            },
        });
    };

    // Milestone form
    const milestoneForm = useForm({
        title: '',
        due_date: '',
    });

    const handleCreateMilestone = (e: React.FormEvent) => {
        e.preventDefault();
        if (!milestoneForm.data.title.trim()) return;
        milestoneForm.transform((data) => ({
            title: data.title.trim(),
            due_date: data.due_date || null,
        }));
        milestoneForm.post(`/projects/${project.id}/milestones`, {
            preserveScroll: true,
            onSuccess: () => milestoneForm.reset(),
        });
    };

    const handleToggleMilestone = (milestone: Milestone) => {
        if (!canEdit) return;
        router.patch(
            `/milestones/${milestone.id}`,
            { completed: !milestone.completed },
            { preserveScroll: true },
        );
    };

    const handleDeleteMilestone = (milestone: Milestone) => {
        if (!canEdit) return;
        router.delete(`/milestones/${milestone.id}`, { preserveScroll: true });
    };

    // Time entry form
    const timeForm = useForm({
        task_id: '',
        hours: '1.0',
        logged_at: new Date().toISOString().slice(0, 10),
        note: '',
    });

    const handleLogTime = (e: React.FormEvent) => {
        e.preventDefault();
        timeForm.transform((data) => ({
            task_id: data.task_id ? Number(data.task_id) : null,
            hours: Number(data.hours),
            logged_at: data.logged_at || new Date().toISOString().slice(0, 10),
            note: data.note || null,
        }));
        timeForm.post(`/projects/${project.id}/time-entries`, {
            preserveScroll: true,
            onSuccess: () => {
                timeForm.setData({
                    task_id: '',
                    hours: '1.0',
                    logged_at: new Date().toISOString().slice(0, 10),
                    note: '',
                });
            },
        });
    };

    const handleDeleteTimeEntry = (entry: TimeEntry) => {
        if (!canEdit) return;
        router.delete(`/time-entries/${entry.id}`, { preserveScroll: true });
    };

    // Activity form
    const activityForm = useForm({
        project_id: project.id,
        type: 'note' as ActivityType,
        subject: '',
        body: '',
    });

    const handleLogActivity = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activityForm.data.subject.trim()) return;
        activityForm.post('/activities', {
            preserveScroll: true,
            onSuccess: () => {
                activityForm.setData({
                    project_id: project.id,
                    type: 'note',
                    subject: '',
                    body: '',
                });
            },
        });
    };

    const handleDeleteActivity = (activity: Activity) => {
        if (!canEdit) return;
        router.delete(`/activities/${activity.id}`, { preserveScroll: true });
    };

    // AI Generate Tasks & Milestones
    const handleAiGenerate = () => {
        if (!canEdit || aiGenerating) return;
        setAiGenerating(true);
        router.post(
            `/ai/projects/${project.id}/generate-tasks`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setAiGenerating(false),
            },
        );
    };

    // Task status change & Drag-and-Drop (live optimistic transform, no page reload)
    const updateTaskStatus = (taskId: number, status: TaskStatus) => {
        if (!canEdit) return;
        const snapshot = boardTasks;
        setBoardTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status } : t)),
        );
        setRecentlyMovedTaskId(taskId);
        setTimeout(() => {
            setRecentlyMovedTaskId((cur) => (cur === taskId ? null : cur));
        }, 400);

        axios
            .patch(`/tasks/${taskId}/status`, { status })
            .catch(() => {
                setBoardTasks(snapshot);
            });
    };

    // Task Detail Drawer forms
    const editTaskForm = useForm({
        title: '',
        description: '',
        status: 'todo' as TaskStatus,
        priority: 'medium' as PriorityLevel,
        assignee_id: '',
        milestone_id: '',
        due_date: '',
        estimated_hours: '0',
        tags_text: '',
    });

    const subtaskForm = useForm({
        title: '',
    });

    const commentForm = useForm({
        body: '',
    });

    const taskTimeForm = useForm({
        hours: '1.0',
        note: '',
    });

    useEffect(() => {
        if (!selectedTask) return;
        editTaskForm.setData({
            title: selectedTask.title,
            description: selectedTask.description ?? '',
            status: selectedTask.status,
            priority: selectedTask.priority,
            assignee_id: selectedTask.assignee_id ? String(selectedTask.assignee_id) : '',
            milestone_id: selectedTask.milestone_id ? String(selectedTask.milestone_id) : '',
            due_date: selectedTask.due_date ? selectedTask.due_date.slice(0, 10) : '',
            estimated_hours: String(selectedTask.estimated_hours ?? 0),
            tags_text: (selectedTask.tags ?? []).join(', '),
        });
        editTaskForm.clearErrors();
    }, [selectedTask?.id, selectedTask?.updated_at]);

    const handleSaveTaskDetail = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTask || !canEdit) return;
        editTaskForm.transform((data) => ({
            title: data.title,
            description: data.description || null,
            status: data.status,
            priority: data.priority,
            assignee_id: data.assignee_id ? Number(data.assignee_id) : null,
            milestone_id: data.milestone_id ? Number(data.milestone_id) : null,
            due_date: data.due_date || null,
            estimated_hours: Number(data.estimated_hours || 0),
            tags: data.tags_text
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
        }));
        editTaskForm.put(`/tasks/${selectedTask.id}`, {
            preserveScroll: true,
        });
    };

    const handleDeleteTask = (taskId: number) => {
        if (!canEdit) return;
        router.delete(`/tasks/${taskId}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (selectedTaskId === taskId) {
                    setSelectedTaskId(null);
                }
            },
        });
    };

    const handleAddSubtask = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTask || !canEdit || !subtaskForm.data.title.trim()) return;
        subtaskForm.transform((data) => ({
            title: data.title.trim(),
            parent_task_id: selectedTask.id,
            status: 'todo' as TaskStatus,
            priority: 'medium' as PriorityLevel,
        }));
        subtaskForm.post(`/projects/${project.id}/tasks`, {
            preserveScroll: true,
            onSuccess: () => subtaskForm.reset(),
        });
    };

    const handleAddComment = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTask || !canEdit || !commentForm.data.body.trim()) return;
        commentForm.post(`/tasks/${selectedTask.id}/comments`, {
            preserveScroll: true,
            onSuccess: () => commentForm.reset(),
        });
    };

    const handleDeleteComment = (commentId: number) => {
        if (!canEdit) return;
        router.delete(`/task-comments/${commentId}`, { preserveScroll: true });
    };

    const handleLogTaskTime = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTask || !canEdit) return;
        taskTimeForm.transform((data) => ({
            task_id: selectedTask.id,
            hours: Number(data.hours),
            logged_at: new Date().toISOString().slice(0, 10),
            note: data.note || null,
        }));
        taskTimeForm.post(`/projects/${project.id}/time-entries`, {
            preserveScroll: true,
            onSuccess: () => taskTimeForm.setData({ hours: '1.0', note: '' }),
        });
    };

    return (
        <AppLayout
            title={project.name}
            headerIcon={<FolderKanban className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            copilotContext={{ type: 'project', id: project.id, label: project.name }}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/projects"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Portfolio
                    </Link>

                    <button
                        type="button"
                        onClick={() =>
                            openAiCopilot({
                                type: 'project',
                                id: project.id,
                                label: project.name,
                            })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        Ask AI Copilot
                    </button>

                    {canEdit && (
                        <>
                            <button
                                type="button"
                                disabled={aiGenerating || (aiQuota?.remaining ?? 0) < 2}
                                onClick={handleAiGenerate}
                                title={
                                    (aiQuota?.remaining ?? 0) < 2
                                        ? 'Requires 2 AI credits'
                                        : 'Generate milestones and tasks using AI (2 credits)'
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2C7FE] bg-[#F3E8FF] px-3 py-1.5 text-[13px] font-semibold text-[#6B21A8] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200"
                            >
                                {aiGenerating ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Sparkles className="h-3.5 w-3.5" />
                                )}
                                {aiGenerating
                                    ? 'Generating...'
                                    : 'AI Generate Tasks & Milestones'}
                            </button>

                            <button
                                type="button"
                                onClick={() => setInvoiceTimeOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#A7F3C9] bg-[#CDFEE1] px-3 py-1.5 text-[13px] font-semibold text-[#0C5132] transition hover:opacity-90 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                            >
                                <Receipt className="h-3.5 w-3.5" />
                                Invoice time
                            </button>

                            <button
                                type="button"
                                onClick={() => openNewTaskModal('todo')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                New Task
                            </button>
                        </>
                    )}
                </div>
            }
        >
            {/* Project Overview Banner */}
            <div className="polaris-card mb-5 p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <ProjectStatusBadge status={project.status} size="md" />
                            <PriorityBadge priority={project.priority} size="md" />
                            {project.company && (
                                <Link
                                    href={`/companies/${project.company.id}`}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-0.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)]"
                                >
                                    <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    {project.company.name}
                                </Link>
                            )}
                            {project.deal && (
                                <Link
                                    href="/deals"
                                    className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3C9] bg-[#CDFEE1] px-2.5 py-0.5 text-[13px] font-medium text-[#0C5132] transition hover:opacity-90 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                                >
                                    <Briefcase className="h-3.5 w-3.5" />
                                    Deal: {project.deal.title}
                                </Link>
                            )}
                        </div>

                        {project.description && (
                            <p className="max-w-3xl text-[14px] leading-relaxed text-[var(--crm-text-muted)]">
                                {project.description}
                            </p>
                        )}
                    </div>

                    {/* Compact Divided Metadata Strip */}
                    <div className="grid shrink-0 grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                        <div className="px-3.5 py-2.5">
                            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <DollarSign className="h-3 w-3 text-[#66460D] dark:text-amber-400" />
                                Budget
                            </div>
                            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-[var(--crm-text)]">
                                {formatCurrency(project.budget)}
                            </p>
                        </div>

                        <div className="px-3.5 py-2.5">
                            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <Clock className="h-3 w-3 text-[#1E40AF] dark:text-sky-400" />
                                Hours
                            </div>
                            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-[var(--crm-text)]">
                                {totalLoggedHours.toFixed(1)}h{' '}
                                <span className="text-[12px] font-normal text-[var(--crm-text-muted)]">
                                    / {totalEstimatedHours.toFixed(0)}h
                                </span>
                            </p>
                        </div>

                        <div className="px-3.5 py-2.5">
                            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <CheckCircle2 className="h-3 w-3 text-[#0C5132] dark:text-emerald-400" />
                                Tasks Done
                            </div>
                            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-[var(--crm-text)]">
                                {completedTasksCount} / {topLevelTasks.length}
                            </p>
                        </div>

                        <div className="px-3.5 py-2.5">
                            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <Calendar className="h-3 w-3 text-[var(--crm-accent)]" />
                                Due Date
                            </div>
                            <p className="mt-0.5 text-[15px] font-semibold text-[var(--crm-text)]">
                                {formatDate(project.due_date)}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Workspace Tabs */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    {(
                        [
                            { id: 'tasks', label: 'Tasks', count: topLevelTasks.length },
                            { id: 'milestones', label: 'Milestones', count: milestones.length },
                            { id: 'time', label: 'Time Entries', count: timeEntries.length },
                            { id: 'activity', label: 'Activity', count: activities.length },
                            { id: 'files', label: 'Files', count: files.length },
                        ] as { id: WorkspaceTab; label: string; count: number }[]
                    ).map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition ${
                                    active
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                {tab.label}
                                <span
                                    className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                                        active
                                            ? 'bg-white/20 text-[var(--crm-primary-fg)]'
                                            : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {activeTab === 'tasks' && (
                    <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                        <button
                            type="button"
                            onClick={() => setTaskView('board')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                taskView === 'board'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <Columns3 className="h-3.5 w-3.5" />
                            Board
                        </button>
                        <button
                            type="button"
                            onClick={() => setTaskView('list')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                taskView === 'list'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <List className="h-3.5 w-3.5" />
                            List
                        </button>
                    </div>
                )}
            </div>

            {/* TAB 1: TASKS */}
            {activeTab === 'tasks' && taskView === 'board' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
                    {TASK_COLUMNS.map((col) => {
                        const columnTasks = topLevelTasks.filter(
                            (t) => t.status === col.status,
                        );
                        const isDropTarget = dragOverColumn === col.status;

                        return (
                            <div
                                key={col.status}
                                onDragOver={(e) => {
                                    if (!canEdit) return;
                                    e.preventDefault();
                                    setDragOverColumn(col.status);
                                }}
                                onDragLeave={() => setDragOverColumn(null)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOverColumn(null);
                                    if (!canEdit || !draggingTaskId) return;
                                    const dragged = topLevelTasks.find(
                                        (t) => t.id === draggingTaskId,
                                    );
                                    if (dragged && dragged.status !== col.status) {
                                        updateTaskStatus(dragged.id, col.status);
                                    }
                                    setDraggingTaskId(null);
                                }}
                                className={`flex min-h-[380px] flex-col rounded-[var(--crm-radius)] border border-t-2 bg-[var(--crm-surface-muted)] p-3 transition-all duration-200 ease-out ${col.accent} ${
                                    isDropTarget
                                        ? 'scale-[1.01] border-[var(--crm-accent)] ring-2 ring-[var(--crm-accent)]'
                                        : 'border-[var(--crm-border)]'
                                }`}
                            >
                                <div className="mb-3 flex items-center justify-between px-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                            {col.label}
                                        </span>
                                        <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--crm-text-muted)]">
                                            {columnTasks.length}
                                        </span>
                                    </div>
                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => openNewTaskModal(col.status)}
                                            className="rounded-lg p-1 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                            title={`Add task to ${col.label}`}
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>

                                <div className="flex-1 space-y-2.5">
                                    {columnTasks.length === 0 ? (
                                        <div className="rounded-lg border border-dashed border-[var(--crm-border)] py-8 text-center text-[12px] text-[var(--crm-text-muted)]">
                                            No tasks
                                        </div>
                                    ) : (
                                        columnTasks.map((task) => {
                                            const subtasks = getSubtasks(task);
                                            const subtasksDone = subtasks.filter(
                                                (st) => st.status === 'done',
                                            ).length;
                                            const overdue = isTaskOverdue(task);

                                            return (
                                                <div
                                                    key={task.id}
                                                    draggable={canEdit}
                                                    onDragStart={() =>
                                                        setDraggingTaskId(task.id)
                                                    }
                                                    onDragEnd={() => {
                                                        setDraggingTaskId(null);
                                                        setDragOverColumn(null);
                                                    }}
                                                    onClick={() => setSelectedTaskId(task.id)}
                                                    className={`cursor-pointer rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 shadow-[0_1px_0_rgba(0,0,0,0.03)] transition-all duration-200 ease-out hover:border-[var(--crm-accent)] ${
                                                        draggingTaskId === task.id
                                                            ? 'scale-[0.97] rotate-[1deg] opacity-40 shadow-md'
                                                            : ''
                                                    } ${
                                                        recentlyMovedTaskId === task.id
                                                            ? 'crm-live-enter ring-2 ring-[var(--crm-accent)]/60'
                                                            : ''
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <PriorityBadge priority={task.priority} />
                                                        {canEdit && (
                                                            <select
                                                                value={task.status}
                                                                onClick={(e) =>
                                                                    e.stopPropagation()
                                                                }
                                                                onChange={(e) =>
                                                                    updateTaskStatus(
                                                                        task.id,
                                                                        e.target.value as TaskStatus,
                                                                    )
                                                                }
                                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-0.5 text-[11px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                            >
                                                                {TASK_COLUMNS.map((c) => (
                                                                    <option
                                                                        key={c.status}
                                                                        value={c.status}
                                                                    >
                                                                        {c.label}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        )}
                                                    </div>

                                                    <h4 className="mt-2 text-[14px] font-semibold leading-snug text-[var(--crm-text)]">
                                                        {task.title}
                                                    </h4>

                                                    {task.milestone && (
                                                        <p className="mt-1 truncate text-[12px] font-medium text-[var(--crm-accent)]">
                                                            <Flag className="mr-1 inline h-2.5 w-2.5" />
                                                            {task.milestone.title}
                                                        </p>
                                                    )}

                                                    <div className="mt-3 flex items-center justify-between border-t border-[var(--crm-border)] pt-2 text-[12px] text-[var(--crm-text-muted)]">
                                                        <div className="flex items-center gap-2">
                                                            {subtasks.length > 0 && (
                                                                <span className="inline-flex items-center gap-1 text-[11px] tabular-nums">
                                                                    <CheckCircle2 className="h-3 w-3" />
                                                                    {subtasksDone}/
                                                                    {subtasks.length}
                                                                </span>
                                                            )}
                                                            {(task.comments?.length ?? 0) > 0 && (
                                                                <span className="inline-flex items-center gap-1 text-[11px] tabular-nums">
                                                                    <MessageSquare className="h-3 w-3" />
                                                                    {task.comments?.length}
                                                                </span>
                                                            )}
                                                            {task.due_date && (
                                                                <span
                                                                    className={`text-[11px] ${
                                                                        overdue
                                                                            ? 'font-medium text-[#8E1F0B] dark:text-rose-400'
                                                                            : 'text-[var(--crm-text-muted)]'
                                                                    }`}
                                                                >
                                                                    {formatDate(task.due_date)}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {task.assignee && (
                                                            <span
                                                                title={task.assignee.name}
                                                                className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                                                                style={{
                                                                    backgroundColor:
                                                                        task.assignee
                                                                            .avatar_color ||
                                                                        '#6366f1',
                                                                }}
                                                            >
                                                                {initials(task.assignee.name)}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {activeTab === 'tasks' && taskView === 'list' && (
                <div className="polaris-card overflow-hidden">
                    {topLevelTasks.length === 0 ? (
                        <div className="py-12 text-center text-[14px] text-[var(--crm-text-muted)]">
                            No tasks yet. Create one or click &ldquo;AI Generate Tasks &amp;
                            Milestones&rdquo;.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    <tr>
                                        <th className="px-4 py-2.5">Task</th>
                                        <th className="px-4 py-2.5">Status</th>
                                        <th className="px-4 py-2.5">Priority</th>
                                        <th className="px-4 py-2.5">Assignee</th>
                                        <th className="px-4 py-2.5">Subtasks</th>
                                        <th className="px-4 py-2.5">Hours</th>
                                        <th className="px-4 py-2.5">Due Date</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {topLevelTasks.map((task) => {
                                        const subtasks = getSubtasks(task);
                                        const subtasksDone = subtasks.filter(
                                            (st) => st.status === 'done',
                                        ).length;
                                        const overdue = isTaskOverdue(task);

                                        return (
                                            <tr
                                                key={task.id}
                                                onClick={() => setSelectedTaskId(task.id)}
                                                className="cursor-pointer transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <td className="px-4 py-2.5 font-medium text-[var(--crm-text)]">
                                                    <div>{task.title}</div>
                                                    {task.milestone && (
                                                        <div className="mt-0.5 text-[12px] text-[var(--crm-accent)]">
                                                            {task.milestone.title}
                                                        </div>
                                                    )}
                                                </td>
                                                <td
                                                    className="px-4 py-2.5"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    {canEdit ? (
                                                        <select
                                                            value={task.status}
                                                            onChange={(e) =>
                                                                updateTaskStatus(
                                                                    task.id,
                                                                    e.target.value as TaskStatus,
                                                                )
                                                            }
                                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                        >
                                                            {TASK_COLUMNS.map((c) => (
                                                                <option
                                                                    key={c.status}
                                                                    value={c.status}
                                                                >
                                                                    {c.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <TaskStatusBadge status={task.status} />
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <PriorityBadge priority={task.priority} />
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    {task.assignee ? (
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                                                                style={{
                                                                    backgroundColor:
                                                                        task.assignee
                                                                            .avatar_color ||
                                                                        '#6366f1',
                                                                }}
                                                            >
                                                                {initials(task.assignee.name)}
                                                            </span>
                                                            <span className="text-[var(--crm-text)]">
                                                                {task.assignee.name}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Unassigned
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 tabular-nums text-[var(--crm-text)]">
                                                    {subtasks.length > 0
                                                        ? `${subtasksDone}/${subtasks.length}`
                                                        : '—'}
                                                </td>
                                                <td className="px-4 py-2.5 tabular-nums text-[var(--crm-text)]">
                                                    {Number(task.logged_hours || 0).toFixed(1)} /{' '}
                                                    {Number(task.estimated_hours || 0).toFixed(1)}h
                                                </td>
                                                <td
                                                    className={`px-4 py-2.5 ${
                                                        overdue
                                                            ? 'font-medium text-[#8E1F0B] dark:text-rose-400'
                                                            : 'text-[var(--crm-text-muted)]'
                                                    }`}
                                                >
                                                    {formatDate(task.due_date)}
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

            {/* TAB 2: MILESTONES */}
            {activeTab === 'milestones' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <div className="space-y-3 lg:col-span-2">
                        {milestones.length === 0 ? (
                            <div className="polaris-card border-dashed py-12 text-center text-[14px] text-[var(--crm-text-muted)]">
                                No milestones defined yet.
                            </div>
                        ) : (
                            milestones.map((m) => {
                                const linkedTasks = topLevelTasks.filter(
                                    (t) => t.milestone_id === m.id,
                                );
                                const doneLinked = linkedTasks.filter(
                                    (t) => t.status === 'done',
                                ).length;
                                return (
                                    <div
                                        key={m.id}
                                        className="polaris-card flex items-center justify-between gap-4 p-4"
                                    >
                                        <div className="flex items-start gap-3">
                                            <button
                                                type="button"
                                                disabled={!canEdit}
                                                onClick={() => handleToggleMilestone(m)}
                                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                                                    m.completed
                                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                                        : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-transparent hover:border-[var(--crm-accent)]'
                                                } disabled:cursor-not-allowed`}
                                                aria-label={`Toggle ${m.title}`}
                                            >
                                                <Check className="h-3.5 w-3.5" />
                                            </button>

                                            <div>
                                                <h4
                                                    className={`text-[15px] font-semibold ${
                                                        m.completed
                                                            ? 'text-[var(--crm-text-muted)] line-through'
                                                            : 'text-[var(--crm-text)]'
                                                    }`}
                                                >
                                                    {m.title}
                                                </h4>
                                                <div className="mt-1 flex flex-wrap items-center gap-3 text-[13px] text-[var(--crm-text-muted)]">
                                                    <span className="inline-flex items-center gap-1">
                                                        <Calendar className="h-3 w-3" />
                                                        Due {formatDate(m.due_date)}
                                                    </span>
                                                    <span className="tabular-nums">
                                                        {doneLinked}/{linkedTasks.length} tasks done
                                                    </span>
                                                    {m.completed && (
                                                        <Badge variant="emerald">Completed</Badge>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {canEdit && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteMilestone(m)}
                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                title="Delete milestone"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {canEdit && (
                        <form
                            onSubmit={handleCreateMilestone}
                            className="polaris-card h-fit space-y-4 p-5"
                        >
                            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                Add Milestone
                            </h3>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Title *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={milestoneForm.data.title}
                                    onChange={(e) =>
                                        milestoneForm.setData('title', e.target.value)
                                    }
                                    placeholder="e.g. Phase 1 Discovery Sign-off"
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Due Date
                                </label>
                                <input
                                    type="date"
                                    value={milestoneForm.data.due_date}
                                    onChange={(e) =>
                                        milestoneForm.setData('due_date', e.target.value)
                                    }
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={milestoneForm.processing}
                                className="w-full rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                {milestoneForm.processing ? 'Adding...' : 'Add Milestone'}
                            </button>
                        </form>
                    )}
                </div>
            )}

            {/* TAB 3: TIME ENTRIES */}
            {activeTab === 'time' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <div className="space-y-4 lg:col-span-2">
                        {/* Metric Summary Strip */}
                        <div className="grid grid-cols-1 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                            <div className="px-4 py-3">
                                <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    Logged Hours
                                </span>
                                <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                                    {totalLoggedHours.toFixed(2)}h
                                </p>
                            </div>
                            <div className="px-4 py-3">
                                <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    Estimated Hours
                                </span>
                                <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                                    {totalEstimatedHours.toFixed(2)}h
                                </p>
                            </div>
                            <div className="px-4 py-3">
                                <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    Project Budget
                                </span>
                                <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                                    {formatCurrency(project.budget)}
                                </p>
                            </div>
                        </div>

                        {/* Time Entries Table */}
                        <div className="polaris-card overflow-hidden">
                            {timeEntries.length === 0 ? (
                                <div className="py-12 text-center text-[14px] text-[var(--crm-text-muted)]">
                                    No time entries logged yet.
                                </div>
                            ) : (
                                <table className="w-full text-left text-[14px]">
                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-4 py-2.5">Date</th>
                                            <th className="px-4 py-2.5">Member</th>
                                            <th className="px-4 py-2.5">Task</th>
                                            <th className="px-4 py-2.5">Note</th>
                                            <th className="px-4 py-2.5 text-right">
                                                Hours
                                            </th>
                                            {canEdit && <th className="px-4 py-2.5" />}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {timeEntries.map((entry) => (
                                            <tr
                                                key={entry.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <td className="px-4 py-2.5 text-[var(--crm-text)]">
                                                    {formatDate(entry.logged_at)}
                                                </td>
                                                <td className="px-4 py-2.5 text-[var(--crm-text)]">
                                                    {entry.user?.name ?? 'Team Member'}
                                                </td>
                                                <td className="px-4 py-2.5 font-medium text-[var(--crm-accent)]">
                                                    {entry.task?.title ?? (
                                                        <span className="font-normal text-[var(--crm-text-muted)]">
                                                            General
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-[var(--crm-text-muted)]">
                                                    {entry.note || '—'}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {Number(entry.hours).toFixed(2)}h
                                                </td>
                                                {canEdit && (
                                                    <td className="px-4 py-2.5 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleDeleteTimeEntry(entry)
                                                            }
                                                            className="rounded-lg p-1 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                            title="Delete entry"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>

                    {canEdit && (
                        <form
                            onSubmit={handleLogTime}
                            className="polaris-card h-fit space-y-4 p-5"
                        >
                            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                Log Time
                            </h3>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Task (Optional)
                                </label>
                                <select
                                    value={timeForm.data.task_id}
                                    onChange={(e) => timeForm.setData('task_id', e.target.value)}
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                >
                                    <option value="">General project work</option>
                                    {allTasks.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.title}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                        Hours *
                                    </label>
                                    <input
                                        type="number"
                                        step="0.25"
                                        min="0.25"
                                        max="24"
                                        required
                                        value={timeForm.data.hours}
                                        onChange={(e) => timeForm.setData('hours', e.target.value)}
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                        Date
                                    </label>
                                    <input
                                        type="date"
                                        value={timeForm.data.logged_at}
                                        onChange={(e) =>
                                            timeForm.setData('logged_at', e.target.value)
                                        }
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Work Note
                                </label>
                                <textarea
                                    rows={2}
                                    value={timeForm.data.note}
                                    onChange={(e) => timeForm.setData('note', e.target.value)}
                                    placeholder="What did you work on?"
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={timeForm.processing}
                                className="w-full rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                {timeForm.processing ? 'Logging...' : 'Log Time Entry'}
                            </button>
                        </form>
                    )}
                </div>
            )}

            {/* TAB 4: ACTIVITY */}
            {activeTab === 'activity' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <div className="space-y-3 lg:col-span-2">
                        {activities.length === 0 ? (
                            <div className="polaris-card border-dashed py-12 text-center text-[14px] text-[var(--crm-text-muted)]">
                                No project activities recorded yet.
                            </div>
                        ) : (
                            activities.map((act) => {
                                const typeMeta =
                                    ACTIVITY_TYPES.find((t) => t.value === act.type) ??
                                    ACTIVITY_TYPES[0];
                                const Icon = typeMeta.icon;
                                return (
                                    <div
                                        key={act.id}
                                        className="polaris-card flex items-start justify-between gap-4 p-4"
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                                <Icon className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                        {act.subject}
                                                    </span>
                                                    <Badge variant="neutral">{typeMeta.label}</Badge>
                                                </div>
                                                {act.body && (
                                                    <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--crm-text-muted)]">
                                                        {act.body}
                                                    </p>
                                                )}
                                                <p className="mt-2 text-[12px] text-[var(--crm-text-muted)]">
                                                    {act.actor?.name ?? 'System'} &middot;{' '}
                                                    {formatDateTime(act.created_at)}
                                                </p>
                                            </div>
                                        </div>

                                        {canEdit && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteActivity(act)}
                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                title="Delete activity"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {canEdit && (
                        <form
                            onSubmit={handleLogActivity}
                            className="polaris-card h-fit space-y-4 p-5"
                        >
                            <div className="flex items-center gap-2">
                                <ActivityIcon className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                    Log Activity
                                </h3>
                            </div>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Type
                                </label>
                                <select
                                    value={activityForm.data.type}
                                    onChange={(e) =>
                                        activityForm.setData(
                                            'type',
                                            e.target.value as ActivityType,
                                        )
                                    }
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                >
                                    {ACTIVITY_TYPES.map((t) => (
                                        <option key={t.value} value={t.value}>
                                            {t.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Subject *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={activityForm.data.subject}
                                    onChange={(e) =>
                                        activityForm.setData('subject', e.target.value)
                                    }
                                    placeholder="e.g. Weekly client sync"
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Notes
                                </label>
                                <textarea
                                    rows={3}
                                    value={activityForm.data.body}
                                    onChange={(e) => activityForm.setData('body', e.target.value)}
                                    placeholder="Summary, decisions, or follow-ups..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={activityForm.processing}
                                className="w-full rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                {activityForm.processing ? 'Saving...' : 'Post Activity'}
                            </button>
                        </form>
                    )}
                </div>
            )}

            {/* TAB 5: FILES */}
            {activeTab === 'files' && (
                <FilesPanel
                    files={files}
                    attachableType="project"
                    attachableId={project.id}
                    canEdit={canEdit}
                />
            )}

            {/* Quick-Add Task Modal */}
            <Modal
                open={taskModalOpen}
                onClose={() => setTaskModalOpen(false)}
                title="Create Task"
                subtitle={`Add a deliverable to ${project.name}`}
                maxWidth="lg"
            >
                <form onSubmit={handleCreateTask} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Task Title *
                        </label>
                        <input
                            type="text"
                            required
                            value={newTaskForm.data.title}
                            onChange={(e) => newTaskForm.setData('title', e.target.value)}
                            placeholder="e.g. Configure SSO integration"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Description
                        </label>
                        <textarea
                            rows={2}
                            value={newTaskForm.data.description}
                            onChange={(e) => newTaskForm.setData('description', e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Status
                            </label>
                            <select
                                value={newTaskForm.data.status}
                                onChange={(e) =>
                                    newTaskForm.setData('status', e.target.value as TaskStatus)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                {TASK_COLUMNS.map((c) => (
                                    <option key={c.status} value={c.status}>
                                        {c.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Priority
                            </label>
                            <select
                                value={newTaskForm.data.priority}
                                onChange={(e) =>
                                    newTaskForm.setData(
                                        'priority',
                                        e.target.value as PriorityLevel,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Assignee
                            </label>
                            <select
                                value={newTaskForm.data.assignee_id}
                                onChange={(e) =>
                                    newTaskForm.setData('assignee_id', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Milestone
                            </label>
                            <select
                                value={newTaskForm.data.milestone_id}
                                onChange={(e) =>
                                    newTaskForm.setData('milestone_id', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None</option>
                                {milestones.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Due Date
                            </label>
                            <input
                                type="date"
                                value={newTaskForm.data.due_date}
                                onChange={(e) => newTaskForm.setData('due_date', e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Estimated Hours
                            </label>
                            <input
                                type="number"
                                step="0.5"
                                min="0"
                                value={newTaskForm.data.estimated_hours}
                                onChange={(e) =>
                                    newTaskForm.setData('estimated_hours', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setTaskModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={newTaskForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {newTaskForm.processing ? 'Creating...' : 'Create Task'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Task Detail Slide-Over Drawer */}
            {selectedTask && (
                <div
                    className="fixed inset-0 z-50 flex justify-end"
                    role="dialog"
                    aria-modal="true"
                >
                    <div
                        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
                        onClick={() => setSelectedTaskId(null)}
                    />
                    <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl">
                        {/* Drawer Header */}
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-5 py-4">
                            <div className="flex items-center gap-2">
                                <TaskStatusBadge status={selectedTask.status} />
                                <PriorityBadge priority={selectedTask.priority} />
                            </div>
                            <div className="flex items-center gap-1.5">
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteTask(selectedTask.id)}
                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                        title="Delete task"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setSelectedTaskId(null)}
                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        {/* Drawer Body */}
                        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
                            {/* Task Fields Form */}
                            <form onSubmit={handleSaveTaskDetail} className="space-y-3.5">
                                <div>
                                    <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                        Title
                                    </label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={editTaskForm.data.title}
                                        onChange={(e) =>
                                            editTaskForm.setData('title', e.target.value)
                                        }
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-70"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                        Description
                                    </label>
                                    <textarea
                                        rows={3}
                                        disabled={!canEdit}
                                        value={editTaskForm.data.description}
                                        onChange={(e) =>
                                            editTaskForm.setData('description', e.target.value)
                                        }
                                        placeholder="Add task details or acceptance criteria..."
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-70"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Status
                                        </label>
                                        <select
                                            disabled={!canEdit}
                                            value={editTaskForm.data.status}
                                            onChange={(e) =>
                                                editTaskForm.setData(
                                                    'status',
                                                    e.target.value as TaskStatus,
                                                )
                                            }
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-70"
                                        >
                                            {TASK_COLUMNS.map((c) => (
                                                <option key={c.status} value={c.status}>
                                                    {c.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Priority
                                        </label>
                                        <select
                                            disabled={!canEdit}
                                            value={editTaskForm.data.priority}
                                            onChange={(e) =>
                                                editTaskForm.setData(
                                                    'priority',
                                                    e.target.value as PriorityLevel,
                                                )
                                            }
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-70"
                                        >
                                            <option value="low">Low</option>
                                            <option value="medium">Medium</option>
                                            <option value="high">High</option>
                                            <option value="urgent">Urgent</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Assignee
                                        </label>
                                        <select
                                            disabled={!canEdit}
                                            value={editTaskForm.data.assignee_id}
                                            onChange={(e) =>
                                                editTaskForm.setData('assignee_id', e.target.value)
                                            }
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-70"
                                        >
                                            <option value="">Unassigned</option>
                                            {members.map((m) => (
                                                <option key={m.id} value={m.id}>
                                                    {m.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Milestone
                                        </label>
                                        <select
                                            disabled={!canEdit}
                                            value={editTaskForm.data.milestone_id}
                                            onChange={(e) =>
                                                editTaskForm.setData('milestone_id', e.target.value)
                                            }
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-70"
                                        >
                                            <option value="">None</option>
                                            {milestones.map((m) => (
                                                <option key={m.id} value={m.id}>
                                                    {m.title}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Due Date
                                        </label>
                                        <input
                                            type="date"
                                            disabled={!canEdit}
                                            value={editTaskForm.data.due_date}
                                            onChange={(e) =>
                                                editTaskForm.setData('due_date', e.target.value)
                                            }
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-70"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Estimated Hours
                                        </label>
                                        <input
                                            type="number"
                                            step="0.5"
                                            min="0"
                                            disabled={!canEdit}
                                            value={editTaskForm.data.estimated_hours}
                                            onChange={(e) =>
                                                editTaskForm.setData(
                                                    'estimated_hours',
                                                    e.target.value,
                                                )
                                            }
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-70"
                                        />
                                    </div>
                                </div>

                                {canEdit && (
                                    <div className="flex justify-end">
                                        <button
                                            type="submit"
                                            disabled={editTaskForm.processing}
                                            className="rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                                        >
                                            {editTaskForm.processing ? 'Saving...' : 'Save Task'}
                                        </button>
                                    </div>
                                )}
                            </form>

                            {/* Subtasks Section */}
                            <div className="border-t border-[var(--crm-border)] pt-5">
                                <h4 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Subtasks ({getSubtasks(selectedTask).length})
                                </h4>
                                <div className="space-y-1.5">
                                    {getSubtasks(selectedTask).map((st) => {
                                        const isDone = st.status === 'done';
                                        return (
                                            <div
                                                key={st.id}
                                                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2"
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <button
                                                        type="button"
                                                        disabled={!canEdit}
                                                        onClick={() =>
                                                            updateTaskStatus(
                                                                st.id,
                                                                isDone ? 'todo' : 'done',
                                                            )
                                                        }
                                                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                                                            isDone
                                                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                                                : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-transparent hover:border-[var(--crm-accent)]'
                                                        }`}
                                                    >
                                                        <Check className="h-3 w-3" />
                                                    </button>
                                                    <span
                                                        className={`text-[14px] ${
                                                            isDone
                                                                ? 'text-[var(--crm-text-muted)] line-through'
                                                                : 'text-[var(--crm-text)]'
                                                        }`}
                                                    >
                                                        {st.title}
                                                    </span>
                                                </div>
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteTask(st.id)}
                                                        className="rounded p-1 text-[var(--crm-text-muted)] hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                    >
                                                        <Trash2 className="h-3 w-3" />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                {canEdit && (
                                    <form
                                        onSubmit={handleAddSubtask}
                                        className="mt-2.5 flex items-center gap-2"
                                    >
                                        <input
                                            type="text"
                                            value={subtaskForm.data.title}
                                            onChange={(e) =>
                                                subtaskForm.setData('title', e.target.value)
                                            }
                                            placeholder="Add a subtask..."
                                            className="flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                        <button
                                            type="submit"
                                            disabled={
                                                subtaskForm.processing ||
                                                !subtaskForm.data.title.trim()
                                            }
                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                        >
                                            Add
                                        </button>
                                    </form>
                                )}
                            </div>

                            {/* Task Time Logs */}
                            <div className="border-t border-[var(--crm-border)] pt-5">
                                <div className="mb-3 flex items-center justify-between">
                                    <h4 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Time Logs
                                    </h4>
                                    <span className="text-[13px] font-medium tabular-nums text-[#1E40AF] dark:text-sky-300">
                                        {Number(selectedTask.logged_hours || 0).toFixed(2)}h logged
                                    </span>
                                </div>

                                {(selectedTask.time_entries?.length ?? 0) > 0 && (
                                    <div className="mb-3 space-y-1.5">
                                        {selectedTask.time_entries?.map((te) => (
                                            <div
                                                key={te.id}
                                                className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-[13px]"
                                            >
                                                <div className="min-w-0 pr-2">
                                                    <span className="font-medium text-[var(--crm-text)]">
                                                        {te.user?.name ?? 'Member'}
                                                    </span>
                                                    {te.note && (
                                                        <span className="ml-2 text-[var(--crm-text-muted)]">
                                                            &mdash; {te.note}
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="shrink-0 font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                                                    {Number(te.hours).toFixed(2)}h
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {canEdit && (
                                    <form
                                        onSubmit={handleLogTaskTime}
                                        className="flex items-center gap-2"
                                    >
                                        <input
                                            type="number"
                                            step="0.25"
                                            min="0.25"
                                            max="24"
                                            value={taskTimeForm.data.hours}
                                            onChange={(e) =>
                                                taskTimeForm.setData('hours', e.target.value)
                                            }
                                            className="w-20 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                        <input
                                            type="text"
                                            value={taskTimeForm.data.note}
                                            onChange={(e) =>
                                                taskTimeForm.setData('note', e.target.value)
                                            }
                                            placeholder="Note (optional)"
                                            className="flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                        <button
                                            type="submit"
                                            disabled={taskTimeForm.processing}
                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                        >
                                            Log
                                        </button>
                                    </form>
                                )}
                            </div>

                            {/* Comments Thread */}
                            <div className="border-t border-[var(--crm-border)] pt-5">
                                <h4 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Comments ({selectedTask.comments?.length ?? 0})
                                </h4>

                                <div className="space-y-2.5">
                                    {(selectedTask.comments ?? []).length === 0 ? (
                                        <p className="text-[13px] text-[var(--crm-text-muted)]">
                                            No comments yet.
                                        </p>
                                    ) : (
                                        selectedTask.comments?.map((c) => (
                                            <div
                                                key={c.id}
                                                className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                                                            style={{
                                                                backgroundColor:
                                                                    c.author?.avatar_color ||
                                                                    '#6366f1',
                                                            }}
                                                        >
                                                            {initials(c.author?.name)}
                                                        </span>
                                                        <span className="text-[13px] font-medium text-[var(--crm-text)]">
                                                            {c.author?.name ?? 'User'}
                                                        </span>
                                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                            {formatDateTime(c.created_at)}
                                                        </span>
                                                    </div>
                                                    {canEdit && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleDeleteComment(c.id)
                                                            }
                                                            className="rounded p-1 text-[var(--crm-text-muted)] hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                        >
                                                            <Trash2 className="h-3 w-3" />
                                                        </button>
                                                    )}
                                                </div>
                                                <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--crm-text)]">
                                                    {c.body}
                                                </p>
                                            </div>
                                        ))
                                    )}
                                </div>

                                {canEdit && (
                                    <form
                                        onSubmit={handleAddComment}
                                        className="mt-3 flex items-end gap-2"
                                    >
                                        <textarea
                                            rows={2}
                                            value={commentForm.data.body}
                                            onChange={(e) =>
                                                commentForm.setData('body', e.target.value)
                                            }
                                            placeholder="Write a comment..."
                                            className="flex-1 resize-none rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                        <button
                                            type="submit"
                                            disabled={
                                                commentForm.processing ||
                                                !commentForm.data.body.trim()
                                            }
                                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                                        >
                                            <Send className="h-4 w-4" />
                                        </button>
                                    </form>
                                )}
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            <Modal
                open={invoiceTimeOpen}
                onClose={() => setInvoiceTimeOpen(false)}
                title="Invoice Unbilled Project Time"
                subtitle="Generate a draft invoice from unbilled time entries at your hourly rate"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setInvoiceTimeOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="invoice-project-time-form"
                            disabled={invoicingTime}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {invoicingTime ? 'Creating...' : 'Create Invoice'}
                        </button>
                    </>
                }
            >
                <form
                    id="invoice-project-time-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        setInvoicingTime(true);
                        router.post(
                            `/projects/${project.id}/invoice`,
                            { hourly_rate: Number(hourlyRate || 0) },
                            {
                                onSuccess: () => setInvoiceTimeOpen(false),
                                onFinish: () => setInvoicingTime(false),
                            },
                        );
                    }}
                    className="space-y-4"
                >
                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Hourly Rate (USD)
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={hourlyRate}
                            onChange={(e) => setHourlyRate(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
