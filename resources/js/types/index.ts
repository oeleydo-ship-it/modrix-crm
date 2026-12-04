import type { PlatformBranding } from './superadmin';
import type { ModuleSetupConfig } from './setup';

export type OrgRole = 'owner' | 'admin' | 'member' | 'viewer';

export type OrganizationPlan = 'free' | 'pro' | 'enterprise';

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'customer' | 'churned';

export type DealStage = 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';

export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'review' | 'done';

export type ActivityType = 'call' | 'email' | 'meeting' | 'note';

export type AiMessageRole = 'user' | 'assistant' | 'system';

export type AdminThemeMode = 'light' | 'dark';

export type AdminThemeRadius = '6' | '10' | '12' | '14';

export type AdminThemeDensity = 'compact' | 'comfortable';

export interface AdminTheme {
    preset: string;
    mode: AdminThemeMode;
    sidebarBg: string;
    sidebarText: string;
    canvasBg: string;
    cardBg: string;
    primaryColor: string;
    accentColor: string;
    radius: AdminThemeRadius;
    density: AdminThemeDensity;
}

export interface OrgSettings {
    default_currency: string;
    timezone: string;
    date_format: string;
    fiscal_year_start: number;
    default_tax_rate: number;
    quote_prefix: string;
    invoice_prefix: string;
    invoice_payment_terms: number;
    company_address: string;
    billing_email: string;
    ai_auto_score_deals: boolean;
    ai_weekly_digest: boolean;
}

export interface NotificationPrefs {
    task_assigned: boolean;
    task_mentioned: boolean;
    deal_won: boolean;
    ticket_assigned: boolean;
    event_reminder: boolean;
    weekly_summary: boolean;
}

export interface User {
    id: number;
    name: string;
    email: string;
    avatar_color: string;
    title: string | null;
    is_superadmin?: boolean;
    status?: string;
    timezone?: string | null;
    notification_prefs?: NotificationPrefs | null;
    created_at?: string;
    updated_at?: string;
    pivot?: {
        org_id: number;
        user_id: number;
        role: OrgRole;
    };
}

export interface Organization {
    id: number;
    name: string;
    slug: string;
    plan: OrganizationPlan;
    seats_limit: number;
    ai_credits_used: number;
    ai_credits_limit: number;
    subdomain?: string | null;
    custom_domain?: string | null;
    status?: string;
    logo_url?: string | null;
    theme?: AdminTheme | null;
    settings?: OrgSettings | null;
    created_at?: string;
    updated_at?: string;
    pivot?: {
        org_id: number;
        user_id: number;
        role: OrgRole;
    };
}

export interface Company {
    id: number;
    org_id: number;
    name: string;
    domain: string | null;
    website?: string | null;
    phone?: string | null;
    email?: string | null;
    industry: string | null;
    size: string | null;
    arr: number | string;
    location: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
    tax_id?: string | null;
    linkedin_url?: string | null;
    founded_year?: number | null;
    description?: string | null;
    created_at?: string;
    updated_at?: string;
    contacts_count?: number;
    deals_count?: number;
    projects_count?: number;
    contacts?: Contact[];
    deals?: Deal[];
    projects?: Project[];
}

export interface Contact {
    id: number;
    org_id: number;
    is_lead?: boolean;
    company_id: number | null;
    company_name?: string | null;
    owner_id: number | null;
    name: string;
    email: string | null;
    phone: string | null;
    role_title: string | null;
    lead_score: number;
    lead_status: LeadStatus;
    source?: string | null;
    estimated_value?: number | string | null;
    tags: string[] | null;
    notes: string | null;
    last_contacted_at: string | null;
    converted_at?: string | null;
    portal_enabled?: boolean;
    has_portal_password?: boolean;
    portal_last_login_at?: string | null;
    email_unsubscribed?: boolean;
    email_unsubscribed_at?: string | null;
    deals_count?: number;
    created_at?: string;
    updated_at?: string;
    company?: Company | null;
    owner?: User | null;
    contact_lists?: Array<{
        id: number;
        name: string;
        color: string;
        audience_type?: 'all' | 'contacts' | 'leads';
    }>;
    deals?: Deal[];
    activities?: Activity[];
}

export interface Deal {
    id: number;
    org_id: number;
    company_id: number | null;
    contact_id: number | null;
    owner_id: number | null;
    title: string;
    value: number | string;
    stage: DealStage;
    probability: number;
    position: number;
    ai_win_score: number | null;
    expected_close_date: string | null;
    notes: string | null;
    created_at?: string;
    updated_at?: string;
    company?: Company | null;
    contact?: Contact | null;
    owner?: User | null;
    projects?: Project[];
    activities?: Activity[];
}

export interface Project {
    id: number;
    org_id: number;
    company_id: number | null;
    deal_id: number | null;
    owner_id: number | null;
    name: string;
    description: string | null;
    status: ProjectStatus;
    priority: PriorityLevel;
    budget: number | string;
    start_date: string | null;
    due_date: string | null;
    created_at?: string;
    updated_at?: string;
    company?: Company | null;
    deal?: Deal | null;
    owner?: User | null;
    milestones?: Milestone[];
    tasks?: Task[];
    time_entries?: TimeEntry[];
    activities?: Activity[];
    tasks_count?: number;
    completed_tasks_count?: number;
}

export interface Milestone {
    id: number;
    org_id: number;
    project_id: number;
    title: string;
    due_date: string | null;
    completed: boolean;
    created_at?: string;
    updated_at?: string;
    project?: Project;
    tasks?: Task[];
}

export interface Task {
    id: number;
    org_id: number;
    project_id: number;
    milestone_id: number | null;
    parent_task_id: number | null;
    assignee_id: number | null;
    title: string;
    description: string | null;
    status: TaskStatus;
    priority: PriorityLevel;
    due_date: string | null;
    estimated_hours: number | string;
    logged_hours: number | string;
    tags: string[] | null;
    position: number;
    created_at?: string;
    updated_at?: string;
    project?: Project;
    milestone?: Milestone | null;
    parent_task?: Task | null;
    subtasks?: Task[];
    assignee?: User | null;
    comments?: TaskComment[];
    time_entries?: TimeEntry[];
}

export interface TaskComment {
    id: number;
    org_id: number;
    task_id: number;
    author_id: number | null;
    body: string;
    created_at?: string;
    updated_at?: string;
    task?: Task;
    author?: User | null;
}

export interface TimeEntry {
    id: number;
    org_id: number;
    task_id: number | null;
    project_id: number;
    user_id: number | null;
    hours: number | string;
    note: string | null;
    logged_at: string;
    created_at?: string;
    updated_at?: string;
    task?: Task | null;
    project?: Project;
    user?: User | null;
}

export interface Activity {
    id: number;
    org_id: number;
    actor_id: number | null;
    contact_id: number | null;
    deal_id: number | null;
    project_id: number | null;
    type: ActivityType;
    subject: string;
    body: string | null;
    created_at?: string;
    updated_at?: string;
    actor?: User | null;
    contact?: Contact | null;
    deal?: Deal | null;
    project?: Project | null;
}

export interface AiConversation {
    id: number;
    org_id: number;
    user_id: number;
    title: string | null;
    context_type: string | null;
    context_id: number | null;
    created_at?: string;
    updated_at?: string;
    user?: User;
    messages?: AiMessage[];
}

export interface AiMessage {
    id: number;
    org_id: number;
    conversation_id: number;
    user_id: number | null;
    context_type: string | null;
    context_id: number | null;
    role: AiMessageRole;
    content: string;
    metadata: Record<string, unknown> | null;
    created_at?: string;
    updated_at?: string;
    conversation?: AiConversation;
    user?: User | null;
}

export interface AiInsight {
    id: number;
    org_id: number;
    entity_type: string;
    entity_id: number | null;
    category: string;
    title: string;
    summary: string;
    confidence: number;
    dismissed: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface ApiKey {
    id: number;
    org_id: number;
    name: string;
    key_prefix: string;
    scopes: string[];
    last_used_at: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface Webhook {
    id: number;
    org_id: number;
    url: string;
    events: string[];
    active: boolean;
    secret_prefix: string;
    created_at?: string;
    updated_at?: string;
}

export interface AuditLog {
    id: number;
    org_id: number;
    actor_id: number | null;
    action: string;
    resource_type: string;
    resource_id: number | null;
    metadata: Record<string, unknown> | null;
    created_at?: string;
    updated_at?: string;
    actor?: User | null;
}

export interface AiQuota {
    used: number;
    limit: number;
    remaining: number;
}

export interface FlashMessages {
    success?: string | null;
    error?: string | null;
}

export type PageProps<
    T extends Record<string, unknown> = Record<string, unknown>,
> = T & {
    auth: {
        user: User | null;
    };
    currentOrg: Organization | null;
    organizations: Organization[];
    currentRole: OrgRole | null;
    currentPermissions?: string[];
    currentCustomRole?: {
        id: number;
        name: string;
        slug: string;
        color: string;
        base_role: OrgRole;
    } | null;
    adminTheme?: AdminTheme;
    orgSettings?: OrgSettings;
    moduleSetup?: ModuleSetupConfig;
    aiQuota: AiQuota;
    platformBranding?: PlatformBranding;
    flash: FlashMessages;
    errors?: Record<string, string>;
};
