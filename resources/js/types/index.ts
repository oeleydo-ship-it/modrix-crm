import type { PlatformBranding } from './superadmin';
import type { ModuleSetupConfig } from './setup';
import type { FileAttachmentRecord } from './records';
import type {
    PropertyAgreement,
    PropertyDocumentRecord,
    PropertyMaintenanceRecord,
    PropertyOfferRecord,
    PropertyOwnerRecord,
    PropertyPaymentRecord,
    RentalFrequency,
} from './properties';

export type {
    FurnishedStatus,
    PropertyAgreement,
    PropertyAgreementStatus,
    PropertyCondition,
    PropertyDocumentCategory,
    PropertyDocumentRecord,
    PropertyListingType,
    PropertyMaintenancePriority,
    PropertyMaintenanceRecord,
    PropertyMaintenanceStatus,
    PropertyOfferRecord,
    PropertyOfferStatus,
    PropertyOwnerRecord,
    PropertyPaymentRecord,
    PropertyPaymentStatus,
    PropertySaleStatus,
    PropertySetupConfig,
    PropertyStatus,
    PropertyType,
    RentalFrequency,
} from './properties';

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

export type AdminThemeRadius = '6' | '8' | '10' | '12' | '14';

export type AdminThemeDensity = 'compact' | 'comfortable';

export type AdminThemeFontFamily =
    | 'inter'
    | 'plus_jakarta'
    | 'dm_sans'
    | 'system'
    | 'ibm_plex'
    | 'jetbrains_mono';

export type AdminThemeFontSize = '13' | '14' | '15' | '16';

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
    fontFamily?: AdminThemeFontFamily;
    fontSize?: AdminThemeFontSize;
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
    legal_name?: string;
    tagline?: string;
    industry?: string;
    business_type?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
    business_email?: string;
    support_email?: string;
    phone?: string;
    mobile?: string;
    website?: string;
    tax_id?: string;
    cr_number?: string;
    license_number?: string;
    bank_name?: string;
    iban?: string;
    swift_code?: string;
    ai_auto_score_deals: boolean;
    ai_weekly_digest: boolean;
    onboarding_completed?: boolean;
    onboarding_completed_at?: string;
    onboarding_focus_areas?: string[];
    onboarding_display_mode?: 'tailored' | 'all';
    onboarding_guide_dismissed?: boolean;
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
    avatar_url?: string | null;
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
    company_type?: string | null;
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
    properties?: Property[];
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
    salutation?: string | null;
    website?: string | null;
    property_role?: string | null;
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
    owned_properties?: Property[];
    rented_properties?: Property[];
}

export interface PropertyActivity {
    id: number;
    org_id: number;
    property_id: number;
    user_id: number | null;
    contact_id: number | null;
    activity_type: 'viewing' | 'inspection' | 'maintenance' | 'valuation' | 'handover';
    status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
    title: string;
    scheduled_at: string | null;
    cost: number | string | null;
    notes: string | null;
    created_at?: string;
    user?: Pick<User, 'id' | 'name' | 'avatar_color'> | null;
    contact?: Pick<Contact, 'id' | 'name' | 'email'> | null;
}

export interface Property {
    id: number;
    org_id: number;
    code: string;
    name: string;
    photo_path?: string | null;
    photos?: string[] | null;
    photo_url?: string | null;
    photo_urls?: Array<{ path: string; url: string }>;
    floor_plan_path?: string | null;
    floor_plan_url?: string | null;
    property_type: 'residential' | 'commercial' | 'industrial' | 'retail' | 'mixed_use' | 'land';
    listing_type: 'lease' | 'sale' | 'both' | 'managed';
    is_for_sale?: boolean;
    is_for_rent?: boolean;
    is_for_lease?: boolean;
    status: 'available' | 'leased' | 'under_offer' | 'sold' | 'maintenance';
    sale_status?: 'not_listed' | 'active' | 'under_offer' | 'under_contract' | 'sold' | 'off_market' | null;
    property_condition?: 'new' | 'excellent' | 'good' | 'fair' | 'needs_renovation' | string | null;
    building_name?: string | null;
    floor_number?: string | number | null;
    unit_number: string | null;
    street?: string | null;
    area_community?: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postal_code: string | null;
    google_maps_url?: string | null;
    bedrooms: number | null;
    bathrooms: number | string | null;
    area_sqft: number | null;
    year_built?: number | null;
    parking_spaces?: number | null;
    furnished_status?: 'unfurnished' | 'semi_furnished' | 'furnished' | null;
    permit_number?: string | null;
    amenities?: string[] | null;
    asking_price: number | string | null;
    commission_rate?: number | string | null;
    sold_price?: number | string | null;
    listed_at?: string | null;
    listing_expiry_date?: string | null;
    sold_at?: string | null;
    monthly_rent: number | string | null;
    rental_frequency?: RentalFrequency | null;
    minimum_rental_period?: string | number | null;
    available_from?: string | null;
    lease_amount?: number | string | null;
    lease_frequency?: RentalFrequency | null;
    lease_duration_months?: number | null;
    renewal_options?: string | null;
    security_deposit?: number | string | null;
    service_charge_annual?: number | string | null;
    currency: string;
    owner_company_id: number | null;
    owner_contact_id: number | null;
    tenant_contact_id: number | null;
    buyer_contact_id?: number | null;
    agent_user_id?: number | null;
    current_agreement_id?: number | null;
    rented_at?: string | null;
    lease_start_date: string | null;
    lease_end_date: string | null;
    next_renewal_date?: string | null;
    archived_at?: string | null;
    notes: string | null;
    deals_count?: number;
    activities_count?: number;
    agreements_count?: number;
    payments_count?: number;
    maintenances_count?: number;
    offers_count?: number;
    documents_count?: number;
    days_until_expiry?: number | null;
    created_at?: string;
    updated_at?: string;
    owner_company?: Pick<Company, 'id' | 'name' | 'company_type' | 'phone' | 'email'> | null;
    owner_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
    tenant_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
    buyer_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
    agent?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color'> | null;
    current_agreement?: PropertyAgreement | null;
    owners?: PropertyOwnerRecord[];
    agreements?: PropertyAgreement[];
    payments?: PropertyPaymentRecord[];
    maintenances?: PropertyMaintenanceRecord[];
    offers?: PropertyOfferRecord[];
    documents?: PropertyDocumentRecord[];
    deals?: Deal[];
    activities?: PropertyActivity[];
}

export interface Deal {
    id: number;
    org_id: number;
    company_id: number | null;
    contact_id: number | null;
    property_id?: number | null;
    owner_id: number | null;
    title: string;
    deal_type?: string | null;
    value: number | string;
    stage: DealStage;
    probability: number;
    position: number;
    ai_win_score: number | null;
    expected_close_date: string | null;
    notes: string | null;
    activities_count?: number;
    created_at?: string;
    updated_at?: string;
    company?: Company | null;
    contact?: Contact | null;
    property?: Pick<Property, 'id' | 'code' | 'name' | 'status' | 'property_type' | 'city' | 'monthly_rent' | 'asking_price'> | null;
    owner?: User | null;
    projects?: Project[];
    activities?: Activity[];
}

export interface Project {
    id: number;
    org_id: number;
    number?: string | null;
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
    amount?: number | string | null;
    invoice_id?: number | null;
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
    is_billable?: boolean;
    hourly_rate?: number | string | null;
    fixed_amount?: number | string | null;
    invoice_id?: number | null;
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
    files?: FileAttachmentRecord[];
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
    invoice_id?: number | null;
    hours: number | string;
    is_billable?: boolean;
    hourly_rate?: number | string | null;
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
    createdCompanyId?: number | null;
}

export type PageProps<
    T extends Record<string, unknown> = Record<string, unknown>,
> = T & {
    auth: {
        user: User | null;
        impersonating?: boolean;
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
    appVersion?: { version: string; update_pending: boolean };
    flash: FlashMessages;
    errors?: Record<string, string>;
};
