import type { AiQuota, Company, Contact, Deal, User } from './index';
import type { PortalCommentRecord } from './invoicing';

export type ContractStatus = 'draft' | 'sent' | 'signed' | 'expired' | 'cancelled';

export type ContractTemplateCategory =
    | 'msa'
    | 'nda'
    | 'sow'
    | 'sla'
    | 'dpa'
    | 'retainer'
    | 'custom';

export interface ContractTemplate {
    id: number;
    org_id: number;
    name: string;
    category: ContractTemplateCategory | string;
    description: string | null;
    content: string;
    is_system: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface Contract {
    id: number;
    org_id: number;
    number: string;
    title: string;
    company_id: number | null;
    contact_id: number | null;
    deal_id: number | null;
    owner_id: number | null;
    status: ContractStatus;
    value: number | string;
    start_date: string | null;
    end_date: string | null;
    auto_renew: boolean;
    terms: string;
    sent_at: string | null;
    signed_at: string | null;
    signed_by_name: string | null;
    signed_ip: string | null;
    sign_token: string | null;
    created_at?: string;
    updated_at?: string;
    company?: Pick<
        Company,
        | 'id'
        | 'name'
        | 'domain'
        | 'location'
        | 'address'
        | 'city'
        | 'state'
        | 'postal_code'
        | 'country'
        | 'phone'
        | 'email'
        | 'tax_id'
    > | null;
    contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'role_title'> | null;
    deal?: Pick<Deal, 'id' | 'title' | 'value' | 'stage'> | null;
    owner?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color' | 'title'> | null;
    portal_comments?: PortalCommentRecord[];
}

export interface ContractKpis {
    total: number;
    awaitingSignature: number;
    signedValue: number;
    expiringSoon: number;
}

export interface ContractFilters {
    search?: string;
    status?: string;
}

export interface ContractAiDraftResponse {
    terms: string;
    contract_type?: string;
    aiQuota: AiQuota;
}

export interface ContractAiConstructResponse {
    title: string;
    contract_type: string;
    company_id: number | null;
    contact_id: number | null;
    deal_id: number | null;
    value: number;
    start_date: string;
    end_date: string;
    auto_renew: boolean;
    terms: string;
    aiQuota: AiQuota;
    saved_contract_id?: number | null;
    redirect_url?: string | null;
}

export type PlaybookCategory =
    | 'sales'
    | 'onboarding'
    | 'support'
    | 'engineering'
    | 'general';

export interface Playbook {
    id: number;
    org_id: number;
    author_id: number | null;
    title: string;
    slug: string;
    category: PlaybookCategory;
    summary: string | null;
    content: string;
    pinned: boolean;
    views_count: number;
    created_at?: string;
    updated_at?: string;
    author?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color' | 'title'> | null;
}

export interface PlaybookFilters {
    search?: string;
    category?: string;
}

export interface PlaybookAiGenerateResponse {
    title: string;
    category: PlaybookCategory;
    summary: string;
    content: string;
    aiQuota: AiQuota;
}
