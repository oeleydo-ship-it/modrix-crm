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

export interface LeadForm {
    id: number;
    org_id: number;
    name: string;
    slug: string;
    headline: string;
    description: string | null;
    fields: LeadFormField[];
    default_lead_status: LeadStatus;
    create_deal: boolean;
    default_deal_stage: DealStage;
    assign_to_id: number | null;
    active: boolean;
    submissions_count: number;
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
}

export type CustomFieldEntityType = 'contact' | 'company' | 'deal' | 'project';

export type CustomFieldType =
    | 'text'
    | 'number'
    | 'select'
    | 'date'
    | 'boolean';

export interface CustomFieldDefinition {
    id: number;
    org_id: number;
    entity_type: CustomFieldEntityType;
    name: string;
    key: string;
    field_type: CustomFieldType;
    options: string[] | null;
    required: boolean;
    position: number;
    created_at?: string;
    updated_at?: string;
}
