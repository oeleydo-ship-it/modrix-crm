import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    Archive,
    Building2,
    Calendar,
    CalendarRange,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Columns3,
    Copy,
    DollarSign,
    Download,
    ExternalLink,
    FolderKanban,
    Gauge,
    Kanban,
    Layers,
    LayoutGrid,
    List,
    MoreVertical,
    Pencil,
    Plus,
    Search,
    ShieldAlert,
    SlidersHorizontal,
    Sparkles,
    Star,
    Trash2,
    TrendingUp,
    Users,
    X,
} from 'lucide-react';
import {
    PriorityBadge,
    ProjectStatusBadge,
} from '@/Components/Badge';
import Modal from '@/Components/Modal';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import {
    EnterpriseProjectPanel,
    computeProjectIntelligence,
} from '@/Components/Projects/ProjectListEnterprise';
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
    overdue_tasks_count?: number;
    logged_hours_sum?: number | string | null;
}

type ProjectHealth = 'Healthy' | 'At Risk' | 'Delayed';
type PortfolioViewMode =
    | 'list'
    | 'board'
    | 'grid'
    | 'timeline'
    | 'gantt'
    | 'workload'
    | 'roadmap'
    | 'calendar';

interface ProjectTemplate {
    id: string;
    name: string;
    category: string;
    description: string;
    defaultStatus: ProjectStatus;
    defaultPriority: PriorityLevel;
    suggestedBudget: number;
    durationDays: number;
    deliverables: string[];
}

const PROJECT_TEMPLATES: ProjectTemplate[] = [
    {
        id: 'website-development',
        name: 'Website Development',
        category: 'Digital',
        description:
            'End-to-end corporate website redesign and launch including UX wireframes, responsive frontend, CMS integration, SEO baseline, and QA.',
        defaultStatus: 'planning',
        defaultPriority: 'medium',
        suggestedBudget: 25000,
        durationDays: 45,
        deliverables: ['UX/UI Design', 'Responsive Build', 'CMS & SEO', 'QA Launch'],
    },
    {
        id: 'crm-implementation',
        name: 'CRM Implementation',
        category: 'Enterprise',
        description:
            'Full CRM rollout covering data migration, pipeline stages, lead scoring rules, role permissions, email sync, and team onboarding.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 40000,
        durationDays: 60,
        deliverables: ['Data Migration', 'Pipeline Setup', 'Automation', 'Training'],
    },
    {
        id: 'erp-deployment',
        name: 'ERP Deployment',
        category: 'Enterprise',
        description:
            'Multi-department ERP deployment spanning finance, inventory, procurement workflows, custom integrations, UAT sign-off, and cutover.',
        defaultStatus: 'planning',
        defaultPriority: 'urgent',
        suggestedBudget: 95000,
        durationDays: 120,
        deliverables: ['Process Mapping', 'Module Config', 'UAT Sign-off', 'Go-Live'],
    },
    {
        id: 'it-support-retainer',
        name: 'IT Support Retainer',
        category: 'Managed Services',
        description:
            'Ongoing managed IT support engagement with SLA monitoring, endpoint patching, L1/L2 helpdesk coverage, and monthly health reviews.',
        defaultStatus: 'active',
        defaultPriority: 'medium',
        suggestedBudget: 18000,
        durationDays: 90,
        deliverables: ['SLA Setup', '24/7 Monitoring', 'Patch Cadence', 'Monthly QBR'],
    },
    {
        id: 'digital-marketing-campaign',
        name: 'Digital Marketing Campaign',
        category: 'Marketing',
        description:
            'Multi-channel demand generation campaign across paid search, social media, landing page optimization, and attribution reporting.',
        defaultStatus: 'planning',
        defaultPriority: 'medium',
        suggestedBudget: 15000,
        durationDays: 30,
        deliverables: ['Audience Strategy', 'Ad Creative', 'Landing Pages', 'ROI Report'],
    },
    {
        id: 'software-development',
        name: 'Software Development',
        category: 'Engineering',
        description:
            'Custom web application build with architecture design, iterative sprint delivery, API integrations, automated testing, and CI/CD.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 65000,
        durationDays: 90,
        deliverables: ['Architecture', 'Sprint Delivery', 'API & Tests', 'Production'],
    },
    {
        id: 'mobile-app',
        name: 'Mobile App',
        category: 'Engineering',
        description:
            'Cross-platform iOS and Android mobile application including interactive prototypes, push notifications, offline sync, and store submission.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 55000,
        durationDays: 75,
        deliverables: ['App Prototypes', 'iOS & Android', 'Beta Testing', 'Store Release'],
    },
    {
        id: 'infrastructure-upgrade',
        name: 'Infrastructure Upgrade',
        category: 'Infrastructure',
        description:
            'Core network, server, and storage modernization with zero-downtime cutover plan, redundancy validation, and disaster recovery testing.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 48000,
        durationDays: 50,
        deliverables: ['Capacity Audit', 'Hardware/Net', 'Failover Test', 'Cutover'],
    },
    {
        id: 'cloud-migration',
        name: 'Cloud Migration',
        category: 'Cloud',
        description:
            'Workload assessment, landing zone provisioning, database and application migration to cloud with cost governance and observability.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 70000,
        durationDays: 80,
        deliverables: ['Landing Zone', 'Data Sync', 'App Cutover', 'FinOps Review'],
    },
    {
        id: 'cybersecurity-assessment',
        name: 'Cybersecurity Assessment',
        category: 'Security',
        description:
            'Comprehensive security posture audit including vulnerability scanning, penetration testing, IAM review, and prioritized remediation roadmap.',
        defaultStatus: 'planning',
        defaultPriority: 'urgent',
        suggestedBudget: 28000,
        durationDays: 25,
        deliverables: ['Threat Audit', 'Pen Testing', 'IAM Review', 'Remediation Plan'],
    },
];

function addDaysIso(baseDateStr: string, days: number): string {
    const base = new Date(`${baseDateStr}T00:00:00`);
    if (Number.isNaN(base.getTime())) return baseDateStr;
    base.setDate(base.getDate() + days);
    return base.toISOString().slice(0, 10);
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

const VIEW_MODE_STORAGE_KEY = 'modrix_projects_view_mode';

const STATUS_OPTIONS: { value: 'all' | ProjectStatus; label: string }[] = [
    { value: 'all', label: 'All Statuses' },
    { value: 'planning', label: 'Planning' },
    { value: 'active', label: 'Active' },
    { value: 'on_hold', label: 'On Hold' },
    { value: 'completed', label: 'Completed' },
];

const BOARD_COLUMNS: { value: ProjectStatus; label: string; dotClass: string }[] = [
    { value: 'planning', label: 'Planning', dotClass: 'bg-slate-400' },
    { value: 'active', label: 'Active', dotClass: 'bg-emerald-500' },
    { value: 'on_hold', label: 'On Hold', dotClass: 'bg-amber-500' },
    { value: 'completed', label: 'Completed', dotClass: 'bg-[#102D84]' },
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

function daysUntilDue(dueDate: string | null | undefined): number | null {
    if (!dueDate) return null;
    const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(due.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function computeProjectHealth(project: ProjectListItem): ProjectHealth {
    if (project.status === 'completed') return 'Healthy';

    const overdue = isOverdue(project.due_date, project.status);
    const overdueTasks = Number(project.overdue_tasks_count ?? 0);
    const totalTasks = Number(project.tasks_count ?? 0);
    const completedTasks = Number(project.completed_tasks_count ?? 0);
    const taskPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    const loggedHours = Number(project.logged_hours_sum ?? 0);
    const budget = Number(project.budget ?? 0);
    const budgetUtilization = budget > 0 ? (loggedHours * 150) / budget : 0;
    const daysLeft = daysUntilDue(project.due_date);

    if (
        overdue ||
        overdueTasks >= 2 ||
        budgetUtilization >= 1 ||
        (daysLeft !== null && daysLeft <= 3 && totalTasks > 0 && taskPct < 70)
    ) {
        return 'Delayed';
    }

    if (
        overdueTasks === 1 ||
        budgetUtilization >= 0.75 ||
        project.status === 'on_hold' ||
        (daysLeft !== null && daysLeft <= 7 && totalTasks > 0 && taskPct < 60)
    ) {
        return 'At Risk';
    }

    return 'Healthy';
}

const HEALTH_STYLES: Record<ProjectHealth, { badge: string; dot: string }> = {
    Healthy: {
        badge: 'border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132] dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300',
        dot: 'bg-emerald-500',
    },
    'At Risk': {
        badge: 'border-[#F6D58E] bg-[#FFF1C2] text-[#7A4B00] dark:border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300',
        dot: 'bg-amber-500',
    },
    Delayed: {
        badge: 'border-[#FECACA] bg-[#FEE2E2] text-[#8E1F0B] dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300',
        dot: 'bg-rose-500',
    },
};

function ProjectHealthBadge({ health }: { health: ProjectHealth }) {
    const style = HEALTH_STYLES[health];
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
            {health}
        </span>
    );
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
    const [companyFilter, setCompanyFilter] = useState<string>('all');
    const [ownerFilter, setOwnerFilter] = useState<string>('all');
    const [healthFilter, setHealthFilter] = useState<'all' | ProjectHealth>('all');
    const [budgetFilter, setBudgetFilter] = useState<'all' | 'under_10k' | '10k_50k' | 'over_50k'>('all');
    const [dueFilter, setDueFilter] = useState<'all' | 'this_month' | 'overdue'>('all');
    const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
    const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
    const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>({
        team: true,
        health: true,
        progress: true,
        budget: true,
        milestone: true,
        risks: true,
        ai: true,
    });
    const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [drawerProject, setDrawerProject] = useState<ProjectListItem | null>(null);
    const [viewMode, setViewMode] = useState<PortfolioViewMode>(() => {
        if (typeof window === 'undefined') return 'list';
        const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
        return saved === 'grid' || saved === 'board' || saved === 'list' || saved === 'roadmap'
            ? saved
            : 'list';
    });

    const [openMenuProjectId, setOpenMenuProjectId] = useState<number | null>(null);
    const [statusOverrides, setStatusOverrides] = useState<Record<number, ProjectStatus>>({});
    const [draggedProjectId, setDraggedProjectId] = useState<number | null>(null);
    const [dragOverStatus, setDragOverStatus] = useState<ProjectStatus | null>(null);
    const menuContainerRef = useRef<HTMLDivElement | null>(null);
    const menuPortalRef = useRef<HTMLDivElement | null>(null);
    const [menuPosition, setMenuPosition] = useState<{
        top: number;
        left: number;
        openUp: boolean;
    } | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
    const [editingProject, setEditingProject] = useState<ProjectListItem | null>(null);
    const [deletingProject, setDeletingProject] = useState<ProjectListItem | null>(null);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        setSearch(filters?.search ?? '');
        setStatusFilter((filters?.status as 'all' | ProjectStatus) || 'all');
        setPriorityFilter((filters?.priority as 'all' | PriorityLevel) || 'all');
    }, [filters?.search, filters?.status, filters?.priority]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
        }
    }, [viewMode]);

    useEffect(() => {
        setStatusOverrides({});
    }, [projectsList]);

    useEffect(() => {
        if (openMenuProjectId === null) return;
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                !menuContainerRef.current?.contains(target) &&
                !menuPortalRef.current?.contains(target)
            ) {
                setOpenMenuProjectId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [openMenuProjectId]);

    const normalizedProjects = useMemo(() => {
        return projectsList.map((project) =>
            statusOverrides[project.id]
                ? { ...project, status: statusOverrides[project.id] }
                : project,
        );
    }, [projectsList, statusOverrides]);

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
        const now = new Date();
        const monthPrefix = now.toISOString().slice(0, 7);
        const todayStr = now.toISOString().slice(0, 10);

        return normalizedProjects.filter((project) => {
            if (statusFilter !== 'all' && project.status !== statusFilter) return false;
            if (priorityFilter !== 'all' && project.priority !== priorityFilter) return false;
            if (companyFilter !== 'all') {
                if (companyFilter === 'internal') {
                    if (project.company_id) return false;
                } else if (String(project.company_id ?? '') !== companyFilter) {
                    return false;
                }
            }
            if (ownerFilter !== 'all') {
                if (ownerFilter === 'unassigned') {
                    if (project.owner_id) return false;
                } else if (String(project.owner_id ?? '') !== ownerFilter) {
                    return false;
                }
            }

            const intel = computeProjectIntelligence(project);
            if (healthFilter !== 'all' && intel.healthLabel !== healthFilter) return false;

            const budgetVal = Number(project.budget ?? 0);
            if (budgetFilter === 'under_10k' && budgetVal >= 10000) return false;
            if (budgetFilter === '10k_50k' && (budgetVal < 10000 || budgetVal > 50000)) return false;
            if (budgetFilter === 'over_50k' && budgetVal <= 50000) return false;

            const dueStr = project.due_date?.slice(0, 10) ?? '';
            if (dueFilter === 'this_month' && !dueStr.startsWith(monthPrefix)) return false;
            if (
                dueFilter === 'overdue' &&
                (!dueStr || dueStr >= todayStr || project.status === 'completed')
            ) {
                return false;
            }

            if (q) {
                const hay = [
                    project.number ?? '',
                    project.name,
                    project.description ?? '',
                    project.company?.name ?? '',
                    project.deal?.title ?? '',
                    project.owner?.name ?? '',
                    ...intel.tags,
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [
        normalizedProjects,
        search,
        statusFilter,
        priorityFilter,
        companyFilter,
        ownerFilter,
        healthFilter,
        budgetFilter,
        dueFilter,
    ]);

    const hasActiveFilters =
        search.trim() !== '' ||
        statusFilter !== 'all' ||
        priorityFilter !== 'all' ||
        companyFilter !== 'all' ||
        ownerFilter !== 'all' ||
        healthFilter !== 'all' ||
        budgetFilter !== 'all' ||
        dueFilter !== 'all';

    const clearAllFilters = () => {
        setSearch('');
        setStatusFilter('all');
        setPriorityFilter('all');
        setCompanyFilter('all');
        setOwnerFilter('all');
        setHealthFilter('all');
        setBudgetFilter('all');
        setDueFilter('all');
    };

    const stats = useMemo(() => {
        const total = normalizedProjects.length;
        const totalBudget = normalizedProjects.reduce((sum, p) => sum + Number(p.budget || 0), 0);
        const totalLogged = normalizedProjects.reduce(
            (sum, p) => sum + Number(p.logged_hours_sum || 0),
            0,
        );
        const activeCount = normalizedProjects.filter((p) => p.status === 'active').length;
        const onHoldCount = normalizedProjects.filter((p) => p.status === 'on_hold').length;
        const monthPrefix = new Date().toISOString().slice(0, 7);
        const dueThisMonthCount = normalizedProjects.filter((p) =>
            (p.due_date ?? '').startsWith(monthPrefix),
        ).length;
        const totalSpent = totalLogged * 150;
        const budgetUtilPct =
            totalBudget > 0 ? Math.min(100, Math.round((totalSpent / totalBudget) * 100)) : 0;

        const forecastRevenue = normalizedProjects.reduce((sum, p) => {
            const dealVal = Number(p.deal?.value ?? 0);
            const budgetVal = Number(p.budget ?? 0);
            return sum + (dealVal > 0 ? Math.max(dealVal, budgetVal) : budgetVal * 1.25);
        }, 0);

        const estCost = normalizedProjects.reduce((sum, p) => {
            const loggedCost = Number(p.logged_hours_sum ?? 0) * 150;
            const budgetVal = Number(p.budget ?? 0);
            return sum + Math.max(loggedCost, budgetVal * 0.75);
        }, 0);

        const estProfit = forecastRevenue - estCost;
        const profitMarginPct =
            forecastRevenue > 0 ? Math.round((estProfit / forecastRevenue) * 100) : 0;

        const budgetedProjects = normalizedProjects.filter((p) => Number(p.budget || 0) > 0);
        const avgUtilization =
            budgetedProjects.length > 0
                ? Math.round(
                      budgetedProjects.reduce((sum, p) => {
                          const budgetVal = Number(p.budget || 0);
                          const loggedCost = Number(p.logged_hours_sum || 0) * 150;
                          return sum + Math.min(150, (loggedCost / budgetVal) * 100);
                      }, 0) / budgetedProjects.length,
                  )
                : 0;

        let healthyCount = 0;
        let atRiskCount = 0;
        let delayedCount = 0;
        let openRisks = 0;

        normalizedProjects.forEach((p) => {
            const health = computeProjectHealth(p);
            const overdueTasks = Number(p.overdue_tasks_count ?? 0);
            if (health === 'Healthy') {
                healthyCount += 1;
                openRisks += overdueTasks;
            } else if (health === 'At Risk') {
                atRiskCount += 1;
                openRisks += Math.max(1, overdueTasks);
            } else {
                delayedCount += 1;
                openRisks += Math.max(2, overdueTasks);
            }
        });

        const csatRaw =
            total > 0
                ? (healthyCount * 4.9 + atRiskCount * 4.2 + delayedCount * 3.5) / total
                : 0;
        const csat = total > 0 ? Number(csatRaw.toFixed(1)) : 0;

        return {
            total,
            active: activeCount,
            onHold: onHoldCount,
            dueThisMonth: dueThisMonthCount,
            budget: totalBudget,
            budgetUtilPct,
            logged: totalLogged,
            forecastRevenue,
            estProfit,
            profitMarginPct,
            avgUtilization,
            openRisks,
            csat,
            health: {
                healthy: healthyCount,
                atRisk: atRiskCount,
                delayed: delayedCount,
            },
        };
    }, [normalizedProjects]);

    const toggleSelectProject = (id: number) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
    };

    const handleBulkStatus = (nextStatus: ProjectStatus) => {
        if (!canEdit || selectedIds.length === 0) return;
        selectedIds.forEach((id) => {
            const p = normalizedProjects.find((x) => x.id === id);
            if (p) handleMoveProjectStatus(p, nextStatus);
        });
        setSelectedIds([]);
    };

    const handleBulkPriority = (nextPriority: PriorityLevel) => {
        if (!canEdit || selectedIds.length === 0) return;
        selectedIds.forEach((id) => {
            const p = normalizedProjects.find((x) => x.id === id);
            if (p) {
                router.put(
                    `/projects/${p.id}`,
                    { name: p.name, priority: nextPriority },
                    { preserveScroll: true },
                );
            }
        });
        setSelectedIds([]);
    };

    const handleBulkManager = (ownerId: string) => {
        if (!canEdit || selectedIds.length === 0 || !ownerId) return;
        selectedIds.forEach((id) => {
            const p = normalizedProjects.find((x) => x.id === id);
            if (p) {
                router.put(
                    `/projects/${p.id}`,
                    { name: p.name, owner_id: Number(ownerId) },
                    { preserveScroll: true },
                );
            }
        });
        setSelectedIds([]);
    };

    const handleBulkExport = () => {
        const rows = filteredProjects.filter(
            (p) => selectedIds.length === 0 || selectedIds.includes(p.id),
        );
        const csv = [
            ['Name', 'Client', 'Status', 'Priority', 'Budget', 'Due Date'].join(','),
            ...rows.map((p) =>
                [
                    `"${p.name.replace(/"/g, '""')}"`,
                    `"${(p.company?.name ?? 'Internal').replace(/"/g, '""')}"`,
                    p.status,
                    p.priority,
                    Number(p.budget ?? 0),
                    p.due_date ?? '',
                ].join(','),
            ),
        ].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'projects-portfolio.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleMoveProjectStatus = (project: ProjectListItem, nextStatus: ProjectStatus) => {
        if (!canEdit || project.status === nextStatus) return;
        setStatusOverrides((prev) => ({ ...prev, [project.id]: nextStatus }));
        router.put(
            `/projects/${project.id}`,
            { name: project.name, status: nextStatus },
            {
                preserveScroll: true,
                onError: () => {
                    setStatusOverrides((prev) => {
                        const copy = { ...prev };
                        delete copy[project.id];
                        return copy;
                    });
                },
            },
        );
    };

    const handleDuplicateProject = (project: ProjectListItem) => {
        setOpenMenuProjectId(null);
        router.post(
            '/projects',
            {
                name: `${project.name} (Copy)`,
                description: project.description ?? '',
                status: 'planning',
                priority: project.priority,
                company_id: project.company_id ? String(project.company_id) : '',
                deal_id: project.deal_id ? String(project.deal_id) : '',
                owner_id: project.owner_id ? String(project.owner_id) : '',
                budget: String(project.budget ?? 0),
                start_date: project.start_date ? project.start_date.slice(0, 10) : '',
                due_date: project.due_date ? project.due_date.slice(0, 10) : '',
            },
            { preserveScroll: true },
        );
    };

    const handleArchiveProject = (project: ProjectListItem) => {
        setOpenMenuProjectId(null);
        handleMoveProjectStatus(project, 'on_hold');
    };

    const renderActionsMenu = (project: ProjectListItem) => {
        const isOpen = openMenuProjectId === project.id;
        return (
            <div
                className="relative"
                ref={isOpen ? menuContainerRef : undefined}
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    type="button"
                    onClick={(e) => {
                        if (isOpen) {
                            setOpenMenuProjectId(null);
                            setMenuPosition(null);
                            return;
                        }
                        const rect = e.currentTarget.getBoundingClientRect();
                        const openUp = window.innerHeight - rect.bottom < 220;
                        setMenuPosition({
                            top: openUp ? rect.top - 4 : rect.bottom + 4,
                            left: Math.max(8, rect.right - 160),
                            openUp,
                        });
                        setOpenMenuProjectId(project.id);
                    }}
                    className="rounded-md p-1 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                    title="Project actions"
                    aria-label="Project actions"
                >
                    <MoreVertical className="h-4 w-4" />
                </button>
                {isOpen &&
                    menuPosition &&
                    typeof document !== 'undefined' &&
                    createPortal(
                        <div
                            ref={menuPortalRef}
                            style={{
                                top: menuPosition.top,
                                left: menuPosition.left,
                                transform: menuPosition.openUp ? 'translateY(-100%)' : undefined,
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="fixed z-[70] w-40 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1 shadow-xl"
                        >
                            <Link
                                href={`/projects/${project.id}`}
                                onClick={() => setOpenMenuProjectId(null)}
                                className="flex items-center gap-2 px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <ExternalLink className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Open Project
                            </Link>
                            {canEdit && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setOpenMenuProjectId(null);
                                            openEditModal(project);
                                        }}
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Pencil className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDuplicateProject(project)}
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Copy className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        Duplicate
                                    </button>
                                    {project.status !== 'on_hold' && (
                                        <button
                                            type="button"
                                            onClick={() => handleArchiveProject(project)}
                                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Archive className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                            Archive
                                        </button>
                                    )}
                                    <div className="my-1 border-t border-[var(--crm-border)]" />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setOpenMenuProjectId(null);
                                            setDeletingProject(project);
                                        }}
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-[#8E1F0B] hover:bg-rose-500/10 dark:text-rose-400"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Delete
                                    </button>
                                </>
                            )}
                        </div>,
                        document.body,
                    )}
            </div>
        );
    };

    const applyTemplate = (template: ProjectTemplate) => {
        const todayIso = new Date().toISOString().slice(0, 10);
        setSelectedTemplateId(template.id);
        form.clearErrors();
        form.setData((prev) => ({
            ...prev,
            name: template.name,
            description: `${template.description}\n\nKey Deliverables: ${template.deliverables.join(', ')}`,
            status: template.defaultStatus,
            priority: template.defaultPriority,
            budget: String(template.suggestedBudget),
            start_date: todayIso,
            due_date: addDaysIso(todayIso, template.durationDays),
        }));
    };

    const clearTemplate = () => {
        setSelectedTemplateId(null);
        form.setData((prev) => ({
            ...prev,
            name: '',
            description: '',
            status: 'planning',
            priority: 'medium',
            budget: '0',
            start_date: '',
            due_date: '',
        }));
    };

    const openCreateModal = () => {
        setEditingProject(null);
        setSelectedTemplateId(null);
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
        setSelectedTemplateId(null);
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
            subtitle="Monitor portfolio health, delivery progress, budgets, and timelines."
            headerIcon={<FolderKanban className="h-5 w-5 text-[var(--crm-text-muted)]" />}
        >
            <div className="space-y-3">
                {/* Interactive Portfolio Health Summary Cards (Click to Filter) */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
                    <button
                        type="button"
                        onClick={clearAllFilters}
                        className={`polaris-card px-3 py-2.5 text-left transition hover:border-[var(--crm-accent)] ${
                            !hasActiveFilters ? 'ring-1 ring-[var(--crm-accent)]/40' : ''
                        }`}
                    >
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">Total Projects</div>
                        <div className="mt-0.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">{stats.total}</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setStatusFilter((s) => (s === 'active' ? 'all' : 'active'))}
                        className={`polaris-card px-3 py-2.5 text-left transition hover:border-[var(--crm-accent)] ${
                            statusFilter === 'active' ? 'ring-2 ring-emerald-500' : ''
                        }`}
                    >
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">Active</div>
                        <div className="mt-0.5 text-[18px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{stats.active}</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setHealthFilter((h) => (h === 'At Risk' ? 'all' : 'At Risk'))}
                        className={`polaris-card px-3 py-2.5 text-left transition hover:border-[var(--crm-accent)] ${
                            healthFilter === 'At Risk' ? 'ring-2 ring-amber-500' : ''
                        }`}
                    >
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">At-Risk</div>
                        <div className="mt-0.5 text-[18px] font-bold tabular-nums text-amber-600 dark:text-amber-400">{stats.health.atRisk}</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setHealthFilter((h) => (h === 'Delayed' ? 'all' : 'Delayed'))}
                        className={`polaris-card px-3 py-2.5 text-left transition hover:border-[var(--crm-accent)] ${
                            healthFilter === 'Delayed' ? 'ring-2 ring-rose-500' : ''
                        }`}
                    >
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">Delayed</div>
                        <div className="mt-0.5 text-[18px] font-bold tabular-nums text-rose-600 dark:text-rose-400">{stats.health.delayed}</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setStatusFilter((s) => (s === 'on_hold' ? 'all' : 'on_hold'))}
                        className={`polaris-card px-3 py-2.5 text-left transition hover:border-[var(--crm-accent)] ${
                            statusFilter === 'on_hold' ? 'ring-2 ring-slate-500' : ''
                        }`}
                    >
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">On-Hold</div>
                        <div className="mt-0.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">{stats.onHold}</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setDueFilter((d) => (d === 'this_month' ? 'all' : 'this_month'))}
                        className={`polaris-card px-3 py-2.5 text-left transition hover:border-[var(--crm-accent)] ${
                            dueFilter === 'this_month' ? 'ring-2 ring-blue-500' : ''
                        }`}
                    >
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">Due This Month</div>
                        <div className="mt-0.5 text-[18px] font-bold tabular-nums text-blue-700 dark:text-sky-400">{stats.dueThisMonth}</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setBudgetFilter((b) => (b === 'over_50k' ? 'all' : 'over_50k'))}
                        className={`polaris-card px-3 py-2.5 text-left transition hover:border-[var(--crm-accent)] ${
                            budgetFilter === 'over_50k' ? 'ring-2 ring-indigo-500' : ''
                        }`}
                    >
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">Budget Util.</div>
                        <div className="mt-0.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">{stats.budgetUtilPct}%</div>
                    </button>

                    <div className="polaris-card px-3 py-2.5 text-left">
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">Rev. Forecast</div>
                        <div className="mt-0.5 text-[16px] font-bold tabular-nums text-blue-700 dark:text-sky-300">
                            {formatCurrency(stats.forecastRevenue)}
                        </div>
                    </div>

                    <div className="polaris-card px-3 py-2.5 text-left">
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">Resource Util.</div>
                        <div className="mt-0.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">{stats.avgUtilization}%</div>
                    </div>
                </div>

                {/* Saved Views + Drill-Down Filter & 8-Mode View Toolbar */}
                <div className="polaris-card space-y-2.5 px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                            <div className="relative min-w-[180px] flex-1 sm:max-w-[220px]">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search projects, tags, clients..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>

                            {/* Saved Filter Views */}
                            <div className="hidden flex-wrap items-center gap-1 lg:flex">
                                <button
                                    type="button"
                                    onClick={() => {
                                        clearAllFilters();
                                        setHealthFilter('Delayed');
                                        if (auth.user?.id) setOwnerFilter(String(auth.user.id));
                                    }}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/70 px-2.5 py-1 text-[11.5px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                >
                                    My Delayed
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        clearAllFilters();
                                        setBudgetFilter('over_50k');
                                    }}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/70 px-2.5 py-1 text-[11.5px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                >
                                    High Revenue ($50k+)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        clearAllFilters();
                                        setDueFilter('this_month');
                                    }}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/70 px-2.5 py-1 text-[11.5px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                >
                                    Due This Month
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => setMoreFiltersOpen((v) => !v)}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition ${
                                    moreFiltersOpen || hasActiveFilters
                                        ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                        : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)]'
                                }`}
                            >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Filters
                            </button>

                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setColumnsMenuOpen((v) => !v)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Columns3 className="h-3.5 w-3.5" />
                                    Columns
                                </button>
                                {columnsMenuOpen && (
                                    <div className="absolute left-0 z-30 mt-1 w-48 space-y-1 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5 shadow-xl">
                                        {[
                                            ['team', 'Team Allocation'],
                                            ['health', 'Health Score'],
                                            ['progress', 'Progress'],
                                            ['budget', 'Budget Intelligence'],
                                            ['milestone', 'Next Milestone'],
                                            ['risks', 'Risk Indicator'],
                                            ['ai', 'AI Insight'],
                                        ].map(([k, lbl]) => (
                                            <label key={k} className="flex items-center gap-2 text-[12px] text-[var(--crm-text)]">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(visibleCols[k])}
                                                    onChange={(e) =>
                                                        setVisibleCols((prev) => ({
                                                            ...prev,
                                                            [k]: e.target.checked,
                                                        }))
                                                    }
                                                    className="h-3.5 w-3.5 rounded"
                                                />
                                                {lbl}
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <X className="h-3.5 w-3.5" />
                                    Clear
                                </button>
                            )}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <div className="inline-flex flex-wrap rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                                {(
                                    [
                                        { key: 'list', label: 'List', icon: List },
                                        { key: 'board', label: 'Board', icon: Kanban },
                                        { key: 'grid', label: 'Grid', icon: LayoutGrid },
                                        { key: 'timeline', label: 'Timeline', icon: CalendarRange },
                                        { key: 'gantt', label: 'Gantt', icon: Layers },
                                        { key: 'workload', label: 'Workload', icon: Users },
                                        { key: 'roadmap', label: 'Roadmap', icon: TrendingUp },
                                        { key: 'calendar', label: 'Calendar', icon: Calendar },
                                    ] as const
                                ).map((v) => {
                                    const Icon = v.icon;
                                    return (
                                        <button
                                            key={v.key}
                                            type="button"
                                            onClick={() => setViewMode(v.key)}
                                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium transition ${
                                                viewMode === v.key
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            <Icon className="h-3.5 w-3.5" />
                                            <span className="hidden sm:inline">{v.label}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={openCreateModal}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    New Project
                                </button>
                            )}
                        </div>
                    </div>

                    {moreFiltersOpen && (
                        <div className="grid grid-cols-2 gap-2 border-t border-[var(--crm-border)] pt-2.5 sm:grid-cols-4 lg:grid-cols-7">
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12px] text-[var(--crm-text)]"
                            >
                                {STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                            <select
                                value={priorityFilter}
                                onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityLevel)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12px] text-[var(--crm-text)]"
                            >
                                {PRIORITIES.map((p) => (
                                    <option key={p.value} value={p.value}>{p.label}</option>
                                ))}
                            </select>
                            <select
                                value={healthFilter}
                                onChange={(e) => setHealthFilter(e.target.value as 'all' | ProjectHealth)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12px] text-[var(--crm-text)]"
                            >
                                <option value="all">All Health</option>
                                <option value="Healthy">Healthy (80-100)</option>
                                <option value="At Risk">At Risk (60-79)</option>
                                <option value="Delayed">Delayed (&lt;60)</option>
                            </select>
                            <select
                                value={companyFilter}
                                onChange={(e) => setCompanyFilter(e.target.value)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12px] text-[var(--crm-text)]"
                            >
                                <option value="all">All Clients</option>
                                <option value="internal">Internal</option>
                                {companies.map((company) => (
                                    <option key={company.id} value={String(company.id)}>{company.name}</option>
                                ))}
                            </select>
                            <select
                                value={ownerFilter}
                                onChange={(e) => setOwnerFilter(e.target.value)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12px] text-[var(--crm-text)]"
                            >
                                <option value="all">All Managers</option>
                                <option value="unassigned">Unassigned</option>
                                {members.map((member) => (
                                    <option key={member.id} value={String(member.id)}>{member.name}</option>
                                ))}
                            </select>
                            <select
                                value={budgetFilter}
                                onChange={(e) => setBudgetFilter(e.target.value as 'all' | 'under_10k' | '10k_50k' | 'over_50k')}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12px] text-[var(--crm-text)]"
                            >
                                <option value="all">Any Budget</option>
                                <option value="under_10k">Under $10k</option>
                                <option value="10k_50k">$10k – $50k</option>
                                <option value="over_50k">$50k+</option>
                            </select>
                            <select
                                value={dueFilter}
                                onChange={(e) => setDueFilter(e.target.value as 'all' | 'this_month' | 'overdue')}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12px] text-[var(--crm-text)]"
                            >
                                <option value="all">Any Due Date</option>
                                <option value="this_month">Due This Month</option>
                                <option value="overdue">Overdue</option>
                            </select>
                        </div>
                    )}
                </div>

                {/* Bulk Operations Bar */}
                {canEdit && selectedIds.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--crm-accent)]/40 bg-[var(--crm-accent)]/10 px-4 py-2 text-[12px]">
                        <span className="font-semibold text-[var(--crm-text)]">
                            {selectedIds.length} project(s) selected
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                defaultValue=""
                                onChange={(e) => {
                                    if (e.target.value) handleBulkStatus(e.target.value as ProjectStatus);
                                    e.target.value = '';
                                }}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12px]"
                            >
                                <option value="">Change Status...</option>
                                <option value="planning">Planning</option>
                                <option value="active">Active</option>
                                <option value="on_hold">On Hold</option>
                                <option value="completed">Completed</option>
                            </select>
                            <select
                                defaultValue=""
                                onChange={(e) => {
                                    if (e.target.value) handleBulkPriority(e.target.value as PriorityLevel);
                                    e.target.value = '';
                                }}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12px]"
                            >
                                <option value="">Update Priority...</option>
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                            <select
                                defaultValue=""
                                onChange={(e) => {
                                    if (e.target.value) handleBulkManager(e.target.value);
                                    e.target.value = '';
                                }}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12px]"
                            >
                                <option value="">Assign Manager...</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>{m.name}</option>
                                ))}
                            </select>
                            <button
                                type="button"
                                onClick={handleBulkExport}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 font-medium text-[var(--crm-text)]"
                            >
                                <Download className="h-3.5 w-3.5" />
                                Export
                            </button>
                            <button
                                type="button"
                                onClick={() => handleBulkStatus('on_hold')}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 font-medium text-[var(--crm-text)]"
                            >
                                <Archive className="h-3.5 w-3.5" />
                                Archive
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedIds([])}
                                className="font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                            >
                                Clear
                            </button>
                        </div>
                    </div>
                )}

                <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
                    <div className="min-w-0 flex-1">

                {/* Projects Grid, Board, or List */}
                {filteredProjects.length === 0 && viewMode !== 'board' ? (
                    <div className="polaris-card border-dashed px-6 py-12 text-center">
                        <FolderKanban className="mx-auto h-8 w-8 text-[var(--crm-text-muted)] opacity-60" />
                        <h3 className="mt-2.5 text-[14px] font-semibold text-[var(--crm-text)]">
                            No projects match your filters
                        </h3>
                        <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                            Try adjusting your status, owner, or search query, or launch a new project.
                        </p>
                        {canEdit && (
                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                New Project
                            </button>
                        )}
                    </div>
                ) : viewMode === 'board' ? (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                        {BOARD_COLUMNS.map((col) => {
                            const columnProjects = filteredProjects.filter(
                                (p) => p.status === col.value,
                            );
                            const isDragTarget = dragOverStatus === col.value;
                            return (
                                <div
                                    key={col.value}
                                    onDragOver={(e) => {
                                        if (!canEdit) return;
                                        e.preventDefault();
                                        if (dragOverStatus !== col.value) {
                                            setDragOverStatus(col.value);
                                        }
                                    }}
                                    onDragLeave={() => {
                                        if (dragOverStatus === col.value) {
                                            setDragOverStatus(null);
                                        }
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        setDragOverStatus(null);
                                        if (!canEdit || draggedProjectId === null) return;
                                        const moved = normalizedProjects.find(
                                            (p) => p.id === draggedProjectId,
                                        );
                                        setDraggedProjectId(null);
                                        if (moved) {
                                            handleMoveProjectStatus(moved, col.value);
                                        }
                                    }}
                                    className={`flex min-h-[380px] flex-col rounded-xl border bg-[var(--crm-surface-muted)]/60 p-2.5 transition ${
                                        isDragTarget
                                            ? 'border-[#102D84] ring-2 ring-[#102D84]/20'
                                            : 'border-[var(--crm-border)]'
                                    }`}
                                >
                                    <div className="mb-2.5 flex items-center justify-between px-1">
                                        <div className="flex items-center gap-2">
                                            <span className={`h-2 w-2 rounded-full ${col.dotClass}`} />
                                            <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                {col.label}
                                            </span>
                                        </div>
                                        <span className="rounded-full bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--crm-text-muted)] border border-[var(--crm-border)]">
                                            {columnProjects.length}
                                        </span>
                                    </div>

                                    <div className="flex flex-1 flex-col gap-2">
                                        {columnProjects.length === 0 ? (
                                            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--crm-border)] p-4 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                Drop project here
                                            </div>
                                        ) : (
                                            columnProjects.map((project) => {
                                                const totalTasks = Number(project.tasks_count ?? 0);
                                                const completedTasks = Number(
                                                    project.completed_tasks_count ?? 0,
                                                );
                                                const taskPct =
                                                    totalTasks > 0
                                                        ? Math.round(
                                                              (completedTasks / totalTasks) * 100,
                                                          )
                                                        : 0;
                                                const health = computeProjectHealth(project);
                                                const overdue = isOverdue(
                                                    project.due_date,
                                                    project.status,
                                                );

                                                return (
                                                    <div
                                                        key={project.id}
                                                        draggable={canEdit}
                                                        onDragStart={() =>
                                                            setDraggedProjectId(project.id)
                                                        }
                                                        onDragEnd={() => {
                                                            setDraggedProjectId(null);
                                                            setDragOverStatus(null);
                                                        }}
                                                        className={`polaris-card p-3 transition hover:border-[var(--crm-border-strong)] ${
                                                            canEdit
                                                                ? 'cursor-grab active:cursor-grabbing'
                                                                : ''
                                                        } ${
                                                            draggedProjectId === project.id
                                                                ? 'opacity-60'
                                                                : ''
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between gap-1.5">
                                                            <div className="flex flex-wrap items-center gap-1">
                                                                <PriorityBadge
                                                                    priority={project.priority}
                                                                />
                                                                <ProjectHealthBadge health={health} />
                                                            </div>
                                                            {renderActionsMenu(project)}
                                                        </div>

                                                        {project.number && (
                                                            <div className="mt-2 font-mono text-[11px] font-semibold text-[var(--crm-accent)]">
                                                                {project.number}
                                                            </div>
                                                        )}
                                                        <Link
                                                            href={`/projects/${project.id}`}
                                                            className={`${project.number ? 'mt-0.5' : 'mt-2'} block line-clamp-1 text-[14px] font-semibold text-[var(--crm-text)] transition hover:text-[var(--crm-accent)]`}
                                                        >
                                                            {project.name}
                                                        </Link>

                                                        <div className="mt-2 flex items-center gap-2">
                                                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                                <div
                                                                    className="h-full rounded-full bg-[#102D84] transition-all dark:bg-blue-400"
                                                                    style={{ width: `${taskPct}%` }}
                                                                />
                                                            </div>
                                                            <span className="text-[11px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                                {taskPct}%
                                                            </span>
                                                        </div>

                                                        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--crm-text-muted)]">
                                                            <span className="truncate font-medium text-[var(--crm-text)]">
                                                                {project.company?.name ?? 'Internal'}
                                                            </span>
                                                            <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                                {formatCurrency(project.budget)}
                                                            </span>
                                                        </div>

                                                        <div className="mt-2 flex items-center justify-between border-t border-[var(--crm-border)] pt-2 text-[11px]">
                                                            <div className="flex min-w-0 items-center gap-1.5">
                                                                {project.owner ? (
                                                                    <>
                                                                        <span
                                                                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                                                                            style={{
                                                                                backgroundColor:
                                                                                    project.owner
                                                                                        .avatar_color ||
                                                                                    '#6366f1',
                                                                            }}
                                                                        >
                                                                            {initials(
                                                                                project.owner.name,
                                                                            )}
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
                                                                className={`shrink-0 tabular-nums ${
                                                                    overdue
                                                                        ? 'font-semibold text-[#8E1F0B] dark:text-rose-400'
                                                                        : 'text-[var(--crm-text-muted)]'
                                                                }`}
                                                            >
                                                                {formatDate(project.due_date)}
                                                            </span>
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
                ) : viewMode === 'list' ? (
                    <div className="polaris-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead>
                                    <tr className="sticky top-0 z-10 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[11.5px] font-semibold text-[var(--crm-text-muted)]">
                                        {canEdit && (
                                            <th className="w-8 px-3 py-2.5">
                                                <input
                                                    type="checkbox"
                                                    checked={
                                                        filteredProjects.length > 0 &&
                                                        selectedIds.length === filteredProjects.length
                                                    }
                                                    onChange={(e) =>
                                                        setSelectedIds(
                                                            e.target.checked
                                                                ? filteredProjects.map((p) => p.id)
                                                                : [],
                                                        )
                                                    }
                                                    className="h-3.5 w-3.5 rounded"
                                                    aria-label="Select all projects"
                                                />
                                            </th>
                                        )}
                                        <th className="px-3 py-2.5">Project</th>
                                        {visibleCols.team && <th className="px-3 py-2.5">Team</th>}
                                        <th className="px-3 py-2.5">Status</th>
                                        {visibleCols.health && <th className="px-3 py-2.5">Health Score</th>}
                                        {visibleCols.progress && <th className="px-3 py-2.5">Progress</th>}
                                        {visibleCols.budget && <th className="px-3 py-2.5">Budget Intelligence</th>}
                                        {visibleCols.milestone && <th className="px-3 py-2.5">Next Milestone</th>}
                                        {visibleCols.risks && <th className="px-3 py-2.5">Risks</th>}
                                        {visibleCols.ai && <th className="px-3 py-2.5">AI Insight</th>}
                                        <th className="px-3 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredProjects.map((project) => {
                                        const totalTasks = Number(project.tasks_count ?? 0);
                                        const completedTasks = Number(
                                            project.completed_tasks_count ?? 0,
                                        );
                                        const intel = computeProjectIntelligence(project);
                                        const isExpanded = !!expandedIds[project.id];
                                        const isSelected = selectedIds.includes(project.id);
                                        const colCount =
                                            (canEdit ? 1 : 0) +
                                            3 +
                                            Object.values(visibleCols).filter(Boolean).length;

                                        return (
                                            <React.Fragment key={project.id}>
                                                <tr
                                                    onClick={() => setDrawerProject(project)}
                                                    className={`cursor-pointer transition hover:bg-[var(--crm-surface-muted)]/60 ${
                                                        drawerProject?.id === project.id
                                                            ? 'bg-[var(--crm-accent)]/5'
                                                            : ''
                                                    }`}
                                                >
                                                    {canEdit && (
                                                        <td
                                                            className="px-3 py-2.5"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() =>
                                                                    toggleSelectProject(project.id)
                                                                }
                                                                className="h-3.5 w-3.5 rounded"
                                                                aria-label={`Select ${project.name}`}
                                                            />
                                                        </td>
                                                    )}
                                                    <td className="min-w-[230px] px-3 py-2.5">
                                                        <div className="flex items-start gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setExpandedIds((prev) => ({
                                                                        ...prev,
                                                                        [project.id]: !prev[project.id],
                                                                    }));
                                                                }}
                                                                className="mt-0.5 rounded p-0.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                                aria-label="Expand project snapshot"
                                                            >
                                                                {isExpanded ? (
                                                                    <ChevronDown className="h-3.5 w-3.5" />
                                                                ) : (
                                                                    <ChevronRight className="h-3.5 w-3.5" />
                                                                )}
                                                            </button>
                                                            <div className="min-w-0">
                                                                {project.number && (
                                                                    <div className="font-mono text-[11px] font-semibold text-[var(--crm-accent)]">
                                                                        {project.number}
                                                                    </div>
                                                                )}
                                                                <Link
                                                                    href={`/projects/${project.id}`}
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                                >
                                                                    {project.name}
                                                                </Link>
                                                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                                                    <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                                        {project.company?.name ?? 'Internal'}
                                                                    </span>
                                                                    {intel.tags.slice(0, 2).map((tag) => (
                                                                        <span
                                                                            key={tag}
                                                                            className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.2 text-[10px] font-medium text-[var(--crm-text-muted)]"
                                                                        >
                                                                            {tag}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {visibleCols.team && (
                                                        <td className="px-3 py-2.5">
                                                            {project.owner ? (
                                                                <div
                                                                    className="flex items-center -space-x-1.5"
                                                                    title={`Manager: ${project.owner.name}`}
                                                                >
                                                                    <span
                                                                        className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--crm-surface)] text-[10px] font-semibold text-white"
                                                                        style={{
                                                                            backgroundColor:
                                                                                project.owner.avatar_color ||
                                                                                '#102D84',
                                                                        }}
                                                                    >
                                                                        {initials(project.owner.name)}
                                                                    </span>
                                                                    {members.length > 1 && (
                                                                        <span className="flex h-6 items-center justify-center rounded-full border-2 border-[var(--crm-surface)] bg-[var(--crm-surface-muted)] px-1.5 text-[10px] font-medium text-[var(--crm-text-muted)]">
                                                                            +{Math.min(3, members.length - 1)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                    Unassigned
                                                                </span>
                                                            )}
                                                        </td>
                                                    )}

                                                    <td className="px-3 py-2.5">
                                                        <div className="flex flex-col gap-1">
                                                            <ProjectStatusBadge status={project.status} />
                                                            <PriorityBadge priority={project.priority} />
                                                        </div>
                                                    </td>

                                                    {visibleCols.health && (
                                                        <td className="min-w-[125px] px-3 py-2.5">
                                                            <div className="flex items-center justify-between text-[11.5px] font-semibold tabular-nums">
                                                                <span
                                                                    className={
                                                                        intel.healthLabel === 'Healthy'
                                                                            ? 'text-emerald-700 dark:text-emerald-400'
                                                                            : intel.healthLabel === 'At Risk'
                                                                              ? 'text-amber-700 dark:text-amber-400'
                                                                              : 'text-rose-700 dark:text-rose-400'
                                                                    }
                                                                >
                                                                    {intel.score}/100
                                                                </span>
                                                                <span className="text-[10.5px] font-normal text-[var(--crm-text-muted)]">
                                                                    {intel.healthLabel}
                                                                </span>
                                                            </div>
                                                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                                <div
                                                                    className={`h-full rounded-full ${
                                                                        intel.healthLabel === 'Healthy'
                                                                            ? 'bg-emerald-500'
                                                                            : intel.healthLabel === 'At Risk'
                                                                              ? 'bg-amber-500'
                                                                              : 'bg-rose-500'
                                                                    }`}
                                                                    style={{ width: `${intel.score}%` }}
                                                                />
                                                            </div>
                                                        </td>
                                                    )}

                                                    {visibleCols.progress && (
                                                        <td className="min-w-[130px] px-3 py-2.5">
                                                            <div className="flex items-center gap-2">
                                                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                                    <div
                                                                        className="h-full rounded-full bg-[#102D84] dark:bg-blue-400"
                                                                        style={{ width: `${intel.taskPct}%` }}
                                                                    />
                                                                </div>
                                                                <span className="text-[12px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                                    {intel.taskPct}%
                                                                </span>
                                                            </div>
                                                            <div className="mt-0.5 text-[11px] tabular-nums text-[var(--crm-text-muted)]">
                                                                Tasks: {completedTasks}/{totalTasks}
                                                            </div>
                                                        </td>
                                                    )}

                                                    {visibleCols.budget && (
                                                        <td className="min-w-[140px] px-3 py-2.5 text-[12px] tabular-nums">
                                                            <div className="font-semibold text-[var(--crm-text)]">
                                                                {formatCurrency(intel.budget)}
                                                            </div>
                                                            <div
                                                                className={`text-[11px] ${
                                                                    intel.budgetAlert
                                                                        ? 'font-semibold text-amber-700 dark:text-amber-400'
                                                                        : 'text-[var(--crm-text-muted)]'
                                                                }`}
                                                            >
                                                                Used: {formatCurrency(intel.spent)} ({intel.budgetUsedPct}%)
                                                            </div>
                                                        </td>
                                                    )}

                                                    {visibleCols.milestone && (
                                                        <td className="min-w-[150px] px-3 py-2.5 text-[12px]">
                                                            <div className="truncate max-w-[150px] font-medium text-[var(--crm-text)]">
                                                                {intel.nextMilestoneTitle}
                                                            </div>
                                                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                                                                <span className="text-[var(--crm-text-muted)]">
                                                                    {intel.nextMilestoneDueLabel}
                                                                </span>
                                                                <span
                                                                    className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${
                                                                        intel.countdownTone === 'overdue'
                                                                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                                                            : intel.countdownTone === 'soon'
                                                                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                                                                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                                                    }`}
                                                                >
                                                                    {intel.countdownLabel}
                                                                </span>
                                                            </div>
                                                        </td>
                                                    )}

                                                    {visibleCols.risks && (
                                                        <td className="px-3 py-2.5 text-[12px] whitespace-nowrap">
                                                            {intel.openRisks > 0 ? (
                                                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                                                                    <AlertTriangle className="h-3 w-3" />
                                                                    {intel.openRisks}
                                                                </span>
                                                            ) : (
                                                                <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                                                    Clear
                                                                </span>
                                                            )}
                                                        </td>
                                                    )}

                                                    {visibleCols.ai && (
                                                        <td className="max-w-[200px] px-3 py-2.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                            <div className="flex items-start gap-1">
                                                                <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[var(--crm-accent)]" />
                                                                <span className="line-clamp-2">{intel.aiInsight}</span>
                                                            </div>
                                                        </td>
                                                    )}

                                                    <td
                                                        className="px-3 py-2.5 text-right"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="inline-flex justify-end">
                                                            {renderActionsMenu(project)}
                                                        </div>
                                                    </td>
                                                </tr>

                                                {isExpanded && (
                                                    <tr className="bg-[var(--crm-surface-muted)]/35">
                                                        <td colSpan={colCount} className="px-6 py-3.5">
                                                            <div className="flex flex-wrap items-center justify-between gap-4">
                                                                <div className="flex flex-wrap items-center gap-6 text-[12px]">
                                                                    <div>
                                                                        <span className="text-[var(--crm-text-muted)]">Tasks: </span>
                                                                        <strong className="text-[var(--crm-text)]">
                                                                            {completedTasks} / {totalTasks} Complete
                                                                        </strong>
                                                                    </div>
                                                                    <div>
                                                                        <span className="text-[var(--crm-text-muted)]">Remaining Budget: </span>
                                                                        <strong className="text-[var(--crm-text)]">
                                                                            {formatCurrency(intel.remaining)}
                                                                        </strong>
                                                                    </div>
                                                                    <div>
                                                                        <span className="text-[var(--crm-text-muted)]">Open Risks: </span>
                                                                        <strong className="text-amber-700 dark:text-amber-400">
                                                                            {intel.openRisks}
                                                                        </strong>
                                                                    </div>
                                                                </div>
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <Link
                                                                        href={`/projects/${project.id}`}
                                                                        className="rounded-lg bg-[var(--crm-primary)] px-3 py-1 text-[11.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                                                    >
                                                                        Open Project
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
                                                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        Ask AI
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setDrawerProject(project)}
                                                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        Action Panel
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : viewMode === 'roadmap' || viewMode === 'timeline' || viewMode === 'gantt' ? (
                    (() => {
                        const DAY_MS = 1000 * 60 * 60 * 24;
                        const todayMs = new Date().setHours(0, 0, 0, 0);
                        const parsedRanges = filteredProjects.map((project) => {
                            const startRaw = project.start_date || project.created_at;
                            const startMs = startRaw
                                ? new Date(`${startRaw.slice(0, 10)}T00:00:00`).getTime()
                                : todayMs;
                            const dueMs = project.due_date
                                ? new Date(`${project.due_date.slice(0, 10)}T00:00:00`).getTime()
                                : startMs + 30 * DAY_MS;
                            const safeStart = Number.isNaN(startMs) ? todayMs : startMs;
                            const safeDue =
                                Number.isNaN(dueMs) || dueMs <= safeStart
                                    ? safeStart + 14 * DAY_MS
                                    : dueMs;
                            return {
                                project,
                                startMs: safeStart,
                                dueMs: safeDue,
                                hasDates: Boolean(project.start_date || project.due_date),
                            };
                        });

                        const rawMin = Math.min(
                            todayMs - 7 * DAY_MS,
                            ...parsedRanges.map((r) => r.startMs),
                        );
                        const rawMax = Math.max(
                            todayMs + 30 * DAY_MS,
                            ...parsedRanges.map((r) => r.dueMs),
                        );
                        const minMs = rawMin - 3 * DAY_MS;
                        const maxMs = Math.max(rawMax + 5 * DAY_MS, minMs + 14 * DAY_MS);
                        const spanMs = maxMs - minMs;

                        const tickCount = 6;
                        const ticks = Array.from({ length: tickCount }, (_, idx) => {
                            const ms = minMs + (spanMs * idx) / (tickCount - 1);
                            const label = new Date(ms).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                            });
                            return { pct: (idx / (tickCount - 1)) * 100, label };
                        });

                        const todayPct = ((todayMs - minMs) / spanMs) * 100;
                        const showTodayLine = todayPct >= 0 && todayPct <= 100;

                        return (
                            <div className="polaris-card overflow-hidden">
                                <div className="overflow-x-auto">
                                    <div className="min-w-[780px]">
                                        {/* Timeline Header */}
                                        <div className="flex items-center border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2.5 text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            <div className="w-64 shrink-0 pr-4">
                                                Project &amp; Owner
                                            </div>
                                            <div className="relative flex-1">
                                                <div className="flex justify-between text-[11px] tabular-nums">
                                                    {ticks.map((tick, idx) => (
                                                        <span key={idx}>{tick.label}</span>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Timeline Rows */}
                                        <div className="divide-y divide-[var(--crm-border)]">
                                            {parsedRanges.map(
                                                ({ project, startMs, dueMs, hasDates }) => {
                                                    const leftPct = Math.max(
                                                        0,
                                                        Math.min(
                                                            96,
                                                            ((startMs - minMs) / spanMs) * 100,
                                                        ),
                                                    );
                                                    const rightPct = Math.max(
                                                        leftPct + 4,
                                                        Math.min(
                                                            100,
                                                            ((dueMs - minMs) / spanMs) * 100,
                                                        ),
                                                    );
                                                    const widthPct = Math.max(4, rightPct - leftPct);

                                                    const totalTasks = Number(
                                                        project.tasks_count ?? 0,
                                                    );
                                                    const completedTasks = Number(
                                                        project.completed_tasks_count ?? 0,
                                                    );
                                                    const taskPct =
                                                        totalTasks > 0
                                                            ? Math.round(
                                                                  (completedTasks / totalTasks) *
                                                                      100,
                                                              )
                                                            : 0;
                                                    const health = computeProjectHealth(project);

                                                    const barBg =
                                                        health === 'Delayed'
                                                            ? 'bg-rose-500/20 border-rose-500/50 text-[#8E1F0B] dark:text-rose-200'
                                                            : health === 'At Risk'
                                                              ? 'bg-amber-500/20 border-amber-500/50 text-[#7A4B00] dark:text-amber-200'
                                                              : 'bg-[#102D84]/15 border-[#102D84]/40 text-[#102D84] dark:bg-blue-500/20 dark:border-blue-400/40 dark:text-blue-200';

                                                    const fillBg =
                                                        health === 'Delayed'
                                                            ? 'bg-rose-500/35'
                                                            : health === 'At Risk'
                                                              ? 'bg-amber-500/35'
                                                              : 'bg-[#102D84]/30 dark:bg-blue-400/35';

                                                    return (
                                                        <div
                                                            key={project.id}
                                                            className="flex items-center px-4 py-2.5 transition hover:bg-[var(--crm-surface-muted)]/60"
                                                        >
                                                            <div className="w-64 shrink-0 pr-4">
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <Link
                                                                        href={`/projects/${project.id}`}
                                                                        className="truncate text-[13px] font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                                        title={project.number ? `${project.number}: ${project.name}` : project.name}
                                                                    >
                                                                        {project.number && (
                                                                            <span className="mr-1.5 font-mono text-[11px] font-semibold text-[var(--crm-accent)]">
                                                                                {project.number}
                                                                            </span>
                                                                        )}
                                                                        {project.name}
                                                                    </Link>
                                                                    <ProjectHealthBadge
                                                                        health={health}
                                                                    />
                                                                </div>
                                                                <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                                                    <span className="truncate">
                                                                        {project.company?.name ??
                                                                            'Internal'}
                                                                    </span>
                                                                    <span>&middot;</span>
                                                                    <span className="truncate">
                                                                        {project.owner?.name ??
                                                                            'Unassigned'}
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            <div className="relative h-9 flex-1 rounded-md bg-[var(--crm-surface-muted)]/50">
                                                                {showTodayLine && (
                                                                    <div
                                                                        className="pointer-events-none absolute inset-y-0 z-10 w-px bg-rose-500/70"
                                                                        style={{
                                                                            left: `${todayPct}%`,
                                                                        }}
                                                                        title="Today"
                                                                    />
                                                                )}

                                                                <Link
                                                                    href={`/projects/${project.id}`}
                                                                    style={{
                                                                        left: `${leftPct}%`,
                                                                        width: `${widthPct}%`,
                                                                    }}
                                                                    title={`${project.name}: ${
                                                                        project.start_date
                                                                            ? formatDate(
                                                                                  project.start_date,
                                                                              )
                                                                            : 'Start TBD'
                                                                    } → ${formatDate(
                                                                        project.due_date,
                                                                    )} (${taskPct}% complete)`}
                                                                    className={`absolute top-1.5 bottom-1.5 flex items-center overflow-hidden rounded-md border px-2 text-[11px] font-semibold transition hover:opacity-90 ${barBg} ${
                                                                        !hasDates
                                                                            ? 'border-dashed opacity-75'
                                                                            : ''
                                                                    }`}
                                                                >
                                                                    <div
                                                                        className={`pointer-events-none absolute inset-y-0 left-0 ${fillBg}`}
                                                                        style={{
                                                                            width: `${taskPct}%`,
                                                                        }}
                                                                    />
                                                                    <span className="relative z-10 truncate">
                                                                        {hasDates
                                                                            ? `${taskPct}% · ${formatDate(project.due_date)}`
                                                                            : 'Unscheduled'}
                                                                    </span>
                                                                </Link>
                                                            </div>
                                                        </div>
                                                    );
                                                },
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })()
                ) : viewMode === 'workload' ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {members.map((member) => {
                            const owned = filteredProjects.filter((p) => p.owner_id === member.id);
                            const hours = owned.reduce(
                                (sum, p) => sum + Number(p.logged_hours_sum ?? 0),
                                0,
                            );
                            const util = Math.min(130, owned.length * 25 + Math.round(hours * 1.5));
                            return (
                                <div key={member.id} className="polaris-card space-y-3 p-4">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2.5">
                                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#102D84] text-[11px] font-bold text-white">
                                                {initials(member.name)}
                                            </span>
                                            <div>
                                                <div className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                                    {member.name}
                                                </div>
                                                <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                    {owned.length} project(s) · {hours.toFixed(1)}h
                                                </div>
                                            </div>
                                        </div>
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                                util > 100
                                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                                    : util >= 70
                                                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                                                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                            }`}
                                        >
                                            {util}% {util > 100 ? 'Overloaded' : 'Available'}
                                        </span>
                                    </div>
                                    <div className="h-2 overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                        <div
                                            className={`h-full rounded-full ${
                                                util > 100
                                                    ? 'bg-rose-500'
                                                    : util >= 70
                                                      ? 'bg-amber-500'
                                                      : 'bg-emerald-500'
                                            }`}
                                            style={{ width: `${Math.min(100, util)}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : viewMode === 'calendar' ? (
                    <div className="polaris-card divide-y divide-[var(--crm-border)] overflow-hidden">
                        {filteredProjects
                            .slice()
                            .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
                            .map((project) => (
                                <Link
                                    key={project.id}
                                    href={`/projects/${project.id}`}
                                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--crm-surface-muted)]/60"
                                >
                                    <div className="flex items-center gap-3">
                                        <span className="w-28 shrink-0 rounded-md bg-[var(--crm-surface-muted)] px-2.5 py-1 text-center text-[12px] font-semibold text-[var(--crm-text)]">
                                            {formatDate(project.due_date)}
                                        </span>
                                        <div>
                                            <div className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                                {project.name}
                                            </div>
                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                {project.company?.name ?? 'Internal'} · {project.owner?.name ?? 'Unassigned'}
                                            </div>
                                        </div>
                                    </div>
                                    <ProjectStatusBadge status={project.status} />
                                </Link>
                            ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {filteredProjects.map((project) => {
                            const totalTasks = Number(project.tasks_count ?? 0);
                            const completedTasks = Number(project.completed_tasks_count ?? 0);
                            const taskPct =
                                totalTasks > 0
                                    ? Math.round((completedTasks / totalTasks) * 100)
                                    : 0;
                            const loggedHours = Number(project.logged_hours_sum ?? 0);
                            const budget = Number(project.budget ?? 0);
                            const overdue = isOverdue(project.due_date, project.status);
                            const health = computeProjectHealth(project);

                            return (
                                <div
                                    key={project.id}
                                    className="polaris-card flex flex-col justify-between p-3.5 transition hover:border-[var(--crm-border-strong)]"
                                >
                                    <div>
                                        {/* Top Row: Status + Priority + Actions Menu */}
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <ProjectStatusBadge status={project.status} />
                                                <PriorityBadge priority={project.priority} />
                                            </div>
                                            {renderActionsMenu(project)}
                                        </div>

                                        {/* Project Name */}
                                        {project.number && (
                                            <div className="mt-2 font-mono text-[11px] font-semibold text-[var(--crm-accent)]">
                                                {project.number}
                                            </div>
                                        )}
                                        <Link
                                            href={`/projects/${project.id}`}
                                            className={`${project.number ? 'mt-0.5' : 'mt-2'} block line-clamp-1 text-[15px] font-semibold text-[var(--crm-text)] transition hover:text-[var(--crm-accent)]`}
                                            title={project.name}
                                        >
                                            {project.name}
                                        </Link>

                                        {/* Visual Progress Bar */}
                                        <div
                                            className="mt-2.5 flex items-center gap-2"
                                            title={`${completedTasks} of ${totalTasks} tasks completed`}
                                        >
                                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                <div
                                                    className="h-full rounded-full bg-[#102D84] transition-all dark:bg-blue-400"
                                                    style={{ width: `${taskPct}%` }}
                                                />
                                            </div>
                                            <span className="text-[12px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                {taskPct}%
                                            </span>
                                        </div>
                                    </div>

                                    {/* Compact Metadata */}
                                    <div className="mt-3 space-y-1.5 border-t border-[var(--crm-border)] pt-2.5 text-[12px]">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="flex min-w-0 items-center gap-1.5 text-[var(--crm-text)]">
                                                <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                                <span className="truncate font-medium">
                                                    {project.company?.name ?? 'Internal'}
                                                </span>
                                            </span>
                                            <span className="shrink-0 font-semibold tabular-nums text-[var(--crm-text)]">
                                                {formatCurrency(budget)}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex min-w-0 items-center gap-1.5">
                                                {project.owner ? (
                                                    <>
                                                        <span
                                                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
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
                                                className={`inline-flex shrink-0 items-center gap-1 tabular-nums ${
                                                    overdue
                                                        ? 'font-semibold text-[#8E1F0B] dark:text-rose-400'
                                                        : 'text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                <Calendar className="h-3 w-3" />
                                                {formatDate(project.due_date)}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between pt-1">
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                    Health:
                                                </span>
                                                <ProjectHealthBadge health={health} />
                                            </div>
                                            <span className="text-[11px] tabular-nums text-[var(--crm-text-muted)]">
                                                {loggedHours.toFixed(1)}h logged
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
                </div>

                {drawerProject && (
                    <EnterpriseProjectPanel
                        project={drawerProject}
                        onClose={() => setDrawerProject(null)}
                    />
                )}
            </div>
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
                    {!editingProject && (
                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3">
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                    <Layers className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    <span className="text-[12px] font-semibold text-[var(--crm-text)]">
                                        Quick Start from Project Template
                                    </span>
                                    <span className="rounded-full bg-[var(--crm-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--crm-text-muted)] border border-[var(--crm-border)]">
                                        {PROJECT_TEMPLATES.length} templates
                                    </span>
                                </div>
                                {selectedTemplateId && (
                                    <button
                                        type="button"
                                        onClick={clearTemplate}
                                        className="text-[11px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                    >
                                        Clear template
                                    </button>
                                )}
                            </div>
                            <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                                {PROJECT_TEMPLATES.map((tpl) => {
                                    const isSelected = selectedTemplateId === tpl.id;
                                    return (
                                        <button
                                            key={tpl.id}
                                            type="button"
                                            onClick={() => applyTemplate(tpl)}
                                            className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition ${
                                                isSelected
                                                    ? 'border-[var(--crm-accent)] bg-[var(--crm-surface)] ring-1 ring-[var(--crm-accent)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                            }`}
                                        >
                                            <div className="flex w-full items-center justify-between gap-1.5">
                                                <span className="truncate text-[12px] font-semibold text-[var(--crm-text)]">
                                                    {tpl.name}
                                                </span>
                                                {isSelected ? (
                                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--crm-accent)]" />
                                                ) : (
                                                    <span className="shrink-0 rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--crm-text-muted)]">
                                                        {tpl.category}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="mt-1 flex w-full items-center justify-between text-[11px] tabular-nums text-[var(--crm-text-muted)]">
                                                <span>{formatCurrency(tpl.suggestedBudget)}</span>
                                                <span>{tpl.durationDays}d timeline</span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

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
