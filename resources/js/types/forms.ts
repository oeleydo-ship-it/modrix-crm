import type { DealStage, LeadStatus, User } from '@/types';

export type LeadFormFieldType =
    | 'text'
    | 'email'
    | 'phone'
    | 'textarea'
    | 'select'
    | 'number';

export interface LeadFormField {
    key: string;
    label: string;
    type: LeadFormFieldType;
    required: boolean;
    placeholder?: string;
    options?: string[];
}

export type LeadFormHealthStatus = 'Healthy' | 'Needs Attention' | 'Inactive';

export interface LeadFormAnalytics {
    views: number;
    submissions: number;
    submissions_30d: number;
    conversion_rate: number;
    qualified_leads: number;
    contacts_created: number;
    companies_created: number;
    deals_created: number;
    customers_count: number;
    pipeline_value: number;
    last_submitted_at: string | null;
    health_status: LeadFormHealthStatus;
}

export interface LeadFormsSummary {
    total_forms: number;
    submissions_30d: number;
    qualified_leads: number;
    deals_created: number;
    pipeline_value: number;
    avg_conversion_rate: number;
    top_performing_form: string | null;
    highest_conversion: number;
    most_recent_lead_at: string | null;
    inactive_forms_count: number;
}

export type LeadFormDesignTemplate =
    | 'classic'
    | 'split_hero'
    | 'dark_modern'
    | 'minimal_clean'
    | 'gradient_glass'
    | 'split_photo_left'
    | 'dark_meeting'
    | 'split_photo_right';

export type LeadFormStarterTemplateKey =
    | 'blank'
    | 'payment'
    | 'newsletter'
    | 'contact_us'
    | 'event_registration'
    | 'talk_to_expert'
    | 'book_meeting'
    | 'gated_content';

export interface LeadFormSettings {
    submit_button_text?: string;
    success_message?: string;
    redirect_url?: string;
    theme_color?: string;
    design_template?: LeadFormDesignTemplate;
    template_key?: LeadFormStarterTemplateKey | string;
    hero_badge?: string;
    notify_assignee?: boolean;
    show_powered_by?: boolean;
    auto_tags?: string[];
}

export interface LeadForm {
    id: number;
    org_id: number;
    name: string;
    slug: string;
    headline: string;
    description: string | null;
    fields: LeadFormField[];
    settings?: LeadFormSettings | null;
    default_lead_status: LeadStatus;
    create_deal: boolean;
    default_deal_stage: DealStage;
    assign_to_id: number | null;
    active: boolean;
    submissions_count: number;
    views_count?: number;
    last_submitted_at?: string | null;
    analytics?: LeadFormAnalytics;
    created_at?: string;
    updated_at?: string;
    assignee?: User | null;
}

export interface PublicLeadForm {
    id: number;
    name: string;
    slug: string;
    headline: string;
    description: string | null;
    fields: LeadFormField[];
    settings?: LeadFormSettings | null;
}

export type CustomFieldEntityType =
    | 'contact'
    | 'company'
    | 'deal'
    | 'project'
    | 'property'
    | 'ticket'
    | 'quote'
    | 'invoice'
    | 'contract'
    | 'task';

export type CustomFieldType =
    | 'text'
    | 'textarea'
    | 'number'
    | 'currency'
    | 'select'
    | 'multiselect'
    | 'date'
    | 'datetime'
    | 'boolean'
    | 'email'
    | 'phone'
    | 'url';

export interface CustomFieldValidationRules {
    min?: number | null;
    max?: number | null;
}

export interface CustomFieldDefinition {
    id: number;
    org_id: number;
    entity_type: CustomFieldEntityType;
    section?: string | null;
    name: string;
    key: string;
    description?: string | null;
    placeholder?: string | null;
    field_type: CustomFieldType;
    options: string[] | null;
    default_value?: string | null;
    required: boolean;
    is_active?: boolean;
    show_in_table?: boolean;
    show_in_portal?: boolean;
    validation_rules?: CustomFieldValidationRules | null;
    position: number;
    values_count?: number;
    created_at?: string;
    updated_at?: string;
}
