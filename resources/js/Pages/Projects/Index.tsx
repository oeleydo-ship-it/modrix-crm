import React, { useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Briefcase,
    Building2,
    Calendar,
    FolderKanban,
    LayoutGrid,
    List,
    Pencil,
    Plus,
    Search,
    Trash2,
} from 'lucide-react';
import {
    Badge,
    PriorityBadge,
    ProjectStatusBadge,
} from '@/Components/Badge';
import Modal from '@/Components/Modal';
import AppLayout from '@/Layouts/AppLayout';
import type {
    Company,
    Deal,
    PageProps,
    PriorityLevel,
    Project,
    ProjectStatus,
    User,
} from '@/types';

interface ProjectListItem extends Project {
    completed_tasks_count?: number;
    logged_hours_sum?: number | string | null;
}

interface ProjectsIndexProps {
    projects: ProjectListItem[] | { data: ProjectListItem[] };
    companies: Company[];
    deals: Deal[];
    members: User[];
    filters?: {
        search?: string;
        status?: string;
        priority?: string;
    };
}

const STATUS_TABS: { value: 'all' | ProjectStatus; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'planning', label: 'Planning' },
    { value: 'active', label: 'Active' },
    { value: 'on_hold', label: 'On Hold' },
    { value: 'completed', label: 'Completed' },
];

const PRIORITIES: { value: 'all' | PriorityLevel; label: string }[] = [
    { value: 'all', label: 'All Priorities' },
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'urgent', label: 'Urgent' },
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
    if (!dateStr) return 'No due date';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isOverdue(dueDate: string | null | undefined, status: ProjectStatus): boolean {
    if (!dueDate || status === 'completed') return false;
    const today = new Date().toISOString().slice(0, 10);
    return dueDate.slice(0, 10) < today;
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

export default function ProjectsIndex({
    projects: rawProjects,
    companies = [],
    deals = [],
    members = [],
    filters,
}: ProjectsIndexProps) {
    const { currentRole, auth } = usePage<PageProps>().props;
    const canEdit = currentRole !== 'viewer';

    const projectsList = useMemo<ProjectListItem[]>(() => {
        return Array.isArray(rawProjects) ? rawProjects : (rawProjects?.data ?? []);
    }, [rawProjects]);

    const [search, setSearch] = useState(filters?.search ?? '');
    const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>(
        (filters?.status as 'all' | ProjectStatus) || 'all',
    );
    const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>(
        (filters?.priority as 'all' | PriorityLevel) || 'all',
    );
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    const [modalOpen, setModalOpen] = useState(false);
    const [editingProject, setEditingProject] = useState<ProjectListItem | null>(null);
    const [deletingProject, setDeletingProject] = useState<ProjectListItem | null>(null);
    const [deleting, setDeleting] = useState(false);

    const form = useForm({
        name: '',
        description: '',
        status: 'planning' as ProjectStatus,
        priority: 'medium' as PriorityLevel,
        company_id: '',
        deal_id: '',
        owner_id: auth.user?.id ? String(auth.user.id) : '',
        budget: '0',
        start_date: '',
        due_date: '',
    });

    const filteredProjects = useMemo(() => {
        const q = search.trim().toLowerCase();
        return projectsList.filter((project) => {
            if (statusFilter !== 'all' && project.status !== statusFilter) return false;
            if (priorityFilter !== 'all' && project.priority !== priorityFilter) return false;
            if (q) {
                const hay = [
                    project.name,
                    project.description ?? '',
                    project.company?.name ?? '',
                    project.deal?.title ?? '',
                    project.owner?.name ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [projectsList, search, statusFilter, priorityFilter]);

    const stats = useMemo(() => {
        const totalBudget = projectsList.reduce((sum, p) => sum + Number(p.budget || 0), 0);
        const totalLogged = projectsList.reduce(
            (sum, p) => sum + Number(p.logged_hours_sum || 0),
            0,
        );
        const activeCount = projectsList.filter((p) => p.status === 'active').length;
        return {
            total: projectsList.length,
            active: activeCount,
            budget: totalBudget,
            logged: totalLogged,
        };
    }, [projectsList]);

    const openCreateModal = () => {
        setEditingProject(null);
        form.clearErrors();
        form.setData({
            name: '',
            description: '',
            status: 'planning',
            priority: 'medium',
            company_id: '',
            deal_id: '',
            owner_id: auth.user?.id ? String(auth.user.id) : '',
            budget: '0',
            start_date: '',
            due_date: '',
        });
        setModalOpen(true);
    };

    const openEditModal = (project: ProjectListItem) => {
        setEditingProject(project);
        form.clearErrors();
        form.setData({
            name: project.name,
            description: project.description ?? '',
            status: project.status,
            priority: project.priority,
            company_id: project.company_id ? String(project.company_id) : '',
            deal_id: project.deal_id ? String(project.deal_id) : '',
            owner_id: project.owner_id ? String(project.owner_id) : '',
            budget: String(project.budget ?? 0),
            start_date: project.start_date ? project.start_date.slice(0, 10) : '',
            due_date: project.due_date ? project.due_date.slice(0, 10) : '',
        });
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            company_id: data.company_id ? Number(data.company_id) : null,
            deal_id: data.deal_id ? Number(data.deal_id) : null,
            owner_id: data.owner_id ? Number(data.owner_id) : null,
            budget: Number(data.budget || 0),
            start_date: data.start_date || null,
            due_date: data.due_date || null,
        }));

        if (editingProject) {
            form.put(`/projects/${editingProject.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/projects', {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const confirmDelete = () => {
        if (!deletingProject) return;
        setDeleting(true);
        router.delete(`/projects/${deletingProject.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeletingProject(null);
            },
        });
    };

    return (
        <AppLayout
            title="Projects"
            subtitle="Track client delivery, milestones, budgets, and logged hours across your portfolio."
            headerIcon={<FolderKanban className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                        <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                viewMode === 'grid'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <LayoutGrid className="h-3.5 w-3.5" />
                            Grid
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('list')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                viewMode === 'list'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <List className="h-3.5 w-3.5" />
                            List
                        </button>
                    </div>
                    {canEdit && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            New Project
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Total Projects
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {stats.total}
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Active Delivery
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {stats.active}
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Portfolio Budget
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatCurrency(stats.budget)}
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Logged Hours
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                            {stats.logged.toFixed(1)}h
                        </p>
                    </div>
                </div>

                {/* Filter Toolbar */}
                <div className="polaris-card flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-1">
                        {STATUS_TABS.map((tab) => {
                            const active = statusFilter === tab.value;
                            return (
                                <button
                                    key={tab.value}
                                    type="button"
                                    onClick={() => setStatusFilter(tab.value)}
                                    className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                                        active
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative flex-1 sm:w-64 sm:flex-none">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search projects, companies, deals..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>

                        <select
                            value={priorityFilter}
                            onChange={(e) =>
                                setPriorityFilter(e.target.value as 'all' | PriorityLevel)
                            }
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        >
                            {PRIORITIES.map((p) => (
                                <option key={p.value} value={p.value}>
                                    {p.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Projects Grid or List */}
                {filteredProjects.length === 0 ? (
                    <div className="polaris-card border-dashed px-6 py-14 text-center">
                        <FolderKanban className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                        <h3 className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">
                            No projects match your filters
                        </h3>
                        <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                            Try adjusting your status or search query, or launch a new project.
                        </p>
                        {canEdit && (
                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Create Project
                            </button>
                        )}
                    </div>
                ) : viewMode === 'list' ? (
                    <div className="polaris-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-2.5">Project</th>
                                        <th className="px-4 py-2.5">Client / Deal</th>
                                        <th className="px-4 py-2.5">Status</th>
                                        <th className="px-4 py-2.5">Priority</th>
                                        <th className="px-4 py-2.5">Tasks</th>
                                        <th className="px-4 py-2.5">Budget / Hours</th>
                                        <th className="px-4 py-2.5">Owner</th>
                                        <th className="px-4 py-2.5">Due Date</th>
                                        {canEdit && (
                                            <th className="px-4 py-2.5 text-right">Actions</th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredProjects.map((project) => {
                                        const totalTasks = Number(project.tasks_count ?? 0);
                                        const completedTasks = Number(
                                            project.completed_tasks_count ?? 0,
                                        );
                                        const taskPct =
                                            totalTasks > 0
                                                ? Math.round((completedTasks / totalTasks) * 100)
                                                : 0;
                                        const loggedHours = Number(project.logged_hours_sum ?? 0);
                                        const budget = Number(project.budget ?? 0);
                                        const overdue = isOverdue(
                                            project.due_date,
                                            project.status,
                                        );

                                        return (
                                            <tr
                                                key={project.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <Link
                                                        href={`/projects/${project.id}`}
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {project.name}
                                                    </Link>
                                                    {project.description && (
                                                        <div className="max-w-xs truncate text-[12px] text-[var(--crm-text-muted)]">
                                                            {project.description}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-[13px]">
                                                    {project.company ? (
                                                        <Link
                                                            href={`/companies/${project.company.id}`}
                                                            className="block font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                        >
                                                            {project.company.name}
                                                        </Link>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Internal
                                                        </span>
                                                    )}
                                                    {project.deal && (
                                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                            {project.deal.title}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <ProjectStatusBadge status={project.status} />
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <PriorityBadge priority={project.priority} />
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="w-28 space-y-1">
                                                        <div className="flex justify-between text-[12px] tabular-nums text-[var(--crm-text-muted)]">
                                                            <span>
                                                                {completedTasks}/{totalTasks}
                                                            </span>
                                                            <span>{taskPct}%</span>
                                                        </div>
                                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                            <div
                                                                className="h-full rounded-full bg-[var(--crm-accent)]"
                                                                style={{ width: `${taskPct}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-[13px] tabular-nums">
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {formatCurrency(budget)}
                                                    </div>
                                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                        {loggedHours.toFixed(1)}h logged
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-[13px]">
                                                    {project.owner ? (
                                                        <div className="flex items-center gap-1.5">
                                                            <span
                                                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                                                                style={{
                                                                    backgroundColor:
                                                                        project.owner
                                                                            .avatar_color ||
                                                                        '#6366f1',
                                                                }}
                                                            >
                                                                {initials(project.owner.name)}
                                                            </span>
                                                            <span className="text-[var(--crm-text)]">
                                                                {project.owner.name}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Unassigned
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-[13px] whitespace-nowrap">
                                                    <span
                                                        className={
                                                            overdue
                                                                ? 'font-medium text-[#8E1F0B] dark:text-rose-400'
                                                                : 'text-[var(--crm-text-muted)]'
                                                        }
                                                    >
                                                        {formatDate(project.due_date)}
                                                    </span>
                                                </td>
                                                {canEdit && (
                                                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditModal(project)
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                title="Edit project"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingProject(project)
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                                title="Delete project"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {filteredProjects.map((project) => {
                            const totalTasks = Number(project.tasks_count ?? 0);
                            const completedTasks = Number(project.completed_tasks_count ?? 0);
                            const taskPct =
                                totalTasks > 0
                                    ? Math.round((completedTasks / totalTasks) * 100)
                                    : 0;
                            const loggedHours = Number(project.logged_hours_sum ?? 0);
                            const budget = Number(project.budget ?? 0);
                            // Assume benchmark $150/hr blended rate to visualize budget burn health
                            const estimatedBurnCost = loggedHours * 150;
                            const burnPct =
                                budget > 0
                                    ? Math.min(100, Math.round((estimatedBurnCost / budget) * 100))
                                    : 0;
                            const overdue = isOverdue(project.due_date, project.status);

                            return (
                                <div
                                    key={project.id}
                                    className="polaris-card group flex flex-col justify-between p-4 transition hover:border-[var(--crm-border-strong)]"
                                >
                                    <div>
                                        {/* Top Row: Badges + Actions */}
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <ProjectStatusBadge status={project.status} />
                                                <PriorityBadge priority={project.priority} />
                                            </div>

                                            {canEdit && (
                                                <div className="flex items-center gap-1 opacity-80 transition group-hover:opacity-100">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditModal(project)}
                                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                        title="Edit project"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeletingProject(project)}
                                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                        title="Delete project"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {/* Title & Description */}
                                        <Link
                                            href={`/projects/${project.id}`}
                                            className="mt-3 block text-[17px] font-semibold text-[var(--crm-text)] transition hover:text-[var(--crm-accent)]"
                                        >
                                            {project.name}
                                        </Link>
                                        {project.description && (
                                            <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[var(--crm-text-muted)]">
                                                {project.description}
                                            </p>
                                        )}

                                        {/* Linked Company / Deal Badges */}
                                        {(project.company || project.deal) && (
                                            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                                {project.company && (
                                                    <Link
                                                        href={`/companies/${project.company.id}`}
                                                        className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)]"
                                                    >
                                                        <Building2 className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                                        {project.company.name}
                                                    </Link>
                                                )}
                                                {project.deal && (
                                                    <Link
                                                        href="/deals"
                                                        className="inline-flex items-center gap-1 rounded-full border border-[#A7F3C9] bg-[#CDFEE1] px-2.5 py-0.5 text-[12px] font-medium text-[#0C5132] transition hover:opacity-90 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300"
                                                    >
                                                        <Briefcase className="h-3 w-3" />
                                                        {project.deal.title}
                                                    </Link>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Progress & Budget */}
                                    <div className="mt-4 space-y-3 border-t border-[var(--crm-border)] pt-3.5">
                                        <div>
                                            <div className="mb-1 flex items-center justify-between text-[12px]">
                                                <span className="text-[var(--crm-text-muted)]">
                                                    Task Progress
                                                </span>
                                                <span className="font-medium tabular-nums text-[var(--crm-text)]">
                                                    {completedTasks} / {totalTasks} ({taskPct}%)
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                <div
                                                    className="h-full rounded-full bg-[var(--crm-accent)] transition-all"
                                                    style={{ width: `${taskPct}%` }}
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <div className="mb-1 flex items-center justify-between text-[12px]">
                                                <span className="text-[var(--crm-text-muted)]">
                                                    Budget vs. Logged
                                                </span>
                                                <span className="font-medium tabular-nums text-[var(--crm-text)]">
                                                    {formatCurrency(budget)} &middot;{' '}
                                                    <span className="text-[#1E40AF] dark:text-sky-300">
                                                        {loggedHours.toFixed(1)}h
                                                    </span>
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                <div
                                                    className={`h-full rounded-full transition-all ${
                                                        burnPct >= 90
                                                            ? 'bg-rose-500'
                                                            : burnPct >= 70
                                                              ? 'bg-amber-500'
                                                              : 'bg-emerald-500'
                                                    }`}
                                                    style={{
                                                        width: `${budget > 0 ? burnPct : loggedHours > 0 ? 25 : 0}%`,
                                                    }}
                                                />
                                            </div>
                                        </div>

                                        {/* Footer: Owner & Due Date */}
                                        <div className="flex items-center justify-between pt-1 text-[13px]">
                                            <div className="flex items-center gap-2">
                                                {project.owner ? (
                                                    <>
                                                        <span
                                                            className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                                                            style={{
                                                                backgroundColor:
                                                                    project.owner.avatar_color ||
                                                                    '#6366f1',
                                                            }}
                                                        >
                                                            {initials(project.owner.name)}
                                                        </span>
                                                        <span className="truncate text-[var(--crm-text)]">
                                                            {project.owner.name}
                                                        </span>
                                                    </>
                                                ) : (
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        Unassigned
                                                    </span>
                                                )}
                                            </div>

                                            <span
                                                className={`inline-flex items-center gap-1 text-[12px] ${
                                                    overdue
                                                        ? 'font-medium text-[#8E1F0B] dark:text-rose-400'
                                                        : 'text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                <Calendar className="h-3 w-3" />
                                                {formatDate(project.due_date)}
                                                {overdue && <Badge variant="rose">Overdue</Badge>}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Create / Edit Project Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingProject ? 'Edit Project' : 'Create New Project'}
                subtitle="Set delivery scope, linked CRM records, budget, and timeline."
                maxWidth="xl"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Project Name *
                        </label>
                        <input
                            type="text"
                            required
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            placeholder="e.g. Acme Corp Enterprise Rollout"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                        {form.errors.name && (
                            <p className="mt-1 text-[13px] text-[#8E1F0B] dark:text-rose-400">
                                {form.errors.name}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Description
                        </label>
                        <textarea
                            rows={3}
                            value={form.data.description}
                            onChange={(e) => form.setData('description', e.target.value)}
                            placeholder="Key deliverables, implementation scope, or success criteria..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Status
                            </label>
                            <select
                                value={form.data.status}
                                onChange={(e) =>
                                    form.setData('status', e.target.value as ProjectStatus)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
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
                                value={form.data.priority}
                                onChange={(e) =>
                                    form.setData('priority', e.target.value as PriorityLevel)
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
                                Company
                            </label>
                            <select
                                value={form.data.company_id}
                                onChange={(e) => form.setData('company_id', e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">No company linked</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Linked Deal
                            </label>
                            <select
                                value={form.data.deal_id}
                                onChange={(e) => form.setData('deal_id', e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">No deal linked</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title} ({formatCurrency(d.value)})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Project Owner
                            </label>
                            <select
                                value={form.data.owner_id}
                                onChange={(e) => form.setData('owner_id', e.target.value)}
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
                                Budget (USD)
                            </label>
                            <input
                                type="number"
                                min="0"
                                step="100"
                                value={form.data.budget}
                                onChange={(e) => form.setData('budget', e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Start Date
                            </label>
                            <input
                                type="date"
                                value={form.data.start_date}
                                onChange={(e) => form.setData('start_date', e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Due Date
                            </label>
                            <input
                                type="date"
                                value={form.data.due_date}
                                onChange={(e) => form.setData('due_date', e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {form.processing
                                ? 'Saving...'
                                : editingProject
                                  ? 'Save Changes'
                                  : 'Create Project'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingProject)}
                onClose={() => setDeletingProject(null)}
                title="Delete Project"
                subtitle="This permanently removes the project along with its milestones, tasks, and time entries."
                maxWidth="sm"
            >
                <div className="space-y-4">
                    <p className="text-[14px] text-[var(--crm-text-muted)]">
                        Are you sure you want to delete{' '}
                        <span className="font-semibold text-[var(--crm-text)]">
                            {deletingProject?.name}
                        </span>
                        ?
                    </p>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setDeletingProject(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={confirmDelete}
                            className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                        >
                            {deleting ? 'Deleting...' : 'Delete Project'}
                        </button>
                    </div>
                </div>
            </Modal>
        </AppLayout>
    );
}
