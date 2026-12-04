import React from 'react';
import type {
    DealStage,
    LeadStatus,
    OrgRole,
    OrganizationPlan,
    PriorityLevel,
    ProjectStatus,
    TaskStatus,
} from '@/types';

export type BadgeVariant =
    | 'neutral'
    | 'indigo'
    | 'emerald'
    | 'amber'
    | 'rose'
    | 'sky'
    | 'violet';

export interface BadgeProps {
    children: React.ReactNode;
    variant?: BadgeVariant;
    size?: 'sm' | 'md';
    dot?: boolean;
    className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
    neutral:
        'bg-[#EBEBEB] text-[#4A4A4A] border-[#DCDCDC] dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700/80',
    indigo:
        'bg-[#E8F0FE] text-[#1E40AF] border-[#C7DAFC] dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    emerald:
        'bg-[#CDFEE1] text-[#0C5132] border-[#A7F3C9] dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    amber:
        'bg-[#FFF1D0] text-[#66460D] border-[#FDE2A1] dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    rose:
        'bg-[#FEE8EB] text-[#8E1F0B] border-[#FBC7CE] dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    sky:
        'bg-[#E8F0FE] text-[#1E40AF] border-[#C7DAFC] dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    violet:
        'bg-[#F3E8FF] text-[#6B21A8] border-[#E2C7FE] dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
};

const dotClasses: Record<BadgeVariant, string> = {
    neutral: 'bg-[#616161] dark:bg-slate-400',
    indigo: 'bg-[#1E40AF] dark:bg-indigo-400',
    emerald: 'bg-[#0C5132] dark:bg-emerald-400',
    amber: 'bg-[#8A5A00] dark:bg-amber-400',
    rose: 'bg-[#8E1F0B] dark:bg-rose-400',
    sky: 'bg-[#1E40AF] dark:bg-sky-400',
    violet: 'bg-[#6B21A8] dark:bg-violet-400',
};

const sizeClasses: Record<NonNullable<BadgeProps['size']>, string> = {
    sm: 'px-2 py-0.5 text-[11px]',
    md: 'px-2.5 py-1 text-xs',
};

export function Badge({
    children,
    variant = 'neutral',
    size = 'sm',
    dot = false,
    className = '',
}: BadgeProps) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border font-medium leading-none tracking-tight ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        >
            {dot && (
                <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClasses[variant]}`}
                />
            )}
            {children}
        </span>
    );
}

const roleVariants: Record<OrgRole, BadgeVariant> = {
    owner: 'amber',
    admin: 'indigo',
    member: 'sky',
    viewer: 'neutral',
};

export function RoleBadge({
    role,
    size = 'sm',
}: {
    role: OrgRole | null | undefined;
    size?: 'sm' | 'md';
}) {
    if (!role) return null;
    return (
        <Badge variant={roleVariants[role] ?? 'neutral'} size={size}>
            <span className="capitalize">{role}</span>
        </Badge>
    );
}

const stageConfig: Record<DealStage, { label: string; variant: BadgeVariant }> = {
    lead: { label: 'Lead', variant: 'neutral' },
    qualified: { label: 'Qualified', variant: 'sky' },
    proposal: { label: 'Proposal', variant: 'indigo' },
    negotiation: { label: 'Negotiation', variant: 'amber' },
    won: { label: 'Won', variant: 'emerald' },
    lost: { label: 'Lost', variant: 'rose' },
};

export function StageBadge({
    stage,
    size = 'sm',
}: {
    stage: DealStage;
    size?: 'sm' | 'md';
}) {
    const cfg = stageConfig[stage] ?? { label: stage, variant: 'neutral' as BadgeVariant };
    return (
        <Badge variant={cfg.variant} size={size} dot>
            {cfg.label}
        </Badge>
    );
}

const leadStatusConfig: Record<LeadStatus, { label: string; variant: BadgeVariant }> = {
    new: { label: 'New', variant: 'sky' },
    contacted: { label: 'Contacted', variant: 'indigo' },
    qualified: { label: 'Qualified', variant: 'violet' },
    customer: { label: 'Customer', variant: 'emerald' },
    churned: { label: 'Churned', variant: 'rose' },
};

export function LeadStatusBadge({
    status,
    size = 'sm',
}: {
    status: LeadStatus;
    size?: 'sm' | 'md';
}) {
    const cfg = leadStatusConfig[status] ?? {
        label: status,
        variant: 'neutral' as BadgeVariant,
    };
    return (
        <Badge variant={cfg.variant} size={size} dot>
            {cfg.label}
        </Badge>
    );
}

const priorityConfig: Record<PriorityLevel, { label: string; variant: BadgeVariant }> = {
    low: { label: 'Low', variant: 'neutral' },
    medium: { label: 'Medium', variant: 'sky' },
    high: { label: 'High', variant: 'amber' },
    urgent: { label: 'Urgent', variant: 'rose' },
};

export function PriorityBadge({
    priority,
    size = 'sm',
}: {
    priority: PriorityLevel;
    size?: 'sm' | 'md';
}) {
    const cfg = priorityConfig[priority] ?? {
        label: priority,
        variant: 'neutral' as BadgeVariant,
    };
    return (
        <Badge variant={cfg.variant} size={size}>
            {cfg.label}
        </Badge>
    );
}

const projectStatusConfig: Record<ProjectStatus, { label: string; variant: BadgeVariant }> = {
    planning: { label: 'Planning', variant: 'neutral' },
    active: { label: 'Active', variant: 'emerald' },
    on_hold: { label: 'On Hold', variant: 'amber' },
    completed: { label: 'Completed', variant: 'indigo' },
};

export function ProjectStatusBadge({
    status,
    size = 'sm',
}: {
    status: ProjectStatus;
    size?: 'sm' | 'md';
}) {
    const cfg = projectStatusConfig[status] ?? {
        label: status,
        variant: 'neutral' as BadgeVariant,
    };
    return (
        <Badge variant={cfg.variant} size={size} dot>
            {cfg.label}
        </Badge>
    );
}

const taskStatusConfig: Record<TaskStatus, { label: string; variant: BadgeVariant }> = {
    backlog: { label: 'Backlog', variant: 'neutral' },
    todo: { label: 'To Do', variant: 'sky' },
    in_progress: { label: 'In Progress', variant: 'violet' },
    review: { label: 'Review', variant: 'amber' },
    done: { label: 'Done', variant: 'emerald' },
};

export function TaskStatusBadge({
    status,
    size = 'sm',
}: {
    status: TaskStatus;
    size?: 'sm' | 'md';
}) {
    const cfg = taskStatusConfig[status] ?? {
        label: status,
        variant: 'neutral' as BadgeVariant,
    };
    return (
        <Badge variant={cfg.variant} size={size} dot>
            {cfg.label}
        </Badge>
    );
}

const planConfig: Record<OrganizationPlan, { label: string; variant: BadgeVariant }> = {
    free: { label: 'Free', variant: 'neutral' },
    pro: { label: 'Pro', variant: 'indigo' },
    enterprise: { label: 'Enterprise', variant: 'violet' },
};

export function PlanBadge({
    plan,
    size = 'sm',
}: {
    plan: OrganizationPlan;
    size?: 'sm' | 'md';
}) {
    const cfg = planConfig[plan] ?? {
        label: plan,
        variant: 'neutral' as BadgeVariant,
    };
    return (
        <Badge variant={cfg.variant} size={size}>
            {cfg.label}
        </Badge>
    );
}

export function ScoreBadge({
    score,
    prefix = '',
    suffix = '',
    size = 'sm',
}: {
    score: number | null | undefined;
    prefix?: string;
    suffix?: string;
    size?: 'sm' | 'md';
}) {
    if (score === null || score === undefined) {
        return (
            <Badge variant="neutral" size={size}>
                —
            </Badge>
        );
    }

    const variant: BadgeVariant =
        score >= 75 ? 'emerald' : score >= 45 ? 'amber' : 'rose';

    return (
        <Badge variant={variant} size={size}>
            {prefix}
            {score}
            {suffix}
        </Badge>
    );
}

export default Badge;
