import type { User } from '@/types';

export type GoalMetric =
    | 'revenue_won'
    | 'deals_won'
    | 'contacts_created'
    | 'tasks_completed'
    | 'invoices_paid';

export type GoalStatus = 'active' | 'completed' | 'missed';

export type GoalPaceStatus = 'on_track' | 'at_risk' | 'achieved';

export interface GoalProgress {
    current: number;
    target: number;
    percentage: number;
    paceStatus: GoalPaceStatus;
}

export interface Goal {
    id: number;
    org_id: number;
    owner_id: number | null;
    title: string;
    metric: GoalMetric;
    target_value: number | string;
    period_start: string;
    period_end: string;
    status: GoalStatus;
    created_at?: string;
    updated_at?: string;
    owner?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color' | 'title'> | null;
    progress: GoalProgress;
}

export interface GoalKpis {
    activeGoals: number;
    achievedGoals: number;
    avgCompletion: number;
    teamRevenueTarget: number;
}

export interface GoalFilters {
    search?: string;
    scope?: string;
    owner_id?: string;
    metric?: string;
    status?: string;
}

export interface GoalAiCoachResponse {
    advice: string;
    aiQuota: {
        used: number;
        limit: number;
        remaining: number;
    };
    progress?: GoalProgress;
}
