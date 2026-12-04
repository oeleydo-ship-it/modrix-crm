import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    BadgeDollarSign,
    CheckCircle2,
    FilePlus2,
    Pencil,
    Plus,
    Receipt,
    Search,
    Trash2,
    Wallet,
    XCircle,
} from 'lucide-react';
import { AdminOnlyBadge } from '@/Components/AdminOnly';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type {
    Expense,
    ExpenseCategory,
    ExpenseCompanyOption,
    ExpenseFilters,
    ExpenseKpis,
    ExpenseProjectOption,
    ExpenseStatus,
} from '@/types/expenses';

interface ExpensesIndexProps {
    expenses: Expense[];
    kpis: ExpenseKpis;
    projects: ExpenseProjectOption[];
    companies: ExpenseCompanyOption[];
    filters?: ExpenseFilters;
}

const STATUS_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'approved', label: 'Approved' },
    { key: 'reimbursed', label: 'Reimbursed' },
    { key: 'rejected', label: 'Rejected' },
];

const STATUS_CONFIG: Record<
    ExpenseStatus,
    { label: string; variant: BadgeVariant }
> = {
    pending: { label: 'Pending', variant: 'amber' },
    approved: { label: 'Approved', variant: 'emerald' },
    reimbursed: { label: 'Reimbursed', variant: 'indigo' },
    rejected: { label: 'Rejected', variant: 'rose' },
};

const CATEGORY_OPTIONS: Array<{ value: ExpenseCategory; label: string }> = [
    { value: 'software', label: 'Software' },
    { value: 'travel', label: 'Travel' },
    { value: 'contractor', label: 'Contractor' },
    { value: 'hardware', label: 'Hardware' },
    { value: 'marketing', label: 'Marketing' },
    { value: 'other', label: 'Other' },
];

const CATEGORY_BADGE_VARIANT: Record<ExpenseCategory, BadgeVariant> = {
    software: 'sky',
    travel: 'violet',
    contractor: 'indigo',
    hardware: 'neutral',
    marketing: 'amber',
    other: 'neutral',
};

function formatCurrency(
    value: number | string | null | undefined,
    currency = 'USD',
): string {
    const num = Number(value ?? 0);
    const safe = Number.isNaN(num) ? 0 : num;
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(safe);
    } catch {
        return `$${safe.toFixed(2)}`;
    }
}

function toDateInputValue(value: string | null | undefined): string {
    if (!value) return '';
    return value.slice(0, 10);
}

function formatDateDisplay(value: string | null | undefined): string {
    if (!value) return '—';
    const d = new Date(`${value.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function isInvoiceable(expense: Expense): boolean {
    return (
        expense.status === 'approved' &&
        Boolean(expense.billable) &&
        expense.invoice_id === null
    );
}

interface ExpenseFormState {
    title: string;
    vendor: string;
    category: ExpenseCategory;
    amount: string;
    currency: string;
    expense_date: string;
    project_id: string;
    company_id: string;
    billable: boolean;
    notes: string;
}

function makeEmptyForm(): ExpenseFormState {
    return {
        title: '',
        vendor: '',
        category: 'software',
        amount: '',
        currency: 'USD',
        expense_date: new Date().toISOString().slice(0, 10),
        project_id: '',
        company_id: '',
        billable: true,
        notes: '',
    };
}

export default function ExpensesIndex({
    expenses = [],
    kpis,
    projects = [],
    companies = [],
    filters = {},
}: ExpensesIndexProps) {
    const { currentRole, errors = {} } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const canApprove = currentRole === 'owner' || currentRole === 'admin';

    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [categoryFilter, setCategoryFilter] = useState(
        filters.category ?? '',
    );
    const [projectFilter, setProjectFilter] = useState(
        filters.project_id ?? '',
    );

    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [invoicingSelected, setInvoicingSelected] = useState(false);

    const [formOpen, setFormOpen] = useState(false);
    const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
    const [form, setForm] = useState<ExpenseFormState>(() => makeEmptyForm());
    const [submitting, setSubmitting] = useState(false);

    const [deletingExpense, setDeletingExpense] = useState<Expense | null>(
        null,
    );
    const [decidingId, setDecidingId] = useState<number | null>(null);

    const isFirstRender = useRef(true);

    const eligibleExpenses = useMemo(
        () => expenses.filter(isInvoiceable),
        [expenses],
    );

    const eligibleIdSet = useMemo(
        () => new Set(eligibleExpenses.map((e) => e.id)),
        [eligibleExpenses],
    );

    useEffect(() => {
        setSelectedIds((prev) => prev.filter((id) => eligibleIdSet.has(id)));
    }, [eligibleIdSet]);

    const selectedExpenses = useMemo(
        () => expenses.filter((e) => selectedIds.includes(e.id)),
        [expenses, selectedIds],
    );

    const selectedTotal = useMemo(
        () =>
            selectedExpenses.reduce(
                (sum, e) => sum + Number(e.amount ?? 0),
                0,
            ),
        [selectedExpenses],
    );

    const allEligibleSelected =
        eligibleExpenses.length > 0 &&
        eligibleExpenses.every((e) => selectedIds.includes(e.id));

    const applyFilters = (next: {
        search: string;
        status: string;
        category: string;
        project_id: string;
    }) => {
        const params: Record<string, string> = {};
        if (next.search.trim()) params.search = next.search.trim();
        if (next.status) params.status = next.status;
        if (next.category) params.category = next.category;
        if (next.project_id) params.project_id = next.project_id;

        router.get('/expenses', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        const timer = window.setTimeout(() => {
            applyFilters({
                search,
                status: statusFilter,
                category: categoryFilter,
                project_id: projectFilter,
            });
        }, 220);

        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const handleTabChange = (nextStatus: string) => {
        setStatusFilter(nextStatus);
        applyFilters({
            search,
            status: nextStatus,
            category: categoryFilter,
            project_id: projectFilter,
        });
    };

    const handleCategoryChange = (nextCategory: string) => {
        setCategoryFilter(nextCategory);
        applyFilters({
            search,
            status: statusFilter,
            category: nextCategory,
            project_id: projectFilter,
        });
    };

    const handleProjectFilterChange = (nextProjectId: string) => {
        setProjectFilter(nextProjectId);
        applyFilters({
            search,
            status: statusFilter,
            category: categoryFilter,
            project_id: nextProjectId,
        });
    };

    const toggleSelectAllEligible = () => {
        if (allEligibleSelected) {
            setSelectedIds([]);
        } else {
            setSelectedIds(eligibleExpenses.map((e) => e.id));
        }
    };

    const toggleRowSelection = (expenseId: number) => {
        setSelectedIds((prev) =>
            prev.includes(expenseId)
                ? prev.filter((id) => id !== expenseId)
                : [...prev, expenseId],
        );
    };

    const handleCreateInvoiceFromSelected = () => {
        if (!canMutate || selectedIds.length === 0 || invoicingSelected) return;
        setInvoicingSelected(true);
        router.post(
            '/expenses/invoice-billable',
            { expense_ids: selectedIds },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => setInvoicingSelected(false),
            },
        );
    };

    const openCreateModal = () => {
        setEditingExpense(null);
        setForm(makeEmptyForm());
        setFormOpen(true);
    };

    const openEditModal = (expense: Expense) => {
        setEditingExpense(expense);
        setForm({
            title: expense.title,
            vendor: expense.vendor ?? '',
            category: expense.category,
            amount: String(expense.amount ?? ''),
            currency: expense.currency || 'USD',
            expense_date: toDateInputValue(expense.expense_date),
            project_id: expense.project_id ? String(expense.project_id) : '',
            company_id: expense.company_id ? String(expense.company_id) : '',
            billable: Boolean(expense.billable),
            notes: expense.notes ?? '',
        });
        setFormOpen(true);
    };

    const handleProjectSelectInForm = (projectIdStr: string) => {
        const matched = projects.find((p) => String(p.id) === projectIdStr);
        setForm((f) => ({
            ...f,
            project_id: projectIdStr,
            company_id:
                !f.company_id && matched?.company_id
                    ? String(matched.company_id)
                    : f.company_id,
        }));
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const payload = {
            title: form.title,
            vendor: form.vendor.trim() ? form.vendor.trim() : null,
            category: form.category,
            amount: Number(form.amount || 0),
            currency: (form.currency || 'USD').toUpperCase(),
            expense_date: form.expense_date,
            project_id: form.project_id ? Number(form.project_id) : null,
            company_id: form.company_id ? Number(form.company_id) : null,
            billable: form.billable,
            notes: form.notes.trim() ? form.notes.trim() : null,
        };

        if (editingExpense) {
            router.put(`/expenses/${editingExpense.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setFormOpen(false);
                    setEditingExpense(null);
                },
                onFinish: () => setSubmitting(false),
            });
        } else {
            router.post('/expenses', payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setFormOpen(false);
                    setForm(makeEmptyForm());
                },
                onFinish: () => setSubmitting(false),
            });
        }
    };

    const handleDecision = (
        expense: Expense,
        nextStatus: 'approved' | 'rejected' | 'reimbursed',
    ) => {
        if (!canApprove || decidingId !== null) return;
        setDecidingId(expense.id);
        router.patch(
            `/expenses/${expense.id}/decision`,
            { status: nextStatus },
            {
                preserveScroll: true,
                onFinish: () => setDecidingId(null),
            },
        );
    };

    const handleDelete = () => {
        if (!deletingExpense) return;
        router.delete(`/expenses/${deletingExpense.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingExpense(null),
        });
    };

    return (
        <AppLayout
            title="Expenses & Approvals"
            subtitle="Submit project & workspace expenses, manage approvals, and convert billable spend into client invoices"
            headerIcon={
                <Wallet className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex items-center gap-2">
                    {canMutate && selectedIds.length > 0 && (
                        <button
                            type="button"
                            onClick={handleCreateInvoiceFromSelected}
                            disabled={invoicingSelected}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                        >
                            <FilePlus2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                            {invoicingSelected
                                ? 'Creating Invoice...'
                                : `Create Invoice from Selected (${selectedIds.length})`}
                        </button>
                    )}
                    {canMutate && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Submit Expense
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-4 text-[14px]">
                {/* 4-KPI Strip (17px values) */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Total Approved
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatCurrency(kpis.totalApproved)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Approved &amp; reimbursed spend
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Unbilled Billable
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {formatCurrency(kpis.unbilledBillable)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Approved &amp; ready to invoice
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Pending Approval
                        </p>
                        <p
                            className={`mt-0.5 text-[17px] font-semibold tabular-nums ${
                                kpis.pendingCount > 0
                                    ? 'text-[#66460D] dark:text-amber-300'
                                    : 'text-[var(--crm-text)]'
                            }`}
                        >
                            {kpis.pendingCount}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Awaiting admin decision
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Reimbursed Total
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-indigo-300">
                            {formatCurrency(kpis.reimbursedTotal)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Paid back to submitters
                        </p>
                    </div>
                </div>

                {/* Invoiceable Selection Banner */}
                {canMutate && eligibleExpenses.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-2.5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                        <div className="flex items-center gap-2.5 text-[14px]">
                            <Receipt className="h-4 w-4 text-[var(--crm-accent)]" />
                            {selectedIds.length > 0 ? (
                                <span className="text-[var(--crm-text)]">
                                    <strong>{selectedIds.length}</strong>{' '}
                                    approved billable expense
                                    {selectedIds.length === 1 ? '' : 's'}{' '}
                                    selected (
                                    <strong className="tabular-nums">
                                        {formatCurrency(selectedTotal)}
                                    </strong>
                                    )
                                </span>
                            ) : (
                                <span className="text-[var(--crm-text-muted)]">
                                    Select approved, unbilled billable expenses
                                    below to bundle them into a client invoice.
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={toggleSelectAllEligible}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                {allEligibleSelected
                                    ? 'Clear Selection'
                                    : `Select All Unbilled (${eligibleExpenses.length})`}
                            </button>
                            <button
                                type="button"
                                onClick={handleCreateInvoiceFromSelected}
                                disabled={
                                    selectedIds.length === 0 ||
                                    invoicingSelected
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                <FilePlus2 className="h-3.5 w-3.5" />
                                {invoicingSelected
                                    ? 'Creating Invoice...'
                                    : 'Create Invoice from Selected'}
                            </button>
                        </div>
                    </div>
                )}

                {errors.expense_ids && (
                    <div className="rounded-[var(--crm-radius)] border border-[#FBC7CE] bg-[#FEE8EB] px-4 py-2.5 text-[14px] text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                        {errors.expense_ids}
                    </div>
                )}

                {/* Main Expenses Table Card */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                            {STATUS_TABS.map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => handleTabChange(tab.key)}
                                    className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                                        statusFilter === tab.key
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search title, vendor, project..."
                                    className="w-56 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>

                            <select
                                aria-label="Filter by category"
                                value={categoryFilter}
                                onChange={(e) =>
                                    handleCategoryChange(e.target.value)
                                }
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">All Categories</option>
                                {CATEGORY_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>

                            <select
                                aria-label="Filter by project"
                                value={projectFilter}
                                onChange={(e) =>
                                    handleProjectFilterChange(e.target.value)
                                }
                                className="max-w-[200px] rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">All Projects</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={String(p.id)}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {expenses.length === 0 ? (
                        <div className="px-6 py-12 text-center">
                            <Wallet className="mx-auto mb-2.5 h-8 w-8 text-[var(--crm-text-muted)] opacity-60" />
                            <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                                No expenses found
                            </p>
                            <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                                {statusFilter ||
                                categoryFilter ||
                                projectFilter ||
                                search
                                    ? 'Try clearing or adjusting your active filters.'
                                    : 'Submit your first project or workspace expense to start the approval workflow.'}
                            </p>
                            {canMutate &&
                                !statusFilter &&
                                !categoryFilter &&
                                !projectFilter &&
                                !search && (
                                    <button
                                        type="button"
                                        onClick={openCreateModal}
                                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Submit Expense
                                    </button>
                                )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        {canMutate && (
                                            <th className="w-10 px-4 py-2.5">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Select all approved unbilled billable expenses"
                                                    checked={allEligibleSelected}
                                                    disabled={
                                                        eligibleExpenses.length ===
                                                        0
                                                    }
                                                    onChange={
                                                        toggleSelectAllEligible
                                                    }
                                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)] disabled:opacity-40"
                                                />
                                            </th>
                                        )}
                                        <th className="px-4 py-2.5">Expense</th>
                                        <th className="px-4 py-2.5">
                                            Project / Company
                                        </th>
                                        <th className="px-4 py-2.5">
                                            Category
                                        </th>
                                        <th className="px-4 py-2.5">Date</th>
                                        <th className="px-4 py-2.5 text-right">
                                            Amount
                                        </th>
                                        <th className="px-4 py-2.5">
                                            Billable / Invoice
                                        </th>
                                        <th className="px-4 py-2.5">Status</th>
                                        {canMutate && (
                                            <th className="px-4 py-2.5 text-right">
                                                Actions
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {expenses.map((expense) => {
                                        const eligible =
                                            isInvoiceable(expense);
                                        const checked = selectedIds.includes(
                                            expense.id,
                                        );
                                        const statusMeta =
                                            STATUS_CONFIG[expense.status] ?? {
                                                label: expense.status,
                                                variant: 'neutral' as BadgeVariant,
                                            };
                                        const categoryLabel =
                                            CATEGORY_OPTIONS.find(
                                                (c) =>
                                                    c.value ===
                                                    expense.category,
                                            )?.label ?? expense.category;

                                        return (
                                            <tr
                                                key={expense.id}
                                                className={`transition hover:bg-[var(--crm-surface-muted)]/60 ${
                                                    checked
                                                        ? 'bg-[#E8F0FE]/35 dark:bg-indigo-500/[0.06]'
                                                        : ''
                                                }`}
                                            >
                                                {canMutate && (
                                                    <td className="px-4 py-3 align-middle">
                                                        <input
                                                            type="checkbox"
                                                            aria-label={`Select ${expense.title}`}
                                                            checked={checked}
                                                            disabled={!eligible}
                                                            onChange={() =>
                                                                toggleRowSelection(
                                                                    expense.id,
                                                                )
                                                            }
                                                            title={
                                                                eligible
                                                                    ? 'Select to include on invoice'
                                                                    : 'Only approved, unbilled billable expenses can be invoiced'
                                                            }
                                                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)] disabled:cursor-not-allowed disabled:opacity-35"
                                                        />
                                                    </td>
                                                )}

                                                <td className="px-4 py-3 align-middle">
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {expense.title}
                                                    </div>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[var(--crm-text-muted)]">
                                                        {expense.vendor && (
                                                            <span>
                                                                {expense.vendor}
                                                            </span>
                                                        )}
                                                        {expense.submitter && (
                                                            <span>
                                                                {expense.vendor
                                                                    ? '• '
                                                                    : ''}
                                                                By{' '}
                                                                {
                                                                    expense
                                                                        .submitter
                                                                        .name
                                                                }
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3 align-middle">
                                                    {expense.project ? (
                                                        <Link
                                                            href={`/projects/${expense.project.id}`}
                                                            className="font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            {
                                                                expense.project
                                                                    .name
                                                            }
                                                        </Link>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Workspace General
                                                        </span>
                                                    )}
                                                    {expense.company && (
                                                        <div className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                            {
                                                                expense.company
                                                                    .name
                                                            }
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="px-4 py-3 align-middle">
                                                    <Badge
                                                        variant={
                                                            CATEGORY_BADGE_VARIANT[
                                                                expense.category
                                                            ] ?? 'neutral'
                                                        }
                                                    >
                                                        {categoryLabel}
                                                    </Badge>
                                                </td>

                                                <td className="whitespace-nowrap px-4 py-3 align-middle text-[var(--crm-text-muted)]">
                                                    {formatDateDisplay(
                                                        expense.expense_date,
                                                    )}
                                                </td>

                                                <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {formatCurrency(
                                                        expense.amount,
                                                        expense.currency,
                                                    )}
                                                </td>

                                                <td className="px-4 py-3 align-middle">
                                                    {expense.invoice ? (
                                                        <Link
                                                            href={`/invoices/${expense.invoice.id}`}
                                                            className="inline-flex items-center gap-1 rounded-full border border-[#A7F3C9] bg-[#CDFEE1] px-2.5 py-0.5 text-[12px] font-medium text-[#0C5132] transition hover:opacity-85 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                                                        >
                                                            <Receipt className="h-3 w-3" />
                                                            {
                                                                expense.invoice
                                                                    .number
                                                            }
                                                        </Link>
                                                    ) : expense.billable ? (
                                                        <Badge variant="emerald">
                                                            Billable
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="neutral">
                                                            Non-billable
                                                        </Badge>
                                                    )}
                                                </td>

                                                <td className="px-4 py-3 align-middle">
                                                    <Badge
                                                        variant={
                                                            statusMeta.variant
                                                        }
                                                        dot
                                                    >
                                                        {statusMeta.label}
                                                    </Badge>
                                                </td>

                                                {canMutate && (
                                                    <td className="px-4 py-3 text-right align-middle">
                                                        <div className="inline-flex items-center justify-end gap-1">
                                                            {canApprove &&
                                                                expense.status ===
                                                                    'pending' && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            disabled={
                                                                                decidingId ===
                                                                                expense.id
                                                                            }
                                                                            onClick={() =>
                                                                                handleDecision(
                                                                                    expense,
                                                                                    'approved',
                                                                                )
                                                                            }
                                                                            className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12px] font-medium text-[#0C5132] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50 dark:text-emerald-300"
                                                                            title="Approve expense"
                                                                        >
                                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                                            Approve
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            disabled={
                                                                                decidingId ===
                                                                                expense.id
                                                                            }
                                                                            onClick={() =>
                                                                                handleDecision(
                                                                                    expense,
                                                                                    'rejected',
                                                                                )
                                                                            }
                                                                            className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12px] font-medium text-[#8E1F0B] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50 dark:text-rose-300"
                                                                            title="Reject expense"
                                                                        >
                                                                            <XCircle className="h-3.5 w-3.5" />
                                                                            Reject
                                                                        </button>
                                                                    </>
                                                                )}

                                                            {!canApprove &&
                                                                expense.status ===
                                                                    'pending' && (
                                                                    <AdminOnlyBadge className="!py-0.5 !text-[11px]" />
                                                                )}

                                                            {canApprove &&
                                                                expense.status ===
                                                                    'approved' && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={
                                                                            decidingId ===
                                                                            expense.id
                                                                        }
                                                                        onClick={() =>
                                                                            handleDecision(
                                                                                expense,
                                                                                'reimbursed',
                                                                            )
                                                                        }
                                                                        className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12px] font-medium text-[#1E40AF] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50 dark:text-indigo-300"
                                                                        title="Mark as reimbursed"
                                                                    >
                                                                        <BadgeDollarSign className="h-3.5 w-3.5" />
                                                                        Reimburse
                                                                    </button>
                                                                )}

                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditModal(
                                                                        expense,
                                                                    )
                                                                }
                                                                className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                title="Edit expense"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingExpense(
                                                                        expense,
                                                                    )
                                                                }
                                                                className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                                title="Delete expense"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Create / Edit Expense Modal */}
            <Modal
                open={formOpen}
                onClose={() => setFormOpen(false)}
                title={editingExpense ? 'Edit Expense' : 'Submit Expense'}
                subtitle="Record project or workspace spend for approval and client billing"
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setFormOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="expense-form"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting
                                ? 'Saving...'
                                : editingExpense
                                  ? 'Save Changes'
                                  : 'Submit Expense'}
                        </button>
                    </>
                }
            >
                <form
                    id="expense-form"
                    onSubmit={handleSave}
                    className="space-y-4 text-[14px]"
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Expense Title
                            </label>
                            <input
                                type="text"
                                required
                                value={form.title}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        title: e.target.value,
                                    }))
                                }
                                placeholder="e.g. AWS Staging Cluster Provisioning"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.title && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.title}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Vendor (Optional)
                            </label>
                            <input
                                type="text"
                                value={form.vendor}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        vendor: e.target.value,
                                    }))
                                }
                                placeholder="e.g. Amazon Web Services"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Category
                            </label>
                            <select
                                value={form.category}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        category: e.target
                                            .value as ExpenseCategory,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                {CATEGORY_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Amount
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={form.amount}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        amount: e.target.value,
                                    }))
                                }
                                placeholder="0.00"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.amount && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.amount}
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Currency
                                </label>
                                <input
                                    type="text"
                                    maxLength={3}
                                    value={form.currency}
                                    onChange={(e) =>
                                        setForm((f) => ({
                                            ...f,
                                            currency:
                                                e.target.value.toUpperCase(),
                                        }))
                                    }
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] uppercase text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Expense Date
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={form.expense_date}
                                    onChange={(e) =>
                                        setForm((f) => ({
                                            ...f,
                                            expense_date: e.target.value,
                                        }))
                                    }
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Project (Optional)
                            </label>
                            <select
                                value={form.project_id}
                                onChange={(e) =>
                                    handleProjectSelectInForm(e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">Workspace General</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={String(p.id)}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                            {errors.project_id && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.project_id}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Company (Optional)
                            </label>
                            <select
                                value={form.company_id}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        company_id: e.target.value,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">No Company</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={String(c.id)}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                            {errors.company_id && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.company_id}
                                </p>
                            )}
                        </div>

                        <div className="sm:col-span-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={form.billable}
                                    onChange={(e) =>
                                        setForm((f) => ({
                                            ...f,
                                            billable: e.target.checked,
                                        }))
                                    }
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                <span>
                                    Billable to client (eligible for invoicing
                                    once approved)
                                </span>
                            </label>
                        </div>

                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Notes (Optional)
                            </label>
                            <textarea
                                rows={3}
                                value={form.notes}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        notes: e.target.value,
                                    }))
                                }
                                placeholder="Receipt reference, justification, or billing context..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingExpense)}
                onClose={() => setDeletingExpense(null)}
                title="Delete Expense"
                subtitle="This action cannot be undone"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingExpense(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleDelete}
                            className="rounded-lg bg-[#E51C00] px-4 py-1.5 text-[13px] font-semibold text-white hover:opacity-90"
                        >
                            Delete Expense
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text)]">
                    Are you sure you want to delete{' '}
                    <strong>{deletingExpense?.title}</strong> (
                    {deletingExpense
                        ? formatCurrency(
                              deletingExpense.amount,
                              deletingExpense.currency,
                          )
                        : ''}
                    )?
                </p>
            </Modal>
        </AppLayout>
    );
}
