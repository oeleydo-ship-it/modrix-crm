import type { LeadStatus, ProjectStatus, User } from '@/types';

export interface ReportsFilters {
    from: string;
    to: string;
    preset: string;
}

export interface ReportsSummary {
    wonRevenue: number;
    weightedForecast: number;
    winRate: number;
    avgCycleDays: number;
    totalContacts: number;
    taskCompletionRate: number;
    totalHoursLogged: number;
    totalHoursEstimated: number;
}

export interface RevenueMonthRow {
    month: string;
    label: string;
    revenue: number;
    deals_count: number;
}

export interface PipelineForecastRow {
    month: string;
    label: string;
    weighted: number;
    unweighted: number;
    deals_count: number;
}

export interface OwnerLeaderboardRow {
    owner_id: number;
    owner_name: string;
    avatar_color: string;
    title: string | null;
    total_deals: number;
    open_deals: number;
    won_deals: number;
    lost_deals: number;
    won_value: number;
    pipeline_value: number;
    weighted_value: number;
    win_rate: number;
}

export interface DealVelocityRow {
    stage: string;
    label: string;
    count: number;
    total_value: number;
    avg_value: number;
    avg_days: number;
}

export interface LeadFunnelRow {
    status: LeadStatus;
    label: string;
    count: number;
    percentage: number;
    avg_score: number;
}

export interface LeadSourceRow {
    source: string;
    count: number;
    percentage: number;
}

export interface ProjectHoursRow {
    project_id: number;
    project_name: string;
    company_name: string | null;
    status: ProjectStatus;
    estimated_hours: number;
    logged_hours: number;
    utilization: number;
}

export interface TaskTrendRow {
    period: string;
    label: string;
    completed: number;
    created: number;
}

export interface ReportsPageProps {
    filters: ReportsFilters;
    summary: ReportsSummary;
    revenueByMonth: RevenueMonthRow[];
    pipelineForecast: PipelineForecastRow[];
    winLossByOwner: OwnerLeaderboardRow[];
    dealVelocity: DealVelocityRow[];
    leadFunnel: LeadFunnelRow[];
    leadSources: LeadSourceRow[];
    projectHours: ProjectHoursRow[];
    taskCompletionTrend: TaskTrendRow[];
}

export type EmailTemplateCategory =
    | 'general'
    | 'outreach'
    | 'follow_up'
    | 'proposal'
    | 'onboarding'
    | 'renewal';

export interface EmailTemplate {
    id: number;
    org_id: number;
    name: string;
    subject: string;
    body: string;
    category: EmailTemplateCategory | string;
    created_by: number | null;
    created_at?: string;
    updated_at?: string;
    creator?: Pick<User, 'id' | 'name' | 'avatar_color'> | null;
}

export interface ImportRowError {
    row: number;
    message: string;
    values?: Record<string, string>;
}

export interface ImportReport {
    entity: 'contacts' | 'companies';
    total_rows: number;
    imported: number;
    updated: number;
    skipped: number;
    errors: ImportRowError[];
    message: string;
}
