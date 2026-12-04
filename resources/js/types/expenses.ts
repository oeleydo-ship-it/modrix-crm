export type ExpenseCategory =
    | 'software'
    | 'travel'
    | 'contractor'
    | 'hardware'
    | 'marketing'
    | 'other';

export type ExpenseStatus = 'pending' | 'approved' | 'rejected' | 'reimbursed';

export interface ExpenseProjectOption {
    id: number;
    company_id: number | null;
    name: string;
}

export interface ExpenseCompanyOption {
    id: number;
    name: string;
}

export interface ExpenseUserSummary {
    id: number;
    name: string;
    email: string;
    avatar_color?: string | null;
}

export interface ExpenseInvoiceSummary {
    id: number;
    number: string;
    status: string;
}

export interface Expense {
    id: number;
    org_id: number;
    project_id: number | null;
    company_id: number | null;
    submitted_by: number | null;
    approved_by: number | null;
    invoice_id: number | null;
    title: string;
    vendor: string | null;
    category: ExpenseCategory;
    amount: number | string;
    currency: string;
    expense_date: string;
    billable: boolean;
    status: ExpenseStatus;
    notes: string | null;
    approved_at: string | null;
    created_at?: string;
    updated_at?: string;
    project?: ExpenseProjectOption | null;
    company?: ExpenseCompanyOption | null;
    submitter?: ExpenseUserSummary | null;
    approver?: ExpenseUserSummary | null;
    invoice?: ExpenseInvoiceSummary | null;
}

export interface ExpenseKpis {
    totalApproved: number;
    unbilledBillable: number;
    pendingCount: number;
    reimbursedTotal: number;
}

export interface ExpenseFilters {
    search?: string;
    status?: string;
    category?: string;
    project_id?: string;
}
