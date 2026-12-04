import type { Company, Contact, Project, User } from './index';
import type { Contract } from './extras';
import type { Invoice, Quote } from './invoicing';
import type { FileAttachmentRecord } from './perfex';
import type { PublicCheckoutGateway } from './paymentGateways';
import type { Ticket } from './tickets';

export interface ClientPortal {
    id: number;
    org_id: number;
    company_id: number;
    contact_id: number | null;
    name: string;
    token: string;
    welcome_message: string | null;
    allow_ticket_creation: boolean;
    allow_quote_acceptance: boolean;
    require_password?: boolean;
    active: boolean;
    views_count: number;
    last_accessed_at: string | null;
    created_at?: string;
    updated_at?: string;
    company?: Pick<Company, 'id' | 'name' | 'domain' | 'industry'> | null;
    contact?: Pick<Contact, 'id' | 'company_id' | 'name' | 'email' | 'role_title'> | null;
}

export interface ClientPortalKpis {
    total: number;
    active: number;
    totalViews: number;
    companiesCovered: number;
}

export interface ClientPortalFilters {
    search?: string;
    status?: string;
}

export interface PublicPortalSummary {
    id: number;
    name: string;
    token: string;
    welcome_message: string | null;
    allow_ticket_creation: boolean;
    allow_quote_acceptance: boolean;
    require_password?: boolean;
    views_count: number;
    last_accessed_at: string | null;
    contact?: Pick<Contact, 'id' | 'name' | 'email' | 'role_title'> | null;
}

export interface PublicPortalProps {
    portal: PublicPortalSummary;
    authenticatedContact?: Pick<Contact, 'id' | 'name' | 'email' | 'role_title'> | null;
    orgName: string;
    orgLogoUrl?: string | null;
    company: Company;
    projects: Project[];
    quotes: Quote[];
    invoices: Invoice[];
    hasPaymentGateways?: boolean;
    paymentGateways?: PublicCheckoutGateway[];
    contracts: Contract[];
    tickets: Array<Ticket & { assignee?: User | null }>;
    files?: FileAttachmentRecord[];
}
