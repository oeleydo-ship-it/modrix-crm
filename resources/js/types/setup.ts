import type { DealStage, LeadStatus, PriorityLevel, ProjectStatus, TaskStatus } from './index';
import type { TicketCategory } from './tickets';

export type SetupSectionKey =
    | 'modules'
    | 'companies'
    | 'contacts'
    | 'deals'
    | 'sales'
    | 'projects'
    | 'tasks'
    | 'support'
    | 'integrations';

export type DocumentTemplateStyle =
    | 'modern_a4'
    | 'classic_a4'
    | 'minimal_a4'
    | 'executive_a4';

export interface DocumentThemeConfig {
    invoice_template_style: DocumentTemplateStyle;
    quote_template_style: DocumentTemplateStyle;
    accent_color: string;
    show_logo: boolean;
    show_po_reference: boolean;
    footer_note: string;
    org_name?: string;
    org_logo_url?: string | null;
    legal_address?: string;
    billing_email?: string;
    tax_id?: string;
}

export interface TaxPresetItem {
    name: string;
    rate: number;
}

export interface PredefinedReplyItem {
    title: string;
    body: string;
}

export interface ModuleSetupConfig {
    modules: Record<string, boolean>;
    companies: {
        customer_groups: string[];
        industries: string[];
        company_sizes: string[];
        require_domain: boolean;
        default_country: string;
    };
    contacts: {
        default_lead_status: LeadStatus;
        default_lead_score: number;
        lead_sources: string[];
        require_company: boolean;
        prevent_duplicate_email: boolean;
        auto_create_deal_on_qualified: boolean;
    };
    deals: {
        default_deal_value: number;
        default_stage: DealStage;
        stage_probabilities: Record<DealStage, number>;
        stale_deal_days: number;
        require_expected_close_date: boolean;
        ai_auto_score_deals: boolean;
    };
    sales: {
        invoice_prefix: string;
        quote_prefix: string;
        credit_note_prefix: string;
        contract_prefix: string;
        default_currency: string;
        default_tax_rate: number;
        tax_presets: TaxPresetItem[];
        invoice_payment_terms: number;
        quote_validity_days: number;
        default_invoice_notes: string;
        default_quote_notes: string;
        allow_partial_payments: boolean;
        auto_convert_accepted_quote: boolean;
        lock_paid_invoices: boolean;
        expense_categories: string[];
        default_contract_term_months: number;
        contract_auto_renew_default: boolean;
        contract_types: string[];
        default_product_unit: string;
        invoice_template_style: DocumentTemplateStyle;
        quote_template_style: DocumentTemplateStyle;
        document_accent_color: string;
        document_show_logo: boolean;
        document_show_po_reference: boolean;
        document_footer_note: string;
    };
    projects: {
        default_billing_type: 'project_hours' | 'task_hours' | 'fixed_rate';
        default_hourly_rate: number;
        default_status: ProjectStatus;
        default_priority: PriorityLevel;
        auto_create_default_milestones: boolean;
        default_milestones: string[];
        portal_show_tasks: boolean;
        portal_show_milestones: boolean;
        portal_show_files: boolean;
        portal_allow_ticket_creation: boolean;
        portal_allow_quote_acceptance: boolean;
    };
    tasks: {
        default_status: TaskStatus;
        default_priority: PriorityLevel;
        allow_subtasks: boolean;
        require_estimated_hours: boolean;
        require_time_entry_note: boolean;
        auto_complete_milestone: boolean;
    };
    support: {
        ticket_prefix: string;
        departments: string[];
        default_priority: PriorityLevel;
        default_category: TicketCategory;
        require_resolution_on_resolved: boolean;
        auto_assign_sla: boolean;
        sla_hours: Record<PriorityLevel, number>;
        auto_close_resolved_days: number;
        predefined_replies: PredefinedReplyItem[];
    };
    integrations: {
        calendar_sync_enabled: boolean;
        calendar_sync_interval_minutes: number;
        calendar_default_event_type: 'meeting' | 'call' | 'reminder' | 'deadline';
        email_sync_enabled: boolean;
        email_sync_interval_minutes: number;
        email_auto_log_to_contacts: boolean;
        email_auto_create_leads: boolean;
    };
}

export interface CalendarConnectionItem {
    id: number;
    provider: 'outlook' | 'google' | 'icloud' | 'ics' | 'caldav';
    name: string;
    account_email: string | null;
    external_calendar_id: string | null;
    feed_url: string | null;
    sync_direction: 'pull' | 'push' | 'bidirectional';
    default_event_type: 'meeting' | 'call' | 'reminder' | 'deadline';
    sync_interval_minutes: number;
    status: 'connected' | 'pending' | 'error' | 'paused';
    is_active: boolean;
    last_synced_at: string | null;
    last_sync_count: number;
    last_error: string | null;
    has_oauth_tokens: boolean;
    has_client_credentials: boolean;
    client_id: string | null;
    tenant_id: string | null;
    created_at: string | null;
}

export interface EmailConnectionItem {
    id: number;
    provider: 'outlook' | 'gmail' | 'imap';
    name: string;
    email_address: string;
    auth_type: 'oauth' | 'app_password' | 'imap_password';
    imap_host: string | null;
    imap_port: number;
    imap_encryption: 'ssl' | 'tls' | 'none';
    smtp_host: string | null;
    smtp_port: number;
    smtp_encryption: 'ssl' | 'tls' | 'none';
    folder: string;
    sync_interval_minutes: number;
    auto_log_to_contacts: boolean;
    auto_create_leads: boolean;
    status: 'connected' | 'pending' | 'error' | 'paused';
    is_active: boolean;
    last_synced_at: string | null;
    last_sync_count: number;
    last_error: string | null;
    has_oauth_tokens: boolean;
    has_client_credentials: boolean;
    has_password: boolean;
    client_id: string | null;
    tenant_id: string | null;
    synced_count: number;
    created_at: string | null;
}

export interface SyncedEmailItem {
    id: number;
    email_connection_id: number;
    contact_id: number | null;
    contact?: { id: number; name: string; email: string } | null;
    direction: 'inbound' | 'outbound';
    from_email: string;
    from_name: string | null;
    to_emails: string[];
    subject: string | null;
    snippet: string | null;
    body_text: string | null;
    is_read: boolean;
    sent_at: string | null;
}
