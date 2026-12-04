import type { Company, Contact, PriorityLevel, Project, User } from './index';

export type TicketStatus =
    | 'open'
    | 'in_progress'
    | 'waiting_customer'
    | 'resolved'
    | 'closed';

export type TicketCategory =
    | 'support'
    | 'bug'
    | 'billing'
    | 'onboarding'
    | 'feature';

export interface TicketReply {
    id: number;
    org_id: number;
    ticket_id: number;
    author_id: number | null;
    contact_id: number | null;
    body: string;
    is_internal: boolean;
    created_at: string;
    updated_at: string;
    author?: User | null;
    contact?: Pick<Contact, 'id' | 'name' | 'email'> | null;
}

export interface TicketTimeEntry {
    id: number;
    org_id: number;
    ticket_id: number;
    user_id: number | null;
    seconds: number;
    is_billable: boolean;
    note: string | null;
    logged_at: string;
    user?: Pick<User, 'id' | 'name' | 'avatar_color'> | null;
}

export interface TicketWatcher {
    id: number;
    org_id: number;
    ticket_id: number;
    user_id: number;
    user?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color'> | null;
}

export interface Ticket {
    id: number;
    org_id: number;
    number: string;
    company_id: number | null;
    contact_id: number | null;
    project_id: number | null;
    assignee_id: number | null;
    subject: string;
    description: string | null;
    resolution?: string | null;
    status: TicketStatus;
    priority: PriorityLevel;
    category: TicketCategory;
    channel?: string;
    sla_due_at: string | null;
    escalation_level?: number;
    escalated_at?: string | null;
    sla_paused_at?: string | null;
    sla_paused_seconds?: number;
    resolved_at: string | null;
    resolved_by?: number | null;
    csat_score?: number | null;
    csat_comment?: string | null;
    sla_at_risk?: boolean;
    replies_count?: number;
    created_at: string;
    updated_at: string;
    company?: Pick<Company, 'id' | 'name'> | null;
    contact?: Pick<Contact, 'id' | 'name' | 'email'> | null;
    project?: Pick<Project, 'id' | 'name' | 'status'> | null;
    assignee?: User | null;
    resolved_by_user?: Pick<User, 'id' | 'name' | 'avatar_color'> | null;
    resolvedBy?: Pick<User, 'id' | 'name' | 'avatar_color'> | null;
    replies?: TicketReply[];
    time_entries?: TicketTimeEntry[];
    watchers?: TicketWatcher[];
}

export interface TicketKpis {
    open: number;
    urgent: number;
    slaAtRisk: number;
    resolvedThisWeek: number;
}
