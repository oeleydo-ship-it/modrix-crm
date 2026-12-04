import type { Project, User } from '@/types';

export type AutomationTriggerEvent =
    | 'deal.won'
    | 'deal.stage_changed'
    | 'deal.created'
    | 'contact.created'
    | 'lead_form.submitted'
    | 'task.completed'
    | 'invoice.paid'
    | 'ticket.created';

export type AutomationActionType =
    | 'create_task'
    | 'send_notification'
    | 'send_email'
    | 'update_lead_score'
    | 'create_activity';

export type AutomationRunStatus = 'success' | 'skipped' | 'failed';

export interface AutomationConditions {
    min_value?: number | string | null;
    max_value?: number | string | null;
    stage?: string | null;
    lead_status?: string | null;
    priority?: string | null;
    min_lead_score?: number | string | null;
    form_id?: number | string | null;
}

export interface AutomationAction {
    type: AutomationActionType;
    title?: string;
    description?: string;
    body?: string;
    subject?: string;
    to?: string;
    demo_url?: string;
    activity_type?: 'call' | 'email' | 'meeting' | 'note';
    project_id?: number | string | null;
    assignee_id?: number | string | null;
    user_id?: number | string | null;
    target?: 'owner' | 'admins';
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    due_days?: number | string | null;
    score_delta?: number | string | null;
    lead_status?: 'new' | 'contacted' | 'qualified' | 'customer' | 'churned' | '';
    url?: string;
}

export interface AutomationRun {
    id: number;
    org_id: number;
    automation_id: number;
    trigger_event: AutomationTriggerEvent;
    entity_type: string | null;
    entity_id: number | null;
    status: AutomationRunStatus;
    summary: string | null;
    executed_at: string;
    created_at?: string;
    automation?: {
        id: number;
        name: string;
        trigger_event: AutomationTriggerEvent;
    } | null;
}

export interface Automation {
    id: number;
    org_id: number;
    name: string;
    description: string | null;
    trigger_event: AutomationTriggerEvent;
    conditions: AutomationConditions | null;
    actions: AutomationAction[];
    active: boolean;
    runs_count: number;
    last_run_at: string | null;
    created_at?: string;
    updated_at?: string;
    runs?: AutomationRun[];
}

export interface AutomationRecipe {
    id: string;
    name: string;
    description: string;
    category: string;
    trigger_event: AutomationTriggerEvent;
    conditions: AutomationConditions | null;
    actions: AutomationAction[];
}

export interface AutomationsPageProps {
    automations: Automation[];
    runs: AutomationRun[];
    projects: Pick<Project, 'id' | 'name' | 'status'>[];
    members: User[];
    leadForms?: Array<{ id: number; name: string; slug: string }>;
    recipes: AutomationRecipe[];
}
