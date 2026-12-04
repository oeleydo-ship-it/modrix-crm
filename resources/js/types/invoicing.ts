import type { Company, Contact, Deal, Organization, Project, TimeEntry } from '@/types';

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined';

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'void';

export type PaymentMethod = 'bank_transfer' | 'card' | 'cash' | 'check' | 'other';

export interface LineItem {
    id?: number;
    org_id?: number;
    billable_type?: string;
    billable_id?: number;
    description: string;
    quantity: number | string;
    unit_price: number | string;
    amount?: number | string;
    position?: number;
}

export interface PortalCommentRecord {
    id: number;
    org_id: number;
    client_portal_id?: number | null;
    contact_id?: number | null;
    user_id?: number | null;
    commentable_type: 'quote' | 'invoice' | 'contract';
    commentable_id: number;
    author_name: string;
    author_type: 'client' | 'team';
    body: string;
    created_at?: string;
}

export interface Payment {
    id: number;
    org_id: number;
    invoice_id: number;
    workspace_payment_gateway_id?: number | null;
    amount: number | string;
    method: PaymentMethod;
    provider?: string | null;
    paid_at: string;
    reference: string | null;
    receipt_number?: string | null;
    receipt_sent_at?: string | null;
    gateway_transaction_id?: string | null;
    status?: string;
    gateway?: {
        id: number;
        display_name: string;
        provider: string;
    } | null;
    created_at?: string;
    updated_at?: string;
}

export interface PaymentGatewayOption {
    id: number;
    provider: string;
    display_name: string;
    is_default?: boolean;
    mode?: 'sandbox' | 'live';
}

export interface ProductCatalogOption {
    id: number;
    name: string;
    sku: string;
    unit_price: number | string;
    currency: string;
    description?: string | null;
}

export interface Quote {
    id: number;
    org_id: number;
    deal_id: number | null;
    company_id: number | null;
    contact_id: number | null;
    number: string;
    title?: string | null;
    po_number?: string | null;
    reference?: string | null;
    sign_token?: string | null;
    signed_at?: string | null;
    signed_by_name?: string | null;
    signed_by_email?: string | null;
    signed_ip?: string | null;
    signature_data?: string | null;
    prepared_sign_token?: string | null;
    prepared_signed_at?: string | null;
    prepared_signed_by_name?: string | null;
    prepared_signed_by_email?: string | null;
    prepared_signed_ip?: string | null;
    prepared_signature_data?: string | null;
    finance_sign_token?: string | null;
    finance_signed_at?: string | null;
    finance_signed_by_name?: string | null;
    finance_signed_by_email?: string | null;
    finance_signed_ip?: string | null;
    finance_signature_data?: string | null;
    status: QuoteStatus;
    issue_date: string;
    valid_until: string | null;
    currency: string;
    subtotal: number | string;
    tax_rate: number | string;
    tax_total: number | string;
    discount: number | string;
    total: number | string;
    notes: string | null;
    preferred_payment_method?: string | null;
    requested_payment_methods?: string[] | null;
    payment_gateway_id?: number | null;
    payment_instructions?: string | null;
    terms_conditions?: string | null;
    payment_gateway?: PaymentGatewayOption | null;
    created_at?: string;
    updated_at?: string;
    company?: Company | null;
    contact?: Contact | null;
    deal?: Deal | null;
    line_items?: LineItem[];
    portal_comments?: PortalCommentRecord[];
    invoices?: Array<{
        id: number;
        quote_id: number;
        number: string;
        status: InvoiceStatus;
        total?: number | string;
        issue_date?: string;
    }>;
}

export interface Invoice {
    id: number;
    org_id: number;
    quote_id: number | null;
    project_id: number | null;
    company_id: number | null;
    contact_id: number | null;
    number: string;
    title?: string | null;
    po_number?: string | null;
    reference?: string | null;
    payment_token?: string | null;
    status: InvoiceStatus;
    client_status?: 'pending' | 'approved' | 'rejected' | null;
    client_responded_at?: string | null;
    client_responded_by?: string | null;
    issue_date: string;
    due_date: string | null;
    paid_at: string | null;
    currency: string;
    subtotal: number | string;
    tax_rate: number | string;
    tax_total: number | string;
    discount: number | string;
    total: number | string;
    amount_paid: number | string;
    notes: string | null;
    preferred_payment_method?: string | null;
    requested_payment_methods?: string[] | null;
    payment_gateway_id?: number | null;
    payment_instructions?: string | null;
    terms_conditions?: string | null;
    payment_gateway?: PaymentGatewayOption | null;
    reminder_sent_at?: string | null;
    reminder_count?: number;
    created_at?: string;
    updated_at?: string;
    organization?: Organization | null;
    company?: Company | null;
    contact?: Contact | null;
    project?: Project | null;
    quote?: { id: number; number: string } | null;
    line_items?: LineItem[];
    payments?: Payment[];
    time_entries?: TimeEntry[];
    portal_comments?: PortalCommentRecord[];
}

export interface InvoiceKpis {
    outstanding: number;
    overdue: number;
    overdue_count: number;
    paid_this_month: number;
}
