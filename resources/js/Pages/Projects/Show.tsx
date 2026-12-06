import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity as ActivityIcon,
    Archive,
    ArrowLeft,
    BarChart3,
    Bot,
    Briefcase,
    Building2,
    Calendar,
    CalendarDays,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock,
    Columns3,
    DollarSign,
    Download,
    Flag,
    FolderKanban,
    GitBranch,
    Layers,
    Link2,
    List,
    Loader2,
    Lock,
    Mail,
    MessageSquare,
    MoreHorizontal,
    Paperclip,
    Pause,
    Pencil,
    Phone,
    Play,
    Plus,
    Receipt,
    RotateCcw,
    Send,
    Sparkles,
    Square,
    StickyNote,
    Table2,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import {
    Badge,
    type BadgeVariant,
    PriorityBadge,
    ProjectStatusBadge,
} from '@/Components/Badge';
import Modal from '@/Components/Modal';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import FilesPanel from '@/Components/FilesPanel';
import ProjectCommandCenter from '@/Components/Projects/ProjectCommandCenter';
import ProjectDiscussionPanel, {
    type ProjectDiscussionItem,
    type ProjectTeamChannel,
} from '@/Components/Projects/ProjectDiscussionPanel';
import TaskWorkspaceDrawer from '@/Components/Projects/TaskWorkspaceDrawer';
import ProjectPmoModules, {
    type BillingMode,
    type PmoModuleTab,
} from '@/Components/Projects/ProjectPmoModules';
import ProjectAiSidebar from '@/Components/Projects/ProjectAiSidebar';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import type { FileAttachmentRecord } from '@/types/records';
import type {
    Activity,
    ActivityType,
    Milestone,
    PageProps,
    PriorityLevel,
    Project,
    ProjectStatus,
    Task,
    TaskStatus,
    TimeEntry,
    User,
} from '@/types';

interface ProjectShowProps {
    project: Project;
    members: User[];
    teamChannels?: ProjectTeamChannel[];
    discussions?: ProjectDiscussionItem[];
    files?: FileAttachmentRecord[];
}

type WorkspaceTab =
    | 'overview'
    | 'discussion'
    | 'tasks'
    | 'activity'
    | 'gantt'
    | 'calendar'
    | 'timeline'
    | 'milestones'
    | 'time'
    | 'resources'
    | 'finance'
    | 'risks'
    | 'issues'
    | 'meetings'
    | 'files'
    | 'reports';

type TaskViewMode =
    | 'board'
    | 'list'
    | 'table'
    | 'calendar'
    | 'timeline'
    | 'gantt'
    | 'swimlane';

type ExtendedTaskStatus =
    | 'backlog'
    | 'planned'
    | 'todo'
    | 'in_progress'
    | 'review'
    | 'testing'
    | 'client_review'
    | 'done'
    | 'blocked'
    | 'cancelled';

type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

interface TaskDependency {
    id: string;
    taskId: number;
    predecessorId: number;
    type: DependencyType;
}

const EXTENDED_TASK_STATUSES: {
    status: ExtendedTaskStatus;
    backendStatus: TaskStatus;
    label: string;
    accent: string;
    badgeVariant: BadgeVariant;
}[] = [
    { status: 'backlog', backendStatus: 'backlog', label: 'Backlog', accent: 'border-t-[#9CA3AF]', badgeVariant: 'neutral' },
    { status: 'planned', backendStatus: 'backlog', label: 'Planned', accent: 'border-t-slate-400', badgeVariant: 'neutral' },
    { status: 'todo', backendStatus: 'todo', label: 'To Do', accent: 'border-t-sky-500', badgeVariant: 'sky' },
    { status: 'in_progress', backendStatus: 'in_progress', label: 'In Progress', accent: 'border-t-indigo-500', badgeVariant: 'indigo' },
    { status: 'review', backendStatus: 'review', label: 'Review', accent: 'border-t-amber-500', badgeVariant: 'amber' },
    { status: 'testing', backendStatus: 'review', label: 'Testing', accent: 'border-t-violet-500', badgeVariant: 'violet' },
    { status: 'client_review', backendStatus: 'review', label: 'Client Review', accent: 'border-t-purple-500', badgeVariant: 'violet' },
    { status: 'done', backendStatus: 'done', label: 'Done', accent: 'border-t-emerald-500', badgeVariant: 'emerald' },
    { status: 'blocked', backendStatus: 'in_progress', label: 'Blocked', accent: 'border-t-rose-500', badgeVariant: 'rose' },
    { status: 'cancelled', backendStatus: 'done', label: 'Cancelled', accent: 'border-t-stone-400', badgeVariant: 'neutral' },
];

const DEPENDENCY_TYPE_LABELS: Record<DependencyType, string> = {
    FS: 'Finish to Start',
    SS: 'Start to Start',
    FF: 'Finish to Finish',
    SF: 'Start to Finish',
};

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

const PMO_TABS = new Set<string>([
    'overview',
    'resources',
    'finance',
    'risks',
    'issues',
    'meetings',
    'reports',
]);

function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '$0';
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(num);
}

function formatCurrencyPrecise(value: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value);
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

function formatTimerClock(totalSeconds: number): string {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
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

function isTaskOverdue(task: Task, effectiveStatus?: ExtendedTaskStatus): boolean {
    const st = effectiveStatus ?? task.status;
    if (!task.due_date || st === 'done' || st === 'cancelled') return false;
    const today = new Date().toISOString().slice(0, 10);
    return task.due_date.slice(0, 10) < today;
}

function getStatusMeta(status: ExtendedTaskStatus) {
    return (
        EXTENDED_TASK_STATUSES.find((s) => s.status === status) ??
        EXTENDED_TASK_STATUSES[2]
    );
}

function ExtendedTaskStatusBadge({ status }: { status: ExtendedTaskStatus }) {
    const meta = getStatusMeta(status);
    return (
        <Badge variant={meta.badgeVariant} size="sm" dot>
            {meta.label}
        </Badge>
    );
}

export default function ProjectShow({
    project,
    members = [],
    teamChannels = [],
    discussions: initialDiscussions = [],
    files = [],
}: ProjectShowProps) {
    const { auth, currentRole, aiQuota } = usePage<PageProps>().props;
    const canEdit = currentRole !== 'viewer';
    const isAdmin = currentRole === 'owner' || currentRole === 'admin';

    const [discussionsState, setDiscussionsState] =
        useState<ProjectDiscussionItem[]>(initialDiscussions);

    useEffect(() => {
        setDiscussionsState(initialDiscussions);
    }, [initialDiscussions]);

    const [mobileTabsMoreOpen, setMobileTabsMoreOpen] = useState(false);
    const [mobileTabsMorePos, setMobileTabsMorePos] = useState<{ top: number; left: number } | null>(null);
    const mobileTabsMoreRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!mobileTabsMoreOpen) return;
        const onClickOutside = (e: MouseEvent) => {
            if (!mobileTabsMoreRef.current?.contains(e.target as Node)) {
                setMobileTabsMoreOpen(false);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, [mobileTabsMoreOpen]);

    const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => {
        if (typeof window !== 'undefined') {
            const qTab = new URLSearchParams(window.location.search)
                .get('tab')
                ?.toLowerCase();
            const allowed: WorkspaceTab[] = [
                'overview',
                'discussion',
                'tasks',
                'activity',
                'gantt',
                'calendar',
                'timeline',
                'milestones',
                'time',
                'resources',
                'finance',
                'risks',
                'issues',
                'meetings',
                'files',
                'reports',
            ];
            if (qTab && allowed.includes(qTab as WorkspaceTab)) {
                return qTab as WorkspaceTab;
            }
        }
        return 'tasks';
    });
    const [taskView, setTaskView] = useState<TaskViewMode>('board');
    const [swimlaneBy, setSwimlaneBy] = useState<'assignee' | 'priority' | 'milestone'>('assignee');
    const [taskSearch, setTaskSearch] = useState('');
    const [taskStatusFilter, setTaskStatusFilter] = useState<ExtendedTaskStatus | 'all'>('all');
    const [calendarMonth, setCalendarMonth] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    });

    const [aiSidebarOpen, setAiSidebarOpen] = useState(true);
    const [billingMode, setBillingMode] = useState<BillingMode>('Fixed Price');

    const [draggingTaskId, setDraggingTaskId] = useState<number | null>(null);
    const [dragOverColumn, setDragOverColumn] = useState<ExtendedTaskStatus | null>(null);
    const [recentlyMovedTaskId, setRecentlyMovedTaskId] = useState<number | null>(null);
    const [boardTasks, setBoardTasks] = useState<Task[]>(project.tasks ?? []);

    // Extended status overrides & Task Dependencies persisted locally per project
    const extStatusStorageKey = `modrix_project_${project.id}_ext_statuses`;
    const depsStorageKey = `modrix_project_${project.id}_task_deps`;

    const [extendedStatusMap, setExtendedStatusMap] = useState<
        Record<number, ExtendedTaskStatus>
    >(() => {
        if (typeof window === 'undefined') return {};
        try {
            const raw = window.localStorage.getItem(extStatusStorageKey);
            return raw ? JSON.parse(raw) : {};
        } catch {
            return {};
        }
    });

    const [taskDependencies, setTaskDependencies] = useState<TaskDependency[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = window.localStorage.getItem(depsStorageKey);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        try {
            window.localStorage.setItem(extStatusStorageKey, JSON.stringify(extendedStatusMap));
        } catch {
            // ignore storage quota errors
        }
    }, [extStatusStorageKey, extendedStatusMap]);

    useEffect(() => {
        try {
            window.localStorage.setItem(depsStorageKey, JSON.stringify(taskDependencies));
        } catch {
            // ignore storage quota errors
        }
    }, [depsStorageKey, taskDependencies]);

    useEffect(() => {
        setBoardTasks(project.tasks ?? []);
    }, [project.tasks]);

    const [aiGenerating, setAiGenerating] = useState(false);
    const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
    const actionsMenuRef = useRef<HTMLDivElement>(null);
    const [taskModalOpen, setTaskModalOpen] = useState(false);
    const [selectedTaskId, setSelectedTaskId] = useState<number | null>(() => {
        if (typeof window !== 'undefined') {
            const qTask = Number(
                new URLSearchParams(window.location.search).get('task') || 0,
            );
            if (qTask > 0) return qTask;
        }
        return null;
    });
    const [pendingTaskTargetStatus, setPendingTaskTargetStatus] =
        useState<ExtendedTaskStatus | null>(null);
    const [invoiceTimeOpen, setInvoiceTimeOpen] = useState(false);
    const [hourlyRate, setHourlyRate] = useState('150');
    const [invoicingTime, setInvoicingTime] = useState(false);
    const [selectedTimeIds, setSelectedTimeIds] = useState<number[]>([]);
    const [selectedMilestoneIds, setSelectedMilestoneIds] = useState<number[]>([]);
    const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
    const [selectedExpenseIds, setSelectedExpenseIds] = useState<number[]>([]);

    const unbilledBillableTime = useMemo(
        () =>
            (project.time_entries ?? []).filter(
                (te) =>
                    !te.invoice_id &&
                    te.is_billable !== false &&
                    te.task?.is_billable !== false,
            ),
        [project.time_entries],
    );

    const unbilledCompletedMilestones = useMemo(
        () => (project.milestones ?? []).filter((m) => m.completed && !m.invoice_id),
        [project.milestones],
    );

    const unbilledFixedTasks = useMemo(
        () =>
            (project.tasks ?? []).filter(
                (t) =>
                    !t.invoice_id &&
                    t.is_billable !== false &&
                    Number(t.fixed_amount || 0) > 0,
            ),
        [project.tasks],
    );

    const unbilledBillableExpenses = useMemo(
        () =>
            (
                (project as unknown as {
                    expenses?: Array<{
                        id: number;
                        title: string;
                        amount: number | string;
                        billable?: boolean;
                        invoice_id?: number | null;
                        vendor?: string | null;
                    }>;
                }).expenses ?? []
            ).filter((e) => e.billable !== false && !e.invoice_id),
        [project],
    );

    useEffect(() => {
        if (!invoiceTimeOpen) return;
        setSelectedTimeIds(unbilledBillableTime.map((te) => te.id));
        setSelectedMilestoneIds(unbilledCompletedMilestones.map((m) => m.id));
        setSelectedTaskIds(unbilledFixedTasks.map((t) => t.id));
        setSelectedExpenseIds(unbilledBillableExpenses.map((e) => e.id));
    }, [
        invoiceTimeOpen,
        unbilledBillableTime,
        unbilledCompletedMilestones,
        unbilledFixedTasks,
        unbilledBillableExpenses,
    ]);

    // Live Start/Stop Timer state
    const [timerRunning, setTimerRunning] = useState(false);
    const [timerSeconds, setTimerSeconds] = useState(0);
    const [timerTaskId, setTimerTaskId] = useState('');
    const [timerNote, setTimerNote] = useState('');
    const [timerSubmitting, setTimerSubmitting] = useState(false);

    useEffect(() => {
        if (!timerRunning) return;
        const interval = window.setInterval(() => {
            setTimerSeconds((s) => s + 1);
        }, 1000);
        return () => window.clearInterval(interval);
    }, [timerRunning]);

    // Dependency creation form inside Task Detail Drawer
    const [newDepPredecessorId, setNewDepPredecessorId] = useState('');
    const [newDepType, setNewDepType] = useState<DependencyType>('FS');

    useEffect(() => {
        const handleOutsideClick = (e: MouseEvent) => {
            if (
                actionsMenuRef.current &&
                !actionsMenuRef.current.contains(e.target as Node)
            ) {
                setActionsMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    const allTasks = boardTasks;
    const topLevelTasks = useMemo(
        () => allTasks.filter((t) => !t.parent_task_id),
        [allTasks],
    );

    const getEffectiveStatus = (task: Task): ExtendedTaskStatus => {
        return extendedStatusMap[task.id] ?? task.status;
    };

    const getTaskLocks = (task: Task) => {
        const incoming = taskDependencies.filter((d) => d.taskId === task.id);
        const blocking: { dep: TaskDependency; predecessor: Task; reason: string }[] = [];
        for (const dep of incoming) {
            const pred = allTasks.find((t) => t.id === dep.predecessorId);
            if (!pred) continue;
            const predSt = getEffectiveStatus(pred);
            const predNotDone = predSt !== 'done' && predSt !== 'cancelled';
            const predNotStarted =
                predSt === 'backlog' || predSt === 'planned' || predSt === 'todo';

            if (dep.type === 'FS' && predNotDone) {
                blocking.push({
                    dep,
                    predecessor: pred,
                    reason: `Finish-to-Start: waiting for "${pred.title}" to finish`,
                });
            } else if (dep.type === 'SS' && predNotStarted) {
                blocking.push({
                    dep,
                    predecessor: pred,
                    reason: `Start-to-Start: waiting for "${pred.title}" to start`,
                });
            } else if (dep.type === 'FF' && predNotDone) {
                blocking.push({
                    dep,
                    predecessor: pred,
                    reason: `Finish-to-Finish: "${pred.title}" must finish too`,
                });
            } else if (dep.type === 'SF' && predNotStarted) {
                blocking.push({
                    dep,
                    predecessor: pred,
                    reason: `Start-to-Finish: waiting for "${pred.title}" to start`,
                });
            }
        }
        return {
            incoming,
            blocking,
            isLocked: blocking.length > 0,
        };
    };

    const filteredTopLevelTasks = useMemo(() => {
        const q = taskSearch.trim().toLowerCase();
        return topLevelTasks.filter((t) => {
            const eff = getEffectiveStatus(t);
            if (taskStatusFilter !== 'all' && eff !== taskStatusFilter) return false;
            if (q) {
                const matchTitle = t.title.toLowerCase().includes(q);
                const matchMilestone = (t.milestone?.title ?? '').toLowerCase().includes(q);
                const matchAssignee = (t.assignee?.name ?? '').toLowerCase().includes(q);
                if (!matchTitle && !matchMilestone && !matchAssignee) return false;
            }
            return true;
        });
    }, [topLevelTasks, taskSearch, taskStatusFilter, extendedStatusMap]);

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
        () => topLevelTasks.filter((t) => getEffectiveStatus(t) === 'done').length,
        [topLevelTasks, extendedStatusMap],
    );

    const parsedHourlyRate = Math.max(0, Number(hourlyRate || 0));
    const timerHoursDecimal = Number((timerSeconds / 3600).toFixed(2));
    const timerBillablePreview = (timerSeconds / 3600) * parsedHourlyRate;
    const totalBillablePreview = totalLoggedHours * parsedHourlyRate;

    const handleNavigateTab = (tab: string) => {
        const normalized = tab.toLowerCase();
        if (normalized === 'raid') {
            setActiveTab('risks');
            return;
        }
        if (normalized === 'time_entries' || normalized === 'time tracking') {
            setActiveTab('time');
            return;
        }
        const validTabs: WorkspaceTab[] = [
            'overview',
            'discussion',
            'tasks',
            'activity',
            'gantt',
            'calendar',
            'timeline',
            'milestones',
            'time',
            'resources',
            'finance',
            'risks',
            'issues',
            'meetings',
            'files',
            'reports',
        ];
        if (validTabs.includes(normalized as WorkspaceTab)) {
            setActiveTab(normalized as WorkspaceTab);
        }
    };

    const handleExportProject = () => {
        setActionsMenuOpen(false);
        const rows = [
            ['Task Title', 'Status', 'Priority', 'Phase', 'Due Date', 'Assignee', 'Estimated Hours'],
            ...topLevelTasks.map((t) => [
                `"${(t.title || '').replace(/"/g, '""')}"`,
                getEffectiveStatus(t),
                t.priority,
                `"${(t.milestone?.title || '').replace(/"/g, '""')}"`,
                t.due_date ? t.due_date.slice(0, 10) : '',
                `"${(t.assignee?.name || '').replace(/"/g, '""')}"`,
                String(t.estimated_hours ?? 0),
            ]),
        ];
        const csv = rows.map((r) => r.join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-tasks.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleArchiveProject = () => {
        setActionsMenuOpen(false);
        if (!canEdit) return;
        if (!window.confirm(`Archive "${project.name}" (move status to On Hold)?`)) return;
        router.put(
            `/projects/${project.id}`,
            { name: project.name, status: 'on_hold' },
            { preserveScroll: true },
        );
    };

    // Quick-add Task Modal form
    const newTaskForm = useForm({
        title: '',
        description: '',
        status: 'todo' as ExtendedTaskStatus,
        priority: 'medium' as PriorityLevel,
        milestone_id: '',
        assignee_id: '',
        due_date: '',
        estimated_hours: '2',
        tags_text: '',
    });

    const openNewTaskModal = (defaultStatus: ExtendedTaskStatus = 'todo') => {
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
        const meta = getStatusMeta(newTaskForm.data.status);
        newTaskForm.transform((data) => ({
            title: data.title,
            description: data.description || null,
            status: meta.backendStatus,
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

    const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null);
    const [editProjectOpen, setEditProjectOpen] = useState(false);
    const editProjectForm = useForm({
        name: project.name,
        description: project.description ?? '',
        status: project.status as ProjectStatus,
        priority: project.priority as PriorityLevel,
        budget: String(project.budget ?? 0),
        start_date: project.start_date ? project.start_date.slice(0, 10) : '',
        due_date: project.due_date ? project.due_date.slice(0, 10) : '',
        owner_id: project.owner_id ? String(project.owner_id) : '',
    });

    const openEditProjectModal = () => {
        editProjectForm.setData({
            name: project.name,
            description: project.description ?? '',
            status: project.status as ProjectStatus,
            priority: project.priority as PriorityLevel,
            budget: String(project.budget ?? 0),
            start_date: project.start_date ? project.start_date.slice(0, 10) : '',
            due_date: project.due_date ? project.due_date.slice(0, 10) : '',
            owner_id: project.owner_id ? String(project.owner_id) : '',
        });
        setEditProjectOpen(true);
    };

    const handleUpdateProject = (e: React.FormEvent) => {
        e.preventDefault();
        editProjectForm.transform((data) => ({
            name: data.name.trim(),
            description: data.description || null,
            status: data.status,
            priority: data.priority,
            budget: Number(data.budget || 0),
            start_date: data.start_date || null,
            due_date: data.due_date || null,
            owner_id: data.owner_id ? Number(data.owner_id) : null,
        }));
        editProjectForm.put(`/projects/${project.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditProjectOpen(false),
        });
    };

    const handleQuickStatusChange = (nextStatus: ProjectStatus) => {
        if (!canEdit || nextStatus === project.status) return;
        setActionsMenuOpen(false);
        router.put(
            `/projects/${project.id}`,
            { status: nextStatus },
            { preserveScroll: true },
        );
    };
    const editMilestoneForm = useForm({
        title: '',
        due_date: '',
        completed: false,
    });

    const openEditMilestoneModal = (milestone: Milestone) => {
        setEditingMilestone(milestone);
        editMilestoneForm.setData({
            title: milestone.title,
            due_date: milestone.due_date ? milestone.due_date.slice(0, 10) : '',
            completed: Boolean(milestone.completed),
        });
    };

    const handleUpdateMilestone = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingMilestone) return;
        editMilestoneForm.transform((data) => ({
            title: data.title.trim(),
            due_date: data.due_date || null,
            completed: Boolean(data.completed),
        }));
        editMilestoneForm.patch(`/milestones/${editingMilestone.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditingMilestone(null),
        });
    };

    // Time entry form
    const timeForm = useForm({
        task_id: '',
        hours: '1.0',
        is_billable: true,
        logged_at: new Date().toISOString().slice(0, 10),
        note: '',
    });

    const handleLogTime = (e: React.FormEvent) => {
        e.preventDefault();
        timeForm.transform((data) => ({
            task_id: data.task_id ? Number(data.task_id) : null,
            hours: Number(data.hours),
            is_billable: Boolean(data.is_billable),
            logged_at: data.logged_at || new Date().toISOString().slice(0, 10),
            note: data.note || null,
        }));
        timeForm.post(`/projects/${project.id}/time-entries`, {
            preserveScroll: true,
            onSuccess: () => {
                timeForm.setData({
                    task_id: '',
                    hours: '1.0',
                    is_billable: true,
                    logged_at: new Date().toISOString().slice(0, 10),
                    note: '',
                });
            },
        });
    };

    const handleStopAndLogTimer = () => {
        if (!canEdit || timerSeconds === 0 || timerSubmitting) return;
        setTimerRunning(false);
        setTimerSubmitting(true);
        const loggedHours = Math.max(0.25, Number((timerSeconds / 3600).toFixed(2)));
        router.post(
            `/projects/${project.id}/time-entries`,
            {
                task_id: timerTaskId ? Number(timerTaskId) : null,
                hours: loggedHours,
                logged_at: new Date().toISOString().slice(0, 10),
                note: timerNote.trim() || `Live timer (${formatTimerClock(timerSeconds)})`,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setTimerSeconds(0);
                    setTimerNote('');
                },
                onFinish: () => setTimerSubmitting(false),
            },
        );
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

    // Task status change & Drag-and-Drop (intercepts Review / Done / Blocked transitions for review notes & files!)
    const updateTaskStatus = (
        taskId: number,
        status: ExtendedTaskStatus,
        bypassGate = false,
    ) => {
        if (!canEdit) return;
        const targetTask = allTasks.find((t) => t.id === taskId);
        const currentEff = targetTask ? getEffectiveStatus(targetTask) : null;

        if (targetTask && currentEff === status) return;

        const isTopLevel = targetTask ? !targetTask.parent_task_id : false;
        const requiresReviewGate =
            !bypassGate &&
            isTopLevel &&
            (['review', 'testing', 'client_review', 'done', 'blocked'].includes(
                status,
            ) ||
                ((currentEff === 'review' ||
                    currentEff === 'testing' ||
                    currentEff === 'client_review') &&
                    status === 'in_progress'));

        if (requiresReviewGate) {
            setSelectedTaskId(taskId);
            setPendingTaskTargetStatus(status);
            return;
        }

        const meta = getStatusMeta(status);
        const snapshotTasks = boardTasks;
        const snapshotExt = extendedStatusMap;

        setExtendedStatusMap((prev) => ({
            ...prev,
            [taskId]: status,
        }));
        setBoardTasks((prev) =>
            prev.map((t) =>
                t.id === taskId
                    ? { ...t, status: meta.backendStatus }
                    : t.subtasks?.some((s) => s.id === taskId)
                      ? {
                            ...t,
                            subtasks: t.subtasks.map((s) =>
                                s.id === taskId
                                    ? { ...s, status: meta.backendStatus }
                                    : s,
                            ),
                        }
                      : t,
            ),
        );
        setRecentlyMovedTaskId(taskId);
        setTimeout(() => {
            setRecentlyMovedTaskId((cur) => (cur === taskId ? null : cur));
        }, 400);

        axios
            .patch(`/tasks/${taskId}/status`, {
                status: meta.backendStatus,
                display_status: status,
            })
            .catch(() => {
                setBoardTasks(snapshotTasks);
                setExtendedStatusMap(snapshotExt);
            });
    };

    // Task Detail Drawer forms
    const editTaskForm = useForm({
        title: '',
        description: '',
        status: 'todo' as ExtendedTaskStatus,
        priority: 'medium' as PriorityLevel,
        assignee_id: '',
        milestone_id: '',
        due_date: '',
        estimated_hours: '0',
        is_billable: true,
        hourly_rate: '',
        fixed_amount: '',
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
            status: getEffectiveStatus(selectedTask),
            priority: selectedTask.priority,
            assignee_id: selectedTask.assignee_id ? String(selectedTask.assignee_id) : '',
            milestone_id: selectedTask.milestone_id ? String(selectedTask.milestone_id) : '',
            due_date: selectedTask.due_date ? selectedTask.due_date.slice(0, 10) : '',
            estimated_hours: String(selectedTask.estimated_hours ?? 0),
            is_billable: selectedTask.is_billable !== false,
            hourly_rate:
                selectedTask.hourly_rate != null ? String(selectedTask.hourly_rate) : '',
            fixed_amount:
                selectedTask.fixed_amount != null ? String(selectedTask.fixed_amount) : '',
            tags_text: (selectedTask.tags ?? []).join(', '),
        });
        editTaskForm.clearErrors();
        setNewDepPredecessorId('');
    }, [selectedTask?.id, selectedTask?.updated_at]);

    const handleSaveTaskDetail = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTask || !canEdit) return;
        const extStatus = editTaskForm.data.status;
        const meta = getStatusMeta(extStatus);
        setExtendedStatusMap((prev) => ({
            ...prev,
            [selectedTask.id]: extStatus,
        }));
        editTaskForm.transform((data) => ({
            title: data.title,
            description: data.description || null,
            status: meta.backendStatus,
            priority: data.priority,
            assignee_id: data.assignee_id ? Number(data.assignee_id) : null,
            milestone_id: data.milestone_id ? Number(data.milestone_id) : null,
            due_date: data.due_date || null,
            estimated_hours: Number(data.estimated_hours || 0),
            is_billable: Boolean(data.is_billable),
            hourly_rate: data.hourly_rate ? Number(data.hourly_rate) : null,
            fixed_amount: data.fixed_amount ? Number(data.fixed_amount) : null,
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

    const handleAddDependency = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTask || !newDepPredecessorId) return;
        const predId = Number(newDepPredecessorId);
        if (predId === selectedTask.id) return;
        const exists = taskDependencies.some(
            (d) =>
                d.taskId === selectedTask.id &&
                d.predecessorId === predId &&
                d.type === newDepType,
        );
        if (exists) return;
        setTaskDependencies((prev) => [
            ...prev,
            {
                id: `${selectedTask.id}-${predId}-${newDepType}-${Date.now()}`,
                taskId: selectedTask.id,
                predecessorId: predId,
                type: newDepType,
            },
        ]);
        setNewDepPredecessorId('');
    };

    const handleRemoveDependency = (depId: string) => {
        setTaskDependencies((prev) => prev.filter((d) => d.id !== depId));
    };

    // Shared renderers for Calendar, Timeline, Gantt views (used in both Tasks multi-view & top-level tabs)
    const renderTaskCalendar = (tasksToRender: Task[]) => {
        const year = calendarMonth.getFullYear();
        const month = calendarMonth.getMonth();
        const firstDay = new Date(year, month, 1);
        const startWeekday = firstDay.getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const monthLabel = calendarMonth.toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
        });

        const cells: (number | null)[] = [];
        for (let i = 0; i < startWeekday; i++) cells.push(null);
        for (let d = 1; d <= daysInMonth; d++) cells.push(d);
        while (cells.length % 7 !== 0) cells.push(null);

        const tasksByDay = new Map<string, Task[]>();
        tasksToRender.forEach((t) => {
            if (!t.due_date) return;
            const key = t.due_date.slice(0, 10);
            const list = tasksByDay.get(key) ?? [];
            list.push(t);
            tasksByDay.set(key, list);
        });

        const milestonesByDay = new Map<string, Milestone[]>();
        milestones.forEach((m) => {
            if (!m.due_date) return;
            const key = m.due_date.slice(0, 10);
            const list = milestonesByDay.get(key) ?? [];
            list.push(m);
            milestonesByDay.set(key, list);
        });

        const todayStr = new Date().toISOString().slice(0, 10);

        return (
            <div className="polaris-card overflow-hidden p-4">
                <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 text-[#102D84]" />
                        <h3 className="text-[15px] font-semibold text-[#181818]">
                            {monthLabel}
                        </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() =>
                                setCalendarMonth(new Date(year, month - 1, 1))
                            }
                            className="rounded-lg border border-[#D8DDE6] bg-white p-1.5 text-[#444444] hover:bg-[#F3F3F3]"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                const now = new Date();
                                setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                            }}
                            className="rounded-lg border border-[#D8DDE6] bg-white px-2.5 py-1 text-[12px] font-medium text-[#181818] hover:bg-[#F3F3F3]"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                setCalendarMonth(new Date(year, month + 1, 1))
                            }
                            className="rounded-lg border border-[#D8DDE6] bg-white p-1.5 text-[#444444] hover:bg-[#F3F3F3]"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-7 border-b border-[#E5E7EB] bg-[#F8FAFC] text-center text-[11px] font-semibold uppercase tracking-wider text-[#444444]">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                        <div key={d} className="py-2">
                            {d}
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-7 divide-x divide-y divide-[#E5E7EB] border-x border-b border-[#E5E7EB]">
                    {cells.map((day, idx) => {
                        if (day === null) {
                            return (
                                <div
                                    key={`empty-${idx}`}
                                    className="min-h-[96px] bg-[#F9FAFB]"
                                />
                            );
                        }
                        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                        const dayTasks = tasksByDay.get(dateKey) ?? [];
                        const dayMilestones = milestonesByDay.get(dateKey) ?? [];
                        const isToday = dateKey === todayStr;

                        return (
                            <div
                                key={dateKey}
                                className={`min-h-[96px] p-1.5 ${
                                    isToday ? 'bg-[#EEF4FF]/60' : 'bg-white'
                                }`}
                            >
                                <div className="mb-1 flex items-center justify-between">
                                    <span
                                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
                                            isToday
                                                ? 'bg-[#102D84] text-white'
                                                : 'text-[#444444]'
                                        }`}
                                    >
                                        {day}
                                    </span>
                                </div>
                                <div className="space-y-1">
                                    {dayMilestones.map((m) => (
                                        <div
                                            key={`ms-${m.id}`}
                                            className="truncate rounded bg-[#FFF1D0] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#66460D]"
                                            title={`Milestone: ${m.title}`}
                                        >
                                            <Flag className="mr-1 inline h-2.5 w-2.5" />
                                            {m.title}
                                        </div>
                                    ))}
                                    {dayTasks.map((t) => {
                                        const eff = getEffectiveStatus(t);
                                        const locks = getTaskLocks(t);
                                        return (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => setSelectedTaskId(t.id)}
                                                className={`flex w-full items-center gap-1 truncate rounded border px-1.5 py-0.5 text-left text-[10.5px] font-medium transition hover:border-[#102D84] ${
                                                    eff === 'done'
                                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 line-through'
                                                        : eff === 'blocked'
                                                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                                                          : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#181818]'
                                                }`}
                                                title={t.title}
                                            >
                                                {locks.isLocked && (
                                                    <Lock className="h-2.5 w-2.5 shrink-0 text-rose-600" />
                                                )}
                                                <span className="truncate">{t.title}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    };

    const renderTaskTimeline = (tasksToRender: Task[]) => {
        const grouped = new Map<string, { label: string; dueDate?: string | null; tasks: Task[] }>();
        milestones.forEach((m) => {
            grouped.set(`ms-${m.id}`, {
                label: m.title,
                dueDate: m.due_date,
                tasks: [],
            });
        });
        grouped.set('unassigned', { label: 'General / Unassigned Phase', tasks: [] });

        tasksToRender.forEach((t) => {
            const key = t.milestone_id && grouped.has(`ms-${t.milestone_id}`)
                ? `ms-${t.milestone_id}`
                : 'unassigned';
            grouped.get(key)!.tasks.push(t);
        });

        const sections = Array.from(grouped.entries()).filter(
            ([key, val]) => val.tasks.length > 0 || key !== 'unassigned',
        );

        return (
            <div className="space-y-4">
                {sections.length === 0 ? (
                    <div className="polaris-card py-12 text-center text-[14px] text-[var(--crm-text-muted)]">
                        No timeline items yet.
                    </div>
                ) : (
                    sections.map(([key, group]) => {
                        const doneCount = group.tasks.filter(
                            (t) => getEffectiveStatus(t) === 'done',
                        ).length;
                        const pct =
                            group.tasks.length > 0
                                ? Math.round((doneCount / group.tasks.length) * 100)
                                : 0;

                        return (
                            <div key={key} className="polaris-card p-4">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
                                    <div className="flex items-center gap-2">
                                        <GitBranch className="h-4 w-4 text-[#102D84]" />
                                        <h4 className="text-[14px] font-semibold text-[#181818]">
                                            {group.label}
                                        </h4>
                                        {group.dueDate && (
                                            <span className="rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#102D84]">
                                                Target {formatDate(group.dueDate)}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2 text-[12px] text-[#444444]">
                                        <span className="tabular-nums">
                                            {doneCount}/{group.tasks.length} done ({pct}%)
                                        </span>
                                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#E5E7EB]">
                                            <div
                                                className="h-full rounded-full bg-[#102D84]"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {group.tasks.length === 0 ? (
                                    <p className="text-[12.5px] text-[#6B7280]">
                                        No tasks linked to this milestone yet.
                                    </p>
                                ) : (
                                    <div className="relative space-y-2 pl-5 before:absolute before:bottom-2 before:left-2 before:top-2 before:w-0.5 before:bg-[#D8DDE6]">
                                        {[...group.tasks]
                                            .sort((a, b) =>
                                                (a.due_date ?? '9999').localeCompare(
                                                    b.due_date ?? '9999',
                                                ),
                                            )
                                            .map((task) => {
                                                const eff = getEffectiveStatus(task);
                                                const locks = getTaskLocks(task);
                                                const overdue = isTaskOverdue(task, eff);

                                                return (
                                                    <div
                                                        key={task.id}
                                                        onClick={() => setSelectedTaskId(task.id)}
                                                        className="relative cursor-pointer rounded-lg border border-[#E5E7EB] bg-white p-3 transition hover:border-[#102D84]"
                                                    >
                                                        <span
                                                            className={`absolute -left-[17px] top-4 h-2.5 w-2.5 rounded-full border-2 border-white ${
                                                                eff === 'done'
                                                                    ? 'bg-emerald-500'
                                                                    : eff === 'blocked'
                                                                      ? 'bg-rose-500'
                                                                      : 'bg-[#102D84]'
                                                            }`}
                                                        />
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="text-[13px] font-semibold text-[#181818]">
                                                                    {task.title}
                                                                </span>
                                                                <ExtendedTaskStatusBadge status={eff} />
                                                                <PriorityBadge priority={task.priority} />
                                                                {locks.isLocked && (
                                                                    <span
                                                                        title={locks.blocking
                                                                            .map((b) => b.reason)
                                                                            .join('\n')}
                                                                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700"
                                                                    >
                                                                        <Lock className="h-2.5 w-2.5" />
                                                                        Locked ({locks.blocking.length})
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-3 text-[12px]">
                                                                {task.assignee && (
                                                                    <span className="text-[#444444]">
                                                                        {task.assignee.name}
                                                                    </span>
                                                                )}
                                                                <span
                                                                    className={
                                                                        overdue
                                                                            ? 'font-semibold text-[#BA0517]'
                                                                            : 'text-[#6B7280]'
                                                                    }
                                                                >
                                                                    {formatDate(task.due_date)}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        );
    };

    const renderTaskGantt = (tasksToRender: Task[]) => {
        const parseDay = (s?: string | null) => {
            if (!s) return null;
            const d = new Date(s.slice(0, 10) + 'T00:00:00');
            return Number.isNaN(d.getTime()) ? null : d;
        };

        const dates: number[] = [];
        const pStart = parseDay(project.start_date);
        const pDue = parseDay(project.due_date);
        if (pStart) dates.push(pStart.getTime());
        if (pDue) dates.push(pDue.getTime());
        tasksToRender.forEach((t) => {
            const c = parseDay(t.created_at);
            const d = parseDay(t.due_date);
            if (c) dates.push(c.getTime());
            if (d) dates.push(d.getTime());
        });
        milestones.forEach((m) => {
            const d = parseDay(m.due_date);
            if (d) dates.push(d.getTime());
        });

        const nowMs = Date.now();
        const minMs = dates.length > 0 ? Math.min(...dates) : nowMs - 7 * 86400000;
        const maxMs = Math.max(
            dates.length > 0 ? Math.max(...dates) : nowMs + 21 * 86400000,
            minMs + 14 * 86400000,
        );
        const spanMs = Math.max(maxMs - minMs, 86400000);

        const toPercent = (ms: number) =>
            Math.max(0, Math.min(100, ((ms - minMs) / spanMs) * 100));

        return (
            <div className="polaris-card overflow-hidden p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <BarChart3 className="h-4 w-4 text-[#102D84]" />
                        <h3 className="text-[14px] font-semibold text-[#181818]">
                            Project Gantt Schedule
                        </h3>
                    </div>
                    <div className="flex items-center gap-3 text-[11.5px] text-[#444444]">
                        <span>{new Date(minMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                        <span>&rarr;</span>
                        <span>{new Date(maxMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    </div>
                </div>

                {tasksToRender.length === 0 ? (
                    <div className="py-10 text-center text-[13px] text-[var(--crm-text-muted)]">
                        Add tasks with due dates to visualize the Gantt chart.
                    </div>
                ) : (
                    <div className="space-y-2 overflow-x-auto">
                        <div className="min-w-[680px]">
                            <div className="mb-2 grid grid-cols-12 border-b border-[#E5E7EB] pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                                <div className="col-span-4">Task &amp; Dependencies</div>
                                <div className="col-span-2">Status</div>
                                <div className="col-span-6">Schedule Bar</div>
                            </div>

                            <div className="divide-y divide-[#F3F4F6]">
                                {tasksToRender.map((task) => {
                                    const eff = getEffectiveStatus(task);
                                    const locks = getTaskLocks(task);
                                    const startMs =
                                        parseDay(task.created_at)?.getTime() ?? minMs;
                                    const endMs = Math.max(
                                        parseDay(task.due_date)?.getTime() ??
                                            startMs + 3 * 86400000,
                                        startMs + 86400000,
                                    );
                                    const leftPct = toPercent(startMs);
                                    const widthPct = Math.max(
                                        4,
                                        toPercent(endMs) - leftPct,
                                    );

                                    const barColor =
                                        eff === 'done'
                                            ? 'bg-emerald-500'
                                            : eff === 'blocked'
                                              ? 'bg-rose-500'
                                              : eff === 'in_progress'
                                                ? 'bg-[#102D84]'
                                                : eff === 'review' ||
                                                    eff === 'testing' ||
                                                    eff === 'client_review'
                                                  ? 'bg-amber-500'
                                                  : 'bg-sky-500';

                                    return (
                                        <div
                                            key={task.id}
                                            onClick={() => setSelectedTaskId(task.id)}
                                            className="grid cursor-pointer grid-cols-12 items-center gap-2 py-2 hover:bg-[#F8FAFC]"
                                        >
                                            <div className="col-span-4 pr-2">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="truncate text-[12.5px] font-medium text-[#181818]">
                                                        {task.title}
                                                    </span>
                                                    {locks.isLocked && (
                                                        <span
                                                            title={locks.blocking
                                                                .map((b) => b.reason)
                                                                .join('\n')}
                                                            className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700"
                                                        >
                                                            <Lock className="h-2.5 w-2.5" />
                                                            {locks.blocking.map((b) => b.dep.type).join(',')}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-[#6B7280]">
                                                    {task.assignee?.name ?? 'Unassigned'} &middot;{' '}
                                                    {formatDate(task.due_date)}
                                                </div>
                                            </div>
                                            <div className="col-span-2">
                                                <ExtendedTaskStatusBadge status={eff} />
                                            </div>
                                            <div className="col-span-6">
                                                <div className="relative h-6 rounded bg-[#F1F5F9]">
                                                    <div
                                                        className={`absolute top-1 h-4 rounded ${barColor} opacity-90 transition-all`}
                                                        style={{
                                                            left: `${leftPct}%`,
                                                            width: `${widthPct}%`,
                                                        }}
                                                        title={`${task.title} (${formatDate(task.due_date)})`}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const renderTaskCard = (task: Task) => {
        const effStatus = getEffectiveStatus(task);
        const subtasks = getSubtasks(task);
        const subtasksDone = subtasks.filter((st) => getEffectiveStatus(st) === 'done').length;
        const overdue = isTaskOverdue(task, effStatus);
        const locks = getTaskLocks(task);

        return (
            <div
                key={task.id}
                draggable={canEdit}
                onDragStart={() => setDraggingTaskId(task.id)}
                onDragEnd={() => {
                    setDraggingTaskId(null);
                    setDragOverColumn(null);
                }}
                onClick={() => setSelectedTaskId(task.id)}
                className={`cursor-pointer rounded-lg border border-[#E5E7EB] bg-white p-2.5 shadow-2xs transition-all duration-200 ease-out hover:border-[#102D84] ${
                    draggingTaskId === task.id
                        ? 'scale-[0.97] rotate-[1deg] opacity-40 shadow-md'
                        : ''
                } ${
                    recentlyMovedTaskId === task.id
                        ? 'crm-live-enter ring-2 ring-[#102D84]/60'
                        : ''
                }`}
            >
                <div className="flex items-center justify-between gap-1.5">
                    <PriorityBadge priority={task.priority} />
                    {canEdit && (
                        <select
                            value={effStatus}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                                updateTaskStatus(
                                    task.id,
                                    e.target.value as ExtendedTaskStatus,
                                )
                            }
                            className="rounded border border-[#D8DDE6] bg-white px-1 py-0.5 text-[10.5px] text-[#181818] focus:border-[#102D84] focus:outline-none"
                        >
                            {EXTENDED_TASK_STATUSES.map((c) => (
                                <option key={c.status} value={c.status}>
                                    {c.label}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <h4 className="mt-1.5 text-[13px] font-semibold leading-snug text-[#181818]">
                    {task.title}
                </h4>

                {locks.isLocked && (
                    <div
                        title={locks.blocking.map((b) => b.reason).join('\n')}
                        className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700"
                    >
                        <Lock className="h-2.5 w-2.5" />
                        <span>
                            Locked by {locks.blocking[0].predecessor.title.slice(0, 18)}
                            {locks.blocking[0].predecessor.title.length > 18 ? '…' : ''} (
                            {locks.blocking[0].dep.type})
                        </span>
                    </div>
                )}

                {task.milestone && (
                    <p className="mt-1 truncate text-[11.5px] font-medium text-[#102D84]">
                        <Flag className="mr-1 inline h-2.5 w-2.5" />
                        {task.milestone.title}
                    </p>
                )}

                <div className="mt-2 flex items-center justify-between border-t border-[#F3F3F3] pt-1.5 text-[11px] text-[#444444]">
                    <div className="flex items-center gap-2">
                        {subtasks.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                                <CheckCircle2 className="h-3 w-3" />
                                {subtasksDone}/{subtasks.length}
                            </span>
                        )}
                        {(task.comments?.length ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                                <MessageSquare className="h-3 w-3" />
                                {task.comments?.length}
                            </span>
                        )}
                        {(task.files?.length ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 tabular-nums text-[#102D84]">
                                <Paperclip className="h-3 w-3" />
                                {task.files?.length}
                            </span>
                        )}
                        {task.due_date && (
                            <span
                                className={
                                    overdue
                                        ? 'font-semibold text-[#BA0517]'
                                        : 'text-[#444444]'
                                }
                            >
                                {formatDate(task.due_date)}
                            </span>
                        )}
                    </div>

                    {task.assignee && (
                        <span
                            title={task.assignee.name}
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                            style={{
                                backgroundColor:
                                    task.assignee.avatar_color || '#102D84',
                            }}
                        >
                            {initials(task.assignee.name)}
                        </span>
                    )}
                </div>
            </div>
        );
    };

    const totalDiscussionComments = useMemo(
        () =>
            discussionsState.reduce(
                (sum, d) => sum + 1 + (d.replies?.length ?? 0),
                0,
            ),
        [discussionsState],
    );

    const workspaceTabs: { id: WorkspaceTab; label: string; count?: number }[] = [
        { id: 'overview', label: 'Overview' },
        { id: 'discussion', label: 'Discussion', count: totalDiscussionComments },
        { id: 'tasks', label: 'Tasks', count: topLevelTasks.length },
        { id: 'activity', label: 'Activity', count: activities.length },
        { id: 'gantt', label: 'Gantt' },
        { id: 'calendar', label: 'Calendar' },
        { id: 'timeline', label: 'Timeline' },
        { id: 'milestones', label: 'Milestones', count: milestones.length },
        { id: 'time', label: 'Time Tracking', count: timeEntries.length },
        { id: 'resources', label: 'Resources', count: members.length },
        { id: 'finance', label: 'Finance' },
        { id: 'risks', label: 'Risks' },
        { id: 'issues', label: 'Issues' },
        { id: 'meetings', label: 'Meetings' },
        { id: 'files', label: 'Files', count: files.length },
        { id: 'reports', label: 'Reports' },
    ];

    return (
        <AppLayout
            title={project.number ? `${project.number}: ${project.name}` : project.name}
            headerIcon={<FolderKanban className="h-4 w-4 text-white" />}
            copilotContext={{ type: 'project', id: project.id, label: project.number ? `${project.number}: ${project.name}` : project.name }}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/projects"
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium text-[#444444] transition hover:bg-[#E5E7EB]/60 hover:text-[#102D84]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Portfolio
                    </Link>

                    <button
                        type="button"
                        onClick={() => setAiSidebarOpen((v) => !v)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition ${
                            aiSidebarOpen
                                ? 'border-[#102D84] bg-[#EEF4FF] text-[#102D84]'
                                : 'border-[#747474] bg-white text-[#181818] hover:bg-[#F3F3F3]'
                        }`}
                    >
                        <Bot className="h-3.5 w-3.5" />
                        {aiSidebarOpen ? 'Hide AI Sidebar' : 'AI Sidebar'}
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            openAiCopilot({
                                type: 'project',
                                id: project.id,
                                label: project.name,
                                autoSummarize: true,
                            })
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                    >
                        <Sparkles className="h-3.5 w-3.5 text-[#102D84]" />
                        AI Summary
                    </button>

                    {canEdit && (
                        <>
                            <button
                                type="button"
                                onClick={() => openNewTaskModal('todo')}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#102D84] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#0B2060]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                New Task
                            </button>

                            <div className="relative" ref={actionsMenuRef}>
                                <button
                                    type="button"
                                    onClick={() => setActionsMenuOpen((o) => !o)}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3 text-[12.5px] font-semibold text-[#181818] transition hover:bg-[#F3F3F3]"
                                >
                                    <span>Actions</span>
                                    <ChevronDown
                                        className={`h-3.5 w-3.5 transition-transform ${
                                            actionsMenuOpen ? 'rotate-180' : ''
                                        }`}
                                    />
                                </button>

                                {actionsMenuOpen && (
                                    <div className="absolute left-0 top-full z-40 mt-1.5 w-60 max-w-[calc(100vw-24px)] rounded-xl border border-[#D8DDE6] bg-white p-1.5 shadow-xl sm:left-auto sm:right-0">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setActionsMenuOpen(false);
                                                openEditProjectModal();
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[#181818] transition hover:bg-[#F3F3F3]"
                                        >
                                            <Pencil className="h-3.5 w-3.5 text-[#102D84]" />
                                            <span>Edit Project</span>
                                        </button>

                                        <div className="my-1 border-t border-[#E5E7EB] px-2.5 pt-1.5 pb-1">
                                            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                                                Update Status
                                            </div>
                                            <div className="grid grid-cols-2 gap-1">
                                                {(
                                                    [
                                                        { key: 'planning', label: 'Planning' },
                                                        { key: 'active', label: 'Active' },
                                                        { key: 'on_hold', label: 'On Hold' },
                                                        { key: 'completed', label: 'Completed' },
                                                    ] as const
                                                ).map((st) => (
                                                    <button
                                                        key={st.key}
                                                        type="button"
                                                        onClick={() => handleQuickStatusChange(st.key)}
                                                        className={`rounded-md px-2 py-1 text-left text-[11px] font-medium transition ${
                                                            project.status === st.key
                                                                ? 'bg-[#102D84] text-white'
                                                                : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB]'
                                                        }`}
                                                    >
                                                        {st.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="my-1 border-t border-[#E5E7EB]" />

                                        <button
                                            type="button"
                                            disabled={
                                                aiGenerating ||
                                                (aiQuota?.remaining ?? 0) < 2
                                            }
                                            onClick={() => {
                                                setActionsMenuOpen(false);
                                                handleAiGenerate();
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[#6B21A8] transition hover:bg-[#F3E8FF] disabled:opacity-50"
                                        >
                                            {aiGenerating ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Sparkles className="h-3.5 w-3.5" />
                                            )}
                                            <span>
                                                {aiGenerating
                                                    ? 'Generating...'
                                                    : 'Generate Tasks & Milestones'}
                                            </span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setActionsMenuOpen(false);
                                                setInvoiceTimeOpen(true);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[#0C5132] transition hover:bg-[#CDFEE1]/60"
                                        >
                                            <Receipt className="h-3.5 w-3.5" />
                                            <span>Invoice Time</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={handleExportProject}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[#181818] transition hover:bg-[#F3F3F3]"
                                        >
                                            <Download className="h-3.5 w-3.5 text-[#444444]" />
                                            <span>Export Project</span>
                                        </button>

                                        <div className="my-1 border-t border-[#E5E7EB]" />

                                        <button
                                            type="button"
                                            onClick={handleArchiveProject}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[#8E1F0B] transition hover:bg-[#FEE8EB]"
                                        >
                                            <Archive className="h-3.5 w-3.5" />
                                            <span>Archive Project</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            }
        >
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
                <div className="min-w-0 flex-1">
                    {/* Compact Project Metadata Strip */}
                    <div className="mb-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px]">
                            <div className="flex flex-wrap items-center gap-2">
                                {project.number && (
                                    <>
                                        <span className="font-mono text-[12px] font-bold text-[#102D84]">
                                            {project.number}
                                        </span>
                                        <span className="text-[#D8DDE6]">|</span>
                                    </>
                                )}
                                <span className="inline-flex items-center gap-1 text-[#444444]">
                                    Status:
                                    <ProjectStatusBadge status={project.status} size="sm" />
                                </span>
                                <span className="text-[#D8DDE6]">|</span>
                                <span className="inline-flex items-center gap-1 text-[#444444]">
                                    Priority:
                                    <PriorityBadge priority={project.priority} size="sm" />
                                </span>
                                {project.company && (
                                    <>
                                        <span className="text-[#D8DDE6]">|</span>
                                        <Link
                                            href={`/companies/${project.company.id}`}
                                            className="inline-flex items-center gap-1 font-medium text-[#181818] hover:text-[#102D84] hover:underline"
                                        >
                                            <Building2 className="h-3 w-3 text-[#444444]" />
                                            <span className="text-[#444444]">Client:</span>
                                            <span>{project.company.name}</span>
                                        </Link>
                                    </>
                                )}
                                {project.deal && (
                                    <>
                                        <span className="text-[#D8DDE6]">|</span>
                                        <Link
                                            href="/deals"
                                            className="inline-flex items-center gap-1 font-medium text-[#0C5132] hover:underline"
                                        >
                                            <Briefcase className="h-3 w-3" />
                                            <span>Linked Deal: {project.deal.title}</span>
                                        </Link>
                                    </>
                                )}
                            </div>

                            <div className="text-[12px] font-medium text-[#444444] tabular-nums">
                                Progress:{' '}
                                <strong className="text-[#181818]">
                                    {completedTasksCount} / {topLevelTasks.length}
                                </strong>{' '}
                                Tasks Completed
                            </div>
                        </div>

                        {/* Project Command Center (hidden on mobile when viewing Discussion for clean mobile density) */}
                        <div className={activeTab === 'discussion' ? 'hidden sm:block' : ''}>
                            <ProjectCommandCenter
                                project={project}
                                tasks={topLevelTasks}
                                milestones={milestones}
                                timeEntries={timeEntries}
                                members={members}
                                hourlyRate={parsedHourlyRate}
                                onSelectKpiTab={handleNavigateTab}
                            />
                        </div>
                    </div>

                    {/* Expanded Enterprise Workspace Tabs */}
                    <div className="mb-3 border-b border-[var(--crm-border)] pb-2">
                        {/* Mobile Tabs: Primary 4 + active overflow tab + More (...) dropdown */}
                        <div className="flex items-center justify-between gap-1 sm:hidden">
                            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                                {workspaceTabs
                                    .filter(
                                        (t, idx) =>
                                            idx < 4 || t.id === activeTab,
                                    )
                                    .map((tab) => {
                                        const active = activeTab === tab.id;
                                        return (
                                            <button
                                                key={tab.id}
                                                type="button"
                                                onClick={() => {
                                                    setActiveTab(tab.id);
                                                    setMobileTabsMoreOpen(false);
                                                }}
                                                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold transition ${
                                                    active
                                                        ? 'bg-[#102D84] text-white'
                                                        : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]'
                                                }`}
                                            >
                                                <span>{tab.label}</span>
                                                {typeof tab.count === 'number' && (
                                                    <span
                                                        className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                                                            active
                                                                ? 'bg-white/20 text-white'
                                                                : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                        }`}
                                                    >
                                                        {tab.count}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                            </div>

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (mobileTabsMoreOpen) {
                                        setMobileTabsMoreOpen(false);
                                        return;
                                    }
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setMobileTabsMorePos({
                                        top: rect.bottom + 6,
                                        left: Math.max(8, rect.right - 196),
                                    });
                                    setMobileTabsMoreOpen(true);
                                }}
                                aria-label="More project tabs"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                            >
                                <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {mobileTabsMoreOpen &&
                                mobileTabsMorePos &&
                                typeof document !== 'undefined' &&
                                createPortal(
                                    <div
                                        ref={mobileTabsMoreRef}
                                        style={{
                                            top: mobileTabsMorePos.top,
                                            left: mobileTabsMorePos.left,
                                        }}
                                        className="fixed z-[70] max-h-72 w-48 overflow-y-auto rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1 shadow-xl"
                                    >
                                        {workspaceTabs.slice(4).map((tab) => {
                                            const active = activeTab === tab.id;
                                            return (
                                                <button
                                                    key={tab.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveTab(tab.id);
                                                        setMobileTabsMoreOpen(false);
                                                    }}
                                                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-[12.5px] font-medium transition ${
                                                        active
                                                            ? 'bg-[#EEF4FF] font-semibold text-[#102D84]'
                                                            : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                    }`}
                                                >
                                                    <span>{tab.label}</span>
                                                    {typeof tab.count === 'number' && (
                                                        <span className="rounded-full bg-[var(--crm-surface-muted)] px-1.5 py-0.2 text-[10.5px] tabular-nums text-[var(--crm-text-muted)]">
                                                            {tab.count}
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>,
                                    document.body,
                                )}
                        </div>

                        {/* Desktop/Tablet Tabs */}
                        <div className="hidden flex-wrap items-center gap-1 sm:flex">
                            {workspaceTabs.map((tab) => {
                                const active = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12.5px] font-semibold transition ${
                                            active
                                                ? 'bg-[#102D84] text-white'
                                                : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        {tab.label}
                                        {typeof tab.count === 'number' && (
                                            <span
                                                className={`rounded-full px-1.5 py-0.2 text-[10.5px] tabular-nums ${
                                                    active
                                                        ? 'bg-white/20 text-white'
                                                        : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                {tab.count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* PMO MODULES: Overview, Resources, Finance, Risks, Issues, Meetings, Reports */}
                    {PMO_TABS.has(activeTab) && (
                        <>
                            <ProjectPmoModules
                                activeTab={activeTab as PmoModuleTab}
                                project={project}
                                tasks={topLevelTasks}
                                milestones={milestones}
                                timeEntries={timeEntries}
                                members={members}
                                hourlyRate={parsedHourlyRate}
                                billingMode={billingMode}
                                onBillingModeChange={setBillingMode}
                                onConvertToInvoice={() => setInvoiceTimeOpen(true)}
                                onNavigateTab={handleNavigateTab}
                            />
                            {activeTab === 'overview' && (
                                <div className="mt-4">
                                    <CustomFieldsCard
                                        entityType="project"
                                        entityId={project.id}
                                        canEdit={canEdit}
                                    />
                                </div>
                            )}
                        </>
                    )}

                    {/* TASKS TAB WITH 7-VIEW MULTI-VIEW SWITCHER */}
                    {activeTab === 'tasks' && (
                        <div className="space-y-3">
                            {/* Tasks Toolbar: Search, Status Filter, 7-View Switcher */}
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="text"
                                        value={taskSearch}
                                        onChange={(e) => setTaskSearch(e.target.value)}
                                        placeholder="Filter tasks..."
                                        className="w-44 rounded-lg border border-[#D8DDE6] bg-white px-2.5 py-1 text-[12.5px] text-[#181818] focus:border-[#102D84] focus:outline-none"
                                    />
                                    <select
                                        value={taskStatusFilter}
                                        onChange={(e) =>
                                            setTaskStatusFilter(
                                                e.target.value as ExtendedTaskStatus | 'all',
                                            )
                                        }
                                        className="rounded-lg border border-[#D8DDE6] bg-white px-2.5 py-1 text-[12.5px] text-[#181818] focus:border-[#102D84] focus:outline-none"
                                    >
                                        <option value="all">All Statuses</option>
                                        {EXTENDED_TASK_STATUSES.map((s) => (
                                            <option key={s.status} value={s.status}>
                                                {s.label}
                                            </option>
                                        ))}
                                    </select>

                                    {taskView === 'swimlane' && (
                                        <select
                                            value={swimlaneBy}
                                            onChange={(e) =>
                                                setSwimlaneBy(
                                                    e.target.value as
                                                        | 'assignee'
                                                        | 'priority'
                                                        | 'milestone',
                                                )
                                            }
                                            className="rounded-lg border border-[#D8DDE6] bg-white px-2.5 py-1 text-[12.5px] text-[#181818] focus:border-[#102D84] focus:outline-none"
                                        >
                                            <option value="assignee">Swimlane: Assignee</option>
                                            <option value="priority">Swimlane: Priority</option>
                                            <option value="milestone">Swimlane: Milestone</option>
                                        </select>
                                    )}
                                </div>

                                <div className="inline-flex flex-wrap rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                                    {(
                                        [
                                            { id: 'board', label: 'Board', icon: Columns3 },
                                            { id: 'list', label: 'List', icon: List },
                                            { id: 'table', label: 'Table', icon: Table2 },
                                            { id: 'calendar', label: 'Calendar', icon: CalendarDays },
                                            { id: 'timeline', label: 'Timeline', icon: GitBranch },
                                            { id: 'gantt', label: 'Gantt', icon: BarChart3 },
                                            { id: 'swimlane', label: 'Swimlane', icon: Layers },
                                        ] as {
                                            id: TaskViewMode;
                                            label: string;
                                            icon: React.ComponentType<{ className?: string }>;
                                        }[]
                                    ).map((v) => {
                                        const Icon = v.icon;
                                        return (
                                            <button
                                                key={v.id}
                                                type="button"
                                                onClick={() => setTaskView(v.id)}
                                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition ${
                                                    taskView === v.id
                                                        ? 'bg-[#102D84] text-white'
                                                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                }`}
                                            >
                                                <Icon className="h-3 w-3" />
                                                {v.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* VIEW 1: BOARD (10 Extended Status Columns) */}
                            {taskView === 'board' && (
                                <div className="flex gap-3 overflow-x-auto pb-2">
                                    {EXTENDED_TASK_STATUSES.map((col) => {
                                        const columnTasks = filteredTopLevelTasks.filter(
                                            (t) => getEffectiveStatus(t) === col.status,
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
                                                    if (
                                                        dragged &&
                                                        getEffectiveStatus(dragged) !== col.status
                                                    ) {
                                                        updateTaskStatus(dragged.id, col.status);
                                                    }
                                                    setDraggingTaskId(null);
                                                }}
                                                className={`flex min-h-[340px] w-[260px] shrink-0 flex-col rounded-[var(--crm-radius)] border border-t-2 bg-[var(--crm-surface-muted)] p-2.5 transition-all duration-200 ease-out ${col.accent} ${
                                                    isDropTarget
                                                        ? 'scale-[1.01] border-[#102D84] ring-2 ring-[#102D84]'
                                                        : 'border-[var(--crm-border)]'
                                                }`}
                                            >
                                                <div className="mb-2 flex items-center justify-between px-0.5">
                                                    <span className="inline-flex items-center rounded-full border border-[#D8DDE6] bg-white px-2.5 py-0.5 text-[12px] font-semibold text-[#181818]">
                                                        {col.label} ({columnTasks.length})
                                                    </span>
                                                    {canEdit && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openNewTaskModal(col.status)}
                                                            className="rounded-md p-1 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                            title={`Add task to ${col.label}`}
                                                        >
                                                            <Plus className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="flex-1 space-y-2">
                                                    {columnTasks.length === 0 ? (
                                                        <div className="rounded-lg border border-dashed border-[var(--crm-border)] py-6 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                            No tasks
                                                        </div>
                                                    ) : (
                                                        columnTasks.map(renderTaskCard)
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* VIEW 2: LIST */}
                            {taskView === 'list' && (
                                <div className="space-y-2">
                                    {filteredTopLevelTasks.length === 0 ? (
                                        <div className="polaris-card py-12 text-center text-[14px] text-[var(--crm-text-muted)]">
                                            No tasks match your filter.
                                        </div>
                                    ) : (
                                        filteredTopLevelTasks.map((task) => {
                                            const eff = getEffectiveStatus(task);
                                            const locks = getTaskLocks(task);
                                            const subtasks = getSubtasks(task);
                                            const subtasksDone = subtasks.filter(
                                                (st) => getEffectiveStatus(st) === 'done',
                                            ).length;
                                            const overdue = isTaskOverdue(task, eff);

                                            return (
                                                <div
                                                    key={task.id}
                                                    onClick={() => setSelectedTaskId(task.id)}
                                                    className="polaris-card flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:border-[#102D84]"
                                                >
                                                    <div className="flex min-w-0 flex-1 items-center gap-3">
                                                        <PriorityBadge priority={task.priority} />
                                                        <div className="min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="truncate text-[13.5px] font-semibold text-[#181818]">
                                                                    {task.title}
                                                                </span>
                                                                {locks.isLocked && (
                                                                    <span
                                                                        title={locks.blocking
                                                                            .map((b) => b.reason)
                                                                            .join('\n')}
                                                                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700"
                                                                    >
                                                                        <Lock className="h-2.5 w-2.5" />
                                                                        Locked ({locks.blocking.length})
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {task.milestone && (
                                                                <div className="mt-0.5 text-[11.5px] text-[#102D84]">
                                                                    {task.milestone.title}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div
                                                        className="flex flex-wrap items-center gap-3 text-[12px]"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        {subtasks.length > 0 && (
                                                            <span className="tabular-nums text-[#444444]">
                                                                {subtasksDone}/{subtasks.length} sub
                                                            </span>
                                                        )}
                                                        <span className="tabular-nums text-[#444444]">
                                                            {Number(task.logged_hours || 0).toFixed(1)}/
                                                            {Number(task.estimated_hours || 0).toFixed(1)}h
                                                        </span>
                                                        {task.invoice_id ? (
                                                            <Badge variant="indigo" size="sm">
                                                                Invoiced
                                                            </Badge>
                                                        ) : task.is_billable === false ? (
                                                            <Badge variant="neutral" size="sm">
                                                                Non-Billable
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="emerald" size="sm">
                                                                Billable
                                                            </Badge>
                                                        )}
                                                        <span
                                                            className={
                                                                overdue
                                                                    ? 'font-semibold text-[#BA0517]'
                                                                    : 'text-[#6B7280]'
                                                            }
                                                        >
                                                            {formatDate(task.due_date)}
                                                        </span>
                                                        {canEdit ? (
                                                            <select
                                                                value={eff}
                                                                onChange={(e) =>
                                                                    updateTaskStatus(
                                                                        task.id,
                                                                        e.target
                                                                            .value as ExtendedTaskStatus,
                                                                    )
                                                                }
                                                                className="rounded-lg border border-[#D8DDE6] bg-white px-2 py-1 text-[12px] text-[#181818] focus:border-[#102D84] focus:outline-none"
                                                            >
                                                                {EXTENDED_TASK_STATUSES.map((c) => (
                                                                    <option
                                                                        key={c.status}
                                                                        value={c.status}
                                                                    >
                                                                        {c.label}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        ) : (
                                                            <ExtendedTaskStatusBadge status={eff} />
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}

                            {/* VIEW 3: TABLE */}
                            {taskView === 'table' && (
                                <div className="polaris-card overflow-hidden">
                                    {filteredTopLevelTasks.length === 0 ? (
                                        <div className="py-12 text-center text-[14px] text-[var(--crm-text-muted)]">
                                            No tasks yet. Create one or click &ldquo;Generate Tasks &amp;
                                            Milestones&rdquo;.
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left text-[13.5px]">
                                                <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold text-[var(--crm-text-muted)]">
                                                    <tr>
                                                        <th className="px-4 py-2.5">Task</th>
                                                        <th className="px-4 py-2.5">Status</th>
                                                        <th className="px-4 py-2.5">Priority</th>
                                                        <th className="px-4 py-2.5">Dependencies</th>
                                                        <th className="px-4 py-2.5">Assignee</th>
                                                        <th className="px-4 py-2.5">Subtasks</th>
                                                        <th className="px-4 py-2.5">Hours</th>
                                                        <th className="px-4 py-2.5">Due Date</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-[var(--crm-border)]">
                                                    {filteredTopLevelTasks.map((task) => {
                                                        const eff = getEffectiveStatus(task);
                                                        const locks = getTaskLocks(task);
                                                        const subtasks = getSubtasks(task);
                                                        const subtasksDone = subtasks.filter(
                                                            (st) => getEffectiveStatus(st) === 'done',
                                                        ).length;
                                                        const overdue = isTaskOverdue(task, eff);

                                                        return (
                                                            <tr
                                                                key={task.id}
                                                                onClick={() => setSelectedTaskId(task.id)}
                                                                className="cursor-pointer transition hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                <td className="px-4 py-2.5 font-medium text-[var(--crm-text)]">
                                                                    <div>{task.title}</div>
                                                                    {task.milestone && (
                                                                        <div className="mt-0.5 text-[11.5px] text-[var(--crm-accent)]">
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
                                                                            value={eff}
                                                                            onChange={(e) =>
                                                                                updateTaskStatus(
                                                                                    task.id,
                                                                                    e.target
                                                                                        .value as ExtendedTaskStatus,
                                                                                )
                                                                            }
                                                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                                        >
                                                                            {EXTENDED_TASK_STATUSES.map(
                                                                                (c) => (
                                                                                    <option
                                                                                        key={c.status}
                                                                                        value={c.status}
                                                                                    >
                                                                                        {c.label}
                                                                                    </option>
                                                                                ),
                                                                            )}
                                                                        </select>
                                                                    ) : (
                                                                        <ExtendedTaskStatusBadge
                                                                            status={eff}
                                                                        />
                                                                    )}
                                                                </td>
                                                                <td className="px-4 py-2.5">
                                                                    <PriorityBadge priority={task.priority} />
                                                                </td>
                                                                <td className="px-4 py-2.5">
                                                                    {locks.isLocked ? (
                                                                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                                                            <Lock className="h-3 w-3" />
                                                                            {locks.blocking.length} lock(s)
                                                                        </span>
                                                                    ) : locks.incoming.length > 0 ? (
                                                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                                                            <Link2 className="h-3 w-3" />
                                                                            Ready ({locks.incoming.length})
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-[12px] text-[#9CA3AF]">
                                                                            —
                                                                        </span>
                                                                    )}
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
                                                                                {initials(
                                                                                    task.assignee
                                                                                        .name,
                                                                                )}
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
                                                                    {Number(task.logged_hours || 0).toFixed(
                                                                        1,
                                                                    )}{' '}
                                                                    /{' '}
                                                                    {Number(
                                                                        task.estimated_hours || 0,
                                                                    ).toFixed(1)}
                                                                    h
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

                            {/* VIEW 4: CALENDAR */}
                            {taskView === 'calendar' && renderTaskCalendar(filteredTopLevelTasks)}

                            {/* VIEW 5: TIMELINE */}
                            {taskView === 'timeline' && renderTaskTimeline(filteredTopLevelTasks)}

                            {/* VIEW 6: GANTT */}
                            {taskView === 'gantt' && renderTaskGantt(filteredTopLevelTasks)}

                            {/* VIEW 7: SWIMLANE */}
                            {taskView === 'swimlane' && (
                                <div className="space-y-4">
                                    {(() => {
                                        const lanes = new Map<
                                            string,
                                            { label: string; tasks: Task[] }
                                        >();
                                        filteredTopLevelTasks.forEach((t) => {
                                            let key = 'unassigned';
                                            let label = 'Unassigned';
                                            if (swimlaneBy === 'assignee') {
                                                key = t.assignee
                                                    ? `user-${t.assignee.id}`
                                                    : 'unassigned';
                                                label = t.assignee?.name ?? 'Unassigned';
                                            } else if (swimlaneBy === 'priority') {
                                                key = `prio-${t.priority}`;
                                                label = `Priority: ${t.priority.toUpperCase()}`;
                                            } else {
                                                key = t.milestone
                                                    ? `ms-${t.milestone.id}`
                                                    : 'no-ms';
                                                label = t.milestone?.title ?? 'No Milestone';
                                            }
                                            if (!lanes.has(key)) {
                                                lanes.set(key, { label, tasks: [] });
                                            }
                                            lanes.get(key)!.tasks.push(t);
                                        });

                                        const laneList = Array.from(lanes.entries());
                                        if (laneList.length === 0) {
                                            return (
                                                <div className="polaris-card py-10 text-center text-[13px] text-[#6B7280]">
                                                    No tasks for swimlane grouping.
                                                </div>
                                            );
                                        }

                                        return laneList.map(([laneKey, lane]) => (
                                            <div key={laneKey} className="polaris-card p-3">
                                                <div className="mb-2.5 flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                                                    <span className="text-[13px] font-semibold text-[#181818]">
                                                        {lane.label}
                                                    </span>
                                                    <Badge variant="neutral">
                                                        {lane.tasks.length} tasks
                                                    </Badge>
                                                </div>
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                                    {lane.tasks.map(renderTaskCard)}
                                                </div>
                                            </div>
                                        ));
                                    })()}
                                </div>
                            )}
                        </div>
                    )}

                    {/* DEDICATED WORKSPACE TABS: GANTT, CALENDAR, TIMELINE */}
                    {activeTab === 'gantt' && renderTaskGantt(topLevelTasks)}
                    {activeTab === 'calendar' && renderTaskCalendar(topLevelTasks)}
                    {activeTab === 'timeline' && renderTaskTimeline(topLevelTasks)}

                    {/* MILESTONES TAB */}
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
                                            (t) => getEffectiveStatus(t) === 'done',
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
                                                                {doneLinked}/{linkedTasks.length}{' '}
                                                                tasks done
                                                            </span>
                                                            {m.completed && (
                                                                <Badge variant="emerald">
                                                                    Completed
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {canEdit && (
                                                    <div className="flex shrink-0 items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditMilestoneModal(m)}
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            title="Edit milestone"
                                                            aria-label={`Edit ${m.title}`}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteMilestone(m)}
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                            title="Delete milestone"
                                                            aria-label={`Delete ${m.title}`}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </div>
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

                    {/* TIME TRACKING TAB WITH LIVE START/STOP TIMER + BILLABLE REVENUE PREVIEW */}
                    {activeTab === 'time' && (
                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                            <div className="space-y-4 lg:col-span-2">
                                {/* Live Start/Stop Timer Bar */}
                                {canEdit && (
                                    <div className="polaris-card border-[#102D84]/25 bg-gradient-to-r from-[#EEF4FF]/70 to-white p-4">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                                                        timerRunning
                                                            ? 'bg-emerald-600 text-white'
                                                            : 'bg-[#102D84] text-white'
                                                    }`}
                                                >
                                                    <Clock className="h-5 w-5" />
                                                </div>
                                                <div>
                                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#444444]">
                                                        Live Time Tracker
                                                    </div>
                                                    <div className="flex items-baseline gap-3">
                                                        <span className="font-mono text-[22px] font-bold tabular-nums text-[#181818]">
                                                            {formatTimerClock(timerSeconds)}
                                                        </span>
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#CDFEE1] px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#0C5132]">
                                                            <DollarSign className="h-3 w-3" />
                                                            {formatCurrencyPrecise(
                                                                timerBillablePreview,
                                                            )}{' '}
                                                            preview
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2">
                                                {!timerRunning ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setTimerRunning(true)}
                                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-3.5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-[#0B2060]"
                                                    >
                                                        <Play className="h-3.5 w-3.5" />
                                                        {timerSeconds > 0 ? 'Resume' : 'Start Timer'}
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setTimerRunning(false)}
                                                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-amber-600"
                                                    >
                                                        <Pause className="h-3.5 w-3.5" />
                                                        Pause
                                                    </button>
                                                )}

                                                {timerSeconds > 0 && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            disabled={timerSubmitting}
                                                            onClick={handleStopAndLogTimer}
                                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                                        >
                                                            <Square className="h-3.5 w-3.5" />
                                                            {timerSubmitting
                                                                ? 'Saving...'
                                                                : `Stop & Log (${Math.max(0.25, timerHoursDecimal).toFixed(2)}h)`}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setTimerRunning(false);
                                                                setTimerSeconds(0);
                                                            }}
                                                            className="rounded-lg border border-[#D8DDE6] bg-white p-2 text-[#444444] hover:bg-[#F3F3F3]"
                                                            title="Reset timer"
                                                        >
                                                            <RotateCcw className="h-3.5 w-3.5" />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                            <select
                                                value={timerTaskId}
                                                onChange={(e) => setTimerTaskId(e.target.value)}
                                                className="rounded-lg border border-[#D8DDE6] bg-white px-2.5 py-1.5 text-[12.5px] text-[#181818] focus:border-[#102D84] focus:outline-none"
                                            >
                                                <option value="">General project work</option>
                                                {allTasks.map((t) => (
                                                    <option key={t.id} value={t.id}>
                                                        {t.title}
                                                    </option>
                                                ))}
                                            </select>
                                            <input
                                                type="text"
                                                value={timerNote}
                                                onChange={(e) => setTimerNote(e.target.value)}
                                                placeholder="Timer work note..."
                                                className="rounded-lg border border-[#D8DDE6] bg-white px-2.5 py-1.5 text-[12.5px] text-[#181818] focus:border-[#102D84] focus:outline-none"
                                            />
                                            <div className="flex items-center gap-2 rounded-lg border border-[#D8DDE6] bg-white px-2.5 py-1.5 text-[12.5px]">
                                                <span className="text-[#444444]">Rate $/hr:</span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="5"
                                                    value={hourlyRate}
                                                    onChange={(e) => setHourlyRate(e.target.value)}
                                                    className="w-full bg-transparent font-semibold tabular-nums text-[#181818] focus:outline-none"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Metric Summary Strip */}
                                <div className="grid grid-cols-1 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                                    <div className="px-4 py-3">
                                        <span className="text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                            Logged Hours
                                        </span>
                                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                                            {totalLoggedHours.toFixed(2)}h
                                        </p>
                                    </div>
                                    <div className="px-4 py-3">
                                        <span className="text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                            Estimated Hours
                                        </span>
                                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                                            {totalEstimatedHours.toFixed(2)}h
                                        </p>
                                    </div>
                                    <div className="px-4 py-3">
                                        <span className="text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                            Billable Preview (${parsedHourlyRate}/hr)
                                        </span>
                                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                                            {formatCurrency(totalBillablePreview)}
                                        </p>
                                    </div>
                                    <div className="px-4 py-3">
                                        <span className="text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                            Project Budget
                                        </span>
                                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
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
                                                    <th className="px-4 py-2.5 text-right">
                                                        Billable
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
                                                        <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                                                            {entry.is_billable === false ||
                                                            entry.task?.is_billable === false ? (
                                                                <Badge variant="neutral" size="sm">
                                                                    Non-Billable
                                                                </Badge>
                                                            ) : entry.invoice_id ? (
                                                                <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                                                                    <span>
                                                                        {formatCurrencyPrecise(
                                                                            Number(entry.hours) *
                                                                                Number(
                                                                                    entry.hourly_rate ||
                                                                                        entry.task?.hourly_rate ||
                                                                                        parsedHourlyRate,
                                                                                ),
                                                                        )}
                                                                    </span>
                                                                    <Badge variant="indigo" size="sm">
                                                                        Invoiced
                                                                    </Badge>
                                                                </span>
                                                            ) : (
                                                                <span className="text-[#0C5132]">
                                                                    {formatCurrencyPrecise(
                                                                        Number(entry.hours) *
                                                                            Number(
                                                                                entry.hourly_rate ||
                                                                                    entry.task?.hourly_rate ||
                                                                                    parsedHourlyRate,
                                                                            ),
                                                                    )}
                                                                </span>
                                                            )}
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
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                            Log Time
                                        </h3>
                                        <span className="rounded-full bg-[#CDFEE1] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#0C5132]">
                                            {timeForm.data.is_billable
                                                ? formatCurrencyPrecise(
                                                      Number(timeForm.data.hours || 0) * parsedHourlyRate,
                                                  )
                                                : 'Non-Billable'}
                                        </span>
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                            Task (Optional)
                                        </label>
                                        <select
                                            value={timeForm.data.task_id}
                                            onChange={(e) => {
                                                const nextTaskId = e.target.value;
                                                const matched = allTasks.find(
                                                    (t) => String(t.id) === nextTaskId,
                                                );
                                                timeForm.setData((prev) => ({
                                                    ...prev,
                                                    task_id: nextTaskId,
                                                    is_billable: matched
                                                        ? matched.is_billable !== false
                                                        : prev.is_billable,
                                                }));
                                            }}
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                        >
                                            <option value="">General project work</option>
                                            {allTasks.map((t) => (
                                                <option key={t.id} value={t.id}>
                                                    {t.title}
                                                    {t.is_billable === false ? ' (Non-Billable)' : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <label className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            checked={timeForm.data.is_billable}
                                            onChange={(e) =>
                                                timeForm.setData('is_billable', e.target.checked)
                                            }
                                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-emerald-600"
                                        />
                                        Billable time entry
                                    </label>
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
                                                onChange={(e) =>
                                                    timeForm.setData('hours', e.target.value)
                                                }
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

                    {/* DISCUSSION TAB (Team Comments & @Mentions) */}
                    {activeTab === 'discussion' && (
                        <ProjectDiscussionPanel
                            projectId={project.id}
                            projectName={project.name}
                            discussions={discussionsState}
                            onDiscussionsChange={setDiscussionsState}
                            members={members}
                            teamChannels={teamChannels}
                            currentUserId={auth.user?.id}
                            canEdit={canEdit}
                            isAdmin={isAdmin}
                        />
                    )}

                    {/* ACTIVITY TAB */}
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
                                                            <Badge variant="neutral">
                                                                {typeMeta.label}
                                                            </Badge>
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
                                            onChange={(e) =>
                                                activityForm.setData('body', e.target.value)
                                            }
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

                    {/* FILES TAB */}
                    {activeTab === 'files' && (
                        <FilesPanel
                            files={files}
                            attachableType="project"
                            attachableId={project.id}
                            canEdit={canEdit}
                        />
                    )}
                </div>

                {/* TOGGLEABLE RIGHT AI SIDEBAR */}
                {aiSidebarOpen && (
                    <div className="w-full shrink-0 xl:w-[340px]">
                        <ProjectAiSidebar
                            project={project}
                            tasks={topLevelTasks}
                            milestones={milestones}
                            timeEntries={timeEntries}
                            activities={activities}
                            members={members}
                            hourlyRate={parsedHourlyRate}
                            onAskAiPrompt={() =>
                                openAiCopilot({
                                    type: 'project',
                                    id: project.id,
                                    label: project.name,
                                })
                            }
                            onClose={() => setAiSidebarOpen(false)}
                        />
                    </div>
                )}
            </div>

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
                                    newTaskForm.setData(
                                        'status',
                                        e.target.value as ExtendedTaskStatus,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                {EXTENDED_TASK_STATUSES.map((c) => (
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

            {/* Enhanced Wide Task Workspace Drawer (Files, Comments & Review Gate) */}
            <TaskWorkspaceDrawer
                task={selectedTask ?? null}
                effectiveStatus={
                    selectedTask ? getEffectiveStatus(selectedTask) : 'todo'
                }
                pendingTargetStatus={pendingTaskTargetStatus}
                onClearPendingTargetStatus={() =>
                    setPendingTaskTargetStatus(null)
                }
                statuses={EXTENDED_TASK_STATUSES}
                members={members}
                milestones={milestones}
                allTasks={allTasks}
                topLevelTasks={topLevelTasks}
                subtasks={selectedTask ? getSubtasks(selectedTask) : []}
                parsedHourlyRate={parsedHourlyRate}
                canEdit={canEdit}
                dependencies={
                    selectedTask
                        ? getTaskLocks(selectedTask)
                        : { incoming: [], blocking: [], isLocked: false }
                }
                dependencyLabels={DEPENDENCY_TYPE_LABELS}
                onClose={() => {
                    setSelectedTaskId(null);
                    setPendingTaskTargetStatus(null);
                }}
                onDeleteTask={handleDeleteTask}
                savingTaskDetails={editTaskForm.processing}
                onSaveTaskDetails={(payload) => {
                    if (!selectedTask || !canEdit) return;
                    const meta = getStatusMeta(payload.status);
                    router.put(
                        `/tasks/${selectedTask.id}`,
                        {
                            title: payload.title,
                            description: payload.description || null,
                            status: meta.backendStatus,
                            priority: payload.priority,
                            assignee_id: payload.assignee_id
                                ? Number(payload.assignee_id)
                                : null,
                            milestone_id: payload.milestone_id
                                ? Number(payload.milestone_id)
                                : null,
                            due_date: payload.due_date || null,
                            estimated_hours: Number(
                                payload.estimated_hours || 0,
                            ),
                            is_billable: Boolean(payload.is_billable),
                            hourly_rate: payload.hourly_rate
                                ? Number(payload.hourly_rate)
                                : null,
                            fixed_amount: payload.fixed_amount
                                ? Number(payload.fixed_amount)
                                : null,
                            tags: payload.tags_text
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                        },
                        { preserveScroll: true },
                    );
                }}
                onTaskStageTransitioned={(updatedTask, newExtStatus) => {
                    setExtendedStatusMap((prev) => ({
                        ...prev,
                        [updatedTask.id]: newExtStatus,
                    }));
                    setBoardTasks((prev) =>
                        prev.map((t) =>
                            t.id === updatedTask.id
                                ? { ...t, ...updatedTask }
                                : t,
                        ),
                    );
                    setRecentlyMovedTaskId(updatedTask.id);
                    setTimeout(() => {
                        setRecentlyMovedTaskId((cur) =>
                            cur === updatedTask.id ? null : cur,
                        );
                    }, 500);
                }}
                onTaskFilesOrCommentsUpdated={(updatedTask) => {
                    setBoardTasks((prev) =>
                        prev.map((t) =>
                            t.id === updatedTask.id
                                ? { ...t, ...updatedTask }
                                : t,
                        ),
                    );
                }}
                onAddDependency={(predId, depType) => {
                    if (!selectedTask || predId === selectedTask.id) return;
                    const exists = taskDependencies.some(
                        (d) =>
                            d.taskId === selectedTask.id &&
                            d.predecessorId === predId &&
                            d.type === depType,
                    );
                    if (exists) return;
                    setTaskDependencies((prev) => [
                        ...prev,
                        {
                            id: `${selectedTask.id}-${predId}-${depType}-${Date.now()}`,
                            taskId: selectedTask.id,
                            predecessorId: predId,
                            type: depType,
                        },
                    ]);
                }}
                onRemoveDependency={handleRemoveDependency}
                onToggleSubtask={(subtaskId, nextDone) => {
                    updateTaskStatus(
                        subtaskId,
                        nextDone ? 'done' : 'todo',
                        true,
                    );
                }}
                onAddSubtask={(subtaskTitle) => {
                    if (!selectedTask || !canEdit) return;
                    router.post(
                        `/projects/${project.id}/tasks`,
                        {
                            title: subtaskTitle,
                            parent_task_id: selectedTask.id,
                            status: 'todo',
                            priority: 'medium',
                        },
                        { preserveScroll: true },
                    );
                }}
                onLogTaskTime={(hrs, noteText) => {
                    if (!selectedTask || !canEdit) return;
                    router.post(
                        `/projects/${project.id}/time-entries`,
                        {
                            task_id: selectedTask.id,
                            hours: Number(hrs || 1),
                            logged_at: new Date().toISOString().slice(0, 10),
                            note: noteText || null,
                        },
                        { preserveScroll: true },
                    );
                }}
            />

            <Modal
                open={invoiceTimeOpen}
                onClose={() => setInvoiceTimeOpen(false)}
                title="Generate Project Invoice"
                subtitle="Select unbilled billable milestones, tasks, time entries, and expenses to include"
                maxWidth="lg"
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
                            disabled={
                                invoicingTime ||
                                (selectedTimeIds.length === 0 &&
                                    selectedMilestoneIds.length === 0 &&
                                    selectedTaskIds.length === 0 &&
                                    selectedExpenseIds.length === 0)
                            }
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
                            {
                                hourly_rate: Number(hourlyRate || 0),
                                time_entry_ids: selectedTimeIds,
                                milestone_ids: selectedMilestoneIds,
                                task_ids: selectedTaskIds,
                                expense_ids: selectedExpenseIds,
                            },
                            {
                                onSuccess: () => setInvoiceTimeOpen(false),
                                onFinish: () => setInvoicingTime(false),
                            },
                        );
                    }}
                    className="space-y-4"
                >
                    {unbilledBillableTime.length === 0 &&
                    unbilledCompletedMilestones.length === 0 &&
                    unbilledFixedTasks.length === 0 &&
                    unbilledBillableExpenses.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-[var(--crm-border)] py-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                            No unbilled billable time entries, completed milestones, fixed-price tasks, or expenses found for this project.
                        </p>
                    ) : (
                        <>
                            {unbilledBillableTime.length > 0 && (
                                <div>
                                    <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                        Default Hourly Rate (USD)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        required={selectedTimeIds.length > 0}
                                        value={hourlyRate}
                                        onChange={(e) => setHourlyRate(e.target.value)}
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                    />
                                </div>
                            )}

                            {unbilledCompletedMilestones.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Completed Billable Milestones ({unbilledCompletedMilestones.length})
                                    </div>
                                    <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[var(--crm-border)] p-2">
                                        {unbilledCompletedMilestones.map((m) => {
                                            const defaultSlice =
                                                (project.milestones ?? []).length > 0
                                                    ? Math.round(
                                                          Number(project.budget || 0) /
                                                              (project.milestones ?? []).length,
                                                      )
                                                    : Number(project.budget || 0);
                                            const amt = Number(m.amount ?? defaultSlice);
                                            const checked = selectedMilestoneIds.includes(m.id);
                                            return (
                                                <label
                                                    key={m.id}
                                                    className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[13px] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={(e) =>
                                                                setSelectedMilestoneIds((prev) =>
                                                                    e.target.checked
                                                                        ? [...prev, m.id]
                                                                        : prev.filter((id) => id !== m.id),
                                                                )
                                                            }
                                                            className="rounded accent-emerald-600"
                                                        />
                                                        <span>{m.title}</span>
                                                    </span>
                                                    <span className="font-semibold tabular-nums">
                                                        {formatCurrencyPrecise(amt)}
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {unbilledFixedTasks.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Billable Fixed-Price Tasks ({unbilledFixedTasks.length})
                                    </div>
                                    <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[var(--crm-border)] p-2">
                                        {unbilledFixedTasks.map((t) => {
                                            const checked = selectedTaskIds.includes(t.id);
                                            return (
                                                <label
                                                    key={t.id}
                                                    className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[13px] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={(e) =>
                                                                setSelectedTaskIds((prev) =>
                                                                    e.target.checked
                                                                        ? [...prev, t.id]
                                                                        : prev.filter((id) => id !== t.id),
                                                                )
                                                            }
                                                            className="rounded accent-emerald-600"
                                                        />
                                                        <span>{t.title}</span>
                                                    </span>
                                                    <span className="font-semibold tabular-nums">
                                                        {formatCurrencyPrecise(Number(t.fixed_amount || 0))}
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {unbilledBillableTime.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Unbilled Billable Time ({unbilledBillableTime.length})
                                    </div>
                                    <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[var(--crm-border)] p-2">
                                        {unbilledBillableTime.map((te) => {
                                            const rate = Number(
                                                te.hourly_rate || te.task?.hourly_rate || hourlyRate || 0,
                                            );
                                            const amt = Number(te.hours || 0) * rate;
                                            const checked = selectedTimeIds.includes(te.id);
                                            return (
                                                <label
                                                    key={te.id}
                                                    className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[13px] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <span className="flex items-center gap-2 truncate">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={(e) =>
                                                                setSelectedTimeIds((prev) =>
                                                                    e.target.checked
                                                                        ? [...prev, te.id]
                                                                        : prev.filter((id) => id !== te.id),
                                                                )
                                                            }
                                                            className="rounded accent-emerald-600"
                                                        />
                                                        <span className="truncate">
                                                            {te.task?.title ? `${te.task.title}: ` : ''}
                                                            {te.note || 'Billable work'} ({Number(te.hours).toFixed(2)}h)
                                                        </span>
                                                    </span>
                                                    <span className="shrink-0 font-semibold tabular-nums">
                                                        {formatCurrencyPrecise(amt)}
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {unbilledBillableExpenses.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Unbilled Billable Expenses ({unbilledBillableExpenses.length})
                                    </div>
                                    <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[var(--crm-border)] p-2">
                                        {unbilledBillableExpenses.map((exp) => {
                                            const checked = selectedExpenseIds.includes(exp.id);
                                            return (
                                                <label
                                                    key={exp.id}
                                                    className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[13px] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={(e) =>
                                                                setSelectedExpenseIds((prev) =>
                                                                    e.target.checked
                                                                        ? [...prev, exp.id]
                                                                        : prev.filter((id) => id !== exp.id),
                                                                )
                                                            }
                                                            className="rounded accent-emerald-600"
                                                        />
                                                        <span>
                                                            {exp.title}
                                                            {exp.vendor ? ` (${exp.vendor})` : ''}
                                                        </span>
                                                    </span>
                                                    <span className="font-semibold tabular-nums">
                                                        {formatCurrencyPrecise(Number(exp.amount || 0))}
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </form>
            </Modal>

            {/* Edit Milestone Modal */}
            <Modal
                open={Boolean(editingMilestone)}
                onClose={() => setEditingMilestone(null)}
                title="Edit Milestone"
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setEditingMilestone(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="edit-milestone-form"
                            disabled={editMilestoneForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {editMilestoneForm.processing ? 'Saving...' : 'Save Milestone'}
                        </button>
                    </>
                }
            >
                <form
                    id="edit-milestone-form"
                    onSubmit={handleUpdateMilestone}
                    className="space-y-4"
                >
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Title *
                        </label>
                        <input
                            type="text"
                            required
                            value={editMilestoneForm.data.title}
                            onChange={(e) =>
                                editMilestoneForm.setData('title', e.target.value)
                            }
                            placeholder="e.g. Phase 1 Discovery Sign-off"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Due Date
                        </label>
                        <input
                            type="date"
                            value={editMilestoneForm.data.due_date}
                            onChange={(e) =>
                                editMilestoneForm.setData('due_date', e.target.value)
                            }
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                    <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[var(--crm-text)]">
                        <input
                            type="checkbox"
                            checked={editMilestoneForm.data.completed}
                            onChange={(e) =>
                                editMilestoneForm.setData('completed', e.target.checked)
                            }
                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                        />
                        Mark milestone as completed
                    </label>
                </form>
            </Modal>

            {/* Edit Project Modal */}
            <Modal
                open={editProjectOpen}
                onClose={() => setEditProjectOpen(false)}
                title="Edit Project"
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setEditProjectOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="edit-project-form"
                            disabled={editProjectForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {editProjectForm.processing ? 'Saving...' : 'Save Changes'}
                        </button>
                    </>
                }
            >
                <form
                    id="edit-project-form"
                    onSubmit={handleUpdateProject}
                    className="space-y-4"
                >
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Project Name *
                        </label>
                        <input
                            type="text"
                            required
                            value={editProjectForm.data.name}
                            onChange={(e) => editProjectForm.setData('name', e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Description
                        </label>
                        <textarea
                            rows={3}
                            value={editProjectForm.data.description}
                            onChange={(e) =>
                                editProjectForm.setData('description', e.target.value)
                            }
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Status
                            </label>
                            <select
                                value={editProjectForm.data.status}
                                onChange={(e) =>
                                    editProjectForm.setData(
                                        'status',
                                        e.target.value as ProjectStatus,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="planning">Planning</option>
                                <option value="active">Active</option>
                                <option value="on_hold">On Hold</option>
                                <option value="completed">Completed</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Priority
                            </label>
                            <select
                                value={editProjectForm.data.priority}
                                onChange={(e) =>
                                    editProjectForm.setData(
                                        'priority',
                                        e.target.value as PriorityLevel,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Budget (USD)
                            </label>
                            <input
                                type="number"
                                min="0"
                                step="100"
                                value={editProjectForm.data.budget}
                                onChange={(e) =>
                                    editProjectForm.setData('budget', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Start Date
                            </label>
                            <input
                                type="date"
                                value={editProjectForm.data.start_date}
                                onChange={(e) =>
                                    editProjectForm.setData('start_date', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Due Date
                            </label>
                            <input
                                type="date"
                                value={editProjectForm.data.due_date}
                                onChange={(e) =>
                                    editProjectForm.setData('due_date', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Owner
                            </label>
                            <select
                                value={editProjectForm.data.owner_id}
                                onChange={(e) =>
                                    editProjectForm.setData('owner_id', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
