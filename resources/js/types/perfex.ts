import type { Company } from '@/types';
import type { InvoiceStatus, LineItem } from '@/types/invoicing';

export type FileAttachableType =
    | 'workspace'
    | 'company'
    | 'contact'
    | 'project'
    | 'deal'
    | 'contract'
    | 'ticket'
    | 'expense'
    | 'invoice'
    | 'quote'
    | 'property'
    | 'task';

export type MediaCategory =
    | 'photo'
    | 'pdf'
    | 'video'
    | 'receipt'
    | 'document'
    | 'other';

export interface FileAttachmentRecord {
    id: number;
    org_id: number;
    attachable_type: FileAttachableType;
    attachable_id: number;
    uploaded_by: number | null;
    original_name: string;
    stored_path?: string;
    mime_type: string | null;
    category?: MediaCategory | string;
    folder?: string | null;
    size_bytes: number;
    readable_size?: string;
    visible_to_client: boolean;
    description: string | null;
    target_label?: string;
    target_url?: string | null;
    preview_url?: string;
    download_url?: string;
    created_at?: string;
    updated_at?: string;
    uploader?: {
        id: number;
        name: string;
        email?: string;
        avatar_color?: string;
    } | null;
}

export type CreditNoteStatus = 'open' | 'closed' | 'void';

export interface CreditNoteRecord {
    id: number;
    org_id: number;
    company_id: number | null;
    invoice_id: number | null;
    number: string;
    status: CreditNoteStatus;
    issue_date: string;
    currency: string;
    subtotal: number | string;
    tax_rate: number | string;
    tax_total: number | string;
    discount: number | string;
    total: number | string;
    amount_applied: number | string;
    remaining_credits?: number;
    reference: string | null;
    notes: string | null;
    created_at?: string;
    updated_at?: string;
    company?: Company | null;
    invoice?: {
        id: number;
        company_id?: number | null;
        number: string;
        status?: InvoiceStatus;
        currency?: string;
        total?: number | string;
        amount_paid?: number | string;
    } | null;
    line_items?: LineItem[];
}

export interface CreditNoteKpis {
    totalOpen: number;
    totalApplied: number;
    openCount: number;
    totalCount: number;
}

export interface OpenInvoiceOption {
    id: number;
    company_id: number | null;
    number: string;
    status: InvoiceStatus;
    currency: string;
    total: number | string;
    amount_paid: number | string;
    company?: {
        id: number;
        name: string;
    } | null;
}

export interface CompanyVaultRecord {
    id: number;
    org_id: number;
    company_id: number;
    created_by: number | null;
    title: string;
    username: string | null;
    host_url: string | null;
    notes: string | null;
    created_at?: string;
    updated_at?: string;
    creator?: {
        id: number;
        name: string;
        email?: string;
    } | null;
}

export type StatementEntryType = 'invoice' | 'payment' | 'credit_note';

export interface CompanyStatementEntry {
    id: string;
    date: string;
    type: StatementEntryType;
    reference: string;
    description: string;
    debit: number;
    credit: number;
    balance: number;
    link?: string;
}

export interface CompanyStatement {
    entries: CompanyStatementEntry[];
    totalInvoiced: number;
    totalPaid: number;
    totalCredited: number;
    balanceDue: number;
    activeMrr: number;
}
