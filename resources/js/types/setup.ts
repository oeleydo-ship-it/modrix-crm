import type { DealStage, LeadStatus, PriorityLevel, ProjectStatus, TaskStatus } from './index';
import type { LeadFormDesignTemplate } from './forms';
import type { TicketCategory } from './tickets';

export type SetupSectionKey =
    | 'modules'
    | 'companies'
    | 'contacts'
    | 'deals'
    | 'properties'
    | 'sales'
    | 'projects'
    | 'tasks'
    | 'support'
    | 'collaboration'
    | 'lead_forms'
    | 'integrations';

export type DocumentTemplateStyle =
    | 'modern_a4'
    | 'classic_a4'
    | 'minimal_a4'
    | 'executive_a4'
    | 'corporate_classic'
    | 'executive_green'
    | 'modern_minimal'
    | 'startup_saas'
    | 'professional_blue'
    | 'accounting_standard'
    | 'dark_premium'
    | 'luxury_gold'
    | 'technology_enterprise'
    | 'uae_vat_professional';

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
    phone?: string;
    website?: string;
    cr_number?: string;
    license_number?: string;
    bank_name?: string;
    iban?: string;
    swift_code?: string;
    show_company_address?: boolean;
    show_company_phone?: boolean;
    show_company_email?: boolean;
    show_company_website?: boolean;
    show_company_vat?: boolean;
    show_company_license?: boolean;
    show_bank_details?: boolean;
    show_qr_code?: boolean;
    show_stamp?: boolean;
    show_customer_address?: boolean;
    show_customer_contact?: boolean;
    show_customer_email?: boolean;
    show_customer_phone?: boolean;
    show_customer_vat?: boolean;
    show_related_deal?: boolean;
    show_erp_columns?: boolean;
    show_signatures?: boolean;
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
    properties: {
        property_prefix: string;
        default_currency: string;
        default_commission_rate: number;
        default_listing_mode: 'lease' | 'sale' | 'both';
        default_view?: 'list' | 'gallery';
        enable_for_sale: boolean;
        enable_for_rent: boolean;
        enable_sales?: boolean;
        enable_rentals?: boolean;
        enable_leasing?: boolean;
        enable_renewals?: boolean;
        enable_maintenance?: boolean;
        enable_photo_gallery: boolean;
        enable_viewings_maintenance: boolean;
        enable_one_click_deal: boolean;
        require_permit_number: boolean;
        renewal_reminder_days?: number[];
        default_amenities: string[];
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
        document_show_company_address?: boolean;
        document_show_company_phone?: boolean;
        document_show_company_email?: boolean;
        document_show_company_website?: boolean;
        document_show_company_vat?: boolean;
        document_show_company_license?: boolean;
        document_show_bank_details?: boolean;
        document_show_qr_code?: boolean;
        document_show_stamp?: boolean;
        document_show_customer_address?: boolean;
        document_show_customer_contact?: boolean;
        document_show_customer_email?: boolean;
        document_show_customer_phone?: boolean;
        document_show_customer_vat?: boolean;
        document_show_related_deal?: boolean;
        document_show_erp_columns?: boolean;
        document_show_signatures?: boolean;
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
    collaboration: {
        allow_direct_messages: boolean;
        allow_private_channels: boolean;
        allow_file_attachments: boolean;
        allow_message_edit: boolean;
        allow_message_delete: boolean;
        allow_reactions: boolean;
        allow_pinned_messages: boolean;
        max_attachment_mb: number;
        retention_days: number;
    };
    lead_forms: {
        default_design_template: LeadFormDesignTemplate;
        default_theme_color: string;
        default_hero_badge: string;
        default_submit_button_text: string;
        default_success_message: string;
        default_lead_status: LeadStatus;
        default_create_deal: boolean;
        default_deal_stage: DealStage;
        default_notify_assignee: boolean;
        show_powered_by: boolean;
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

export interface MeetingIntegrationItem {
    id: number;
    provider: 'zoom' | 'google_meet' | 'microsoft_teams';
    provider_label: string;
    name: string;
    account_email: string | null;
    auth_mode: 'oauth' | 'server_to_server' | 'personal_link';
    default_join_url: string | null;
    status: 'connected' | 'ready' | 'error' | 'disabled';
    is_active: boolean;
    is_default: boolean;
    last_tested_at: string | null;
    last_error: string | null;
    has_oauth_tokens: boolean;
    has_client_credentials: boolean;
    account_id: string | null;
    client_id: string | null;
    tenant_id: string | null;
    calendar_connection_id: number | null;
    settings: {
        default_duration_minutes: number;
        waiting_room: boolean;
        passcode_enabled: boolean;
        auto_record: boolean;
    };
    created_at: string | null;
}
