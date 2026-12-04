import React, { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import Modal from '@/Components/Modal';
import { LineItemEditor } from '@/Components/Invoicing/BillableHelpers';
import type {
    Contact,
    Deal,
    LeadStatus,
    PriorityLevel,
    Project,
    ProjectStatus,
    User,
} from '@/types';
import type { ExpenseCategory } from '@/types/expenses';
import type { LineItem } from '@/types/invoicing';
import type { TicketCategory } from '@/types/tickets';

export type ActiveCompanyModal =
    | null
    | 'contact'
    | 'quote'
    | 'invoice'
    | 'project'
    | 'expense'
    | 'ticket'
    | 'vault';

interface CompanyHubModalsProps {
    activeModal: ActiveCompanyModal;
    onClose: () => void;
    companyId: number;
    companyName: string;
    contacts: Contact[];
    deals: Deal[];
    projects: Project[];
    members: User[];
    defaultCurrency?: string;
}

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const textareaClass =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function CompanyHubModals({
    activeModal,
    onClose,
    companyId,
    companyName,
    contacts,
    deals,
    projects,
    members,
    defaultCurrency = 'USD',
}: CompanyHubModalsProps) {
    // 1. Contact Form
    const contactForm = useForm({
        company_id: companyId,
        name: '',
        email: '',
        phone: '',
        role_title: '',
        owner_id: '',
        lead_status: 'new' as LeadStatus,
        lead_score: '50',
        notes: '',
    });

    const handleContactSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        contactForm.transform((d) => ({
            company_id: companyId,
            name: d.name,
            email: d.email || null,
            phone: d.phone || null,
            role_title: d.role_title || null,
            owner_id: d.owner_id ? Number(d.owner_id) : null,
            lead_status: d.lead_status,
            lead_score: Number(d.lead_score || 50),
            notes: d.notes || null,
        }));
        contactForm.post('/contacts', {
            preserveScroll: true,
            onSuccess: () => {
                contactForm.reset();
                onClose();
            },
        });
    };

    // 2. Quote State
    const [quoteDealId, setQuoteDealId] = useState('');
    const [quoteContactId, setQuoteContactId] = useState('');
    const [quoteIssueDate, setQuoteIssueDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [quoteValidUntil, setQuoteValidUntil] = useState(
        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    );
    const [quoteTaxRate, setQuoteTaxRate] = useState('0');
    const [quoteDiscount, setQuoteDiscount] = useState('0');
    const [quoteNotes, setQuoteNotes] = useState('');
    const [quoteItems, setQuoteItems] = useState<LineItem[]>([
        { description: '', quantity: 1, unit_price: 0 },
    ]);
    const [quoteSubmitting, setQuoteSubmitting] = useState(false);

    const handleQuoteSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setQuoteSubmitting(true);
        router.post(
            '/quotes',
            {
                company_id: companyId,
                deal_id: quoteDealId ? Number(quoteDealId) : null,
                contact_id: quoteContactId ? Number(quoteContactId) : null,
                issue_date: quoteIssueDate,
                valid_until: quoteValidUntil || null,
                currency: defaultCurrency,
                tax_rate: Number(quoteTaxRate || 0),
                discount: Number(quoteDiscount || 0),
                notes: quoteNotes || null,
                line_items: quoteItems.map((li, idx) => ({
                    description: li.description,
                    quantity: Number(li.quantity || 1),
                    unit_price: Number(li.unit_price || 0),
                    position: idx + 1,
                })),
            },
            {
                onSuccess: () => onClose(),
                onFinish: () => setQuoteSubmitting(false),
            },
        );
    };

    // 3. Invoice State
    const [invProjectId, setInvProjectId] = useState('');
    const [invContactId, setInvContactId] = useState('');
    const [invIssueDate, setInvIssueDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [invDueDate, setInvDueDate] = useState(
        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    );
    const [invTaxRate, setInvTaxRate] = useState('0');
    const [invDiscount, setInvDiscount] = useState('0');
    const [invNotes, setInvNotes] = useState('');
    const [invItems, setInvItems] = useState<LineItem[]>([
        { description: '', quantity: 1, unit_price: 0 },
    ]);
    const [invSubmitting, setInvSubmitting] = useState(false);

    const handleInvoiceSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setInvSubmitting(true);
        router.post(
            '/invoices',
            {
                company_id: companyId,
                project_id: invProjectId ? Number(invProjectId) : null,
                contact_id: invContactId ? Number(invContactId) : null,
                issue_date: invIssueDate,
                due_date: invDueDate || null,
                currency: defaultCurrency,
                tax_rate: Number(invTaxRate || 0),
                discount: Number(invDiscount || 0),
                notes: invNotes || null,
                line_items: invItems.map((li, idx) => ({
                    description: li.description,
                    quantity: Number(li.quantity || 1),
                    unit_price: Number(li.unit_price || 0),
                    position: idx + 1,
                })),
            },
            {
                onSuccess: () => onClose(),
                onFinish: () => setInvSubmitting(false),
            },
        );
    };

    // 4. Project Form
    const projectForm = useForm({
        name: '',
        description: '',
        deal_id: '',
        owner_id: '',
        status: 'planning' as ProjectStatus,
        priority: 'medium' as PriorityLevel,
        budget: '0',
        start_date: new Date().toISOString().slice(0, 10),
        due_date: '',
    });

    const handleProjectSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        projectForm.transform((d) => ({
            company_id: companyId,
            name: d.name,
            description: d.description || null,
            deal_id: d.deal_id ? Number(d.deal_id) : null,
            owner_id: d.owner_id ? Number(d.owner_id) : null,
            status: d.status,
            priority: d.priority,
            budget: Number(d.budget || 0),
            start_date: d.start_date || null,
            due_date: d.due_date || null,
        }));
        projectForm.post('/projects', {
            preserveScroll: true,
            onSuccess: () => {
                projectForm.reset();
                onClose();
            },
        });
    };

    // 5. Expense Form
    const expenseForm = useForm({
        title: '',
        project_id: '',
        vendor: '',
        category: 'software' as ExpenseCategory,
        amount: '',
        currency: defaultCurrency,
        expense_date: new Date().toISOString().slice(0, 10),
        billable: true,
        notes: '',
    });

    const handleExpenseSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        expenseForm.transform((d) => ({
            company_id: companyId,
            project_id: d.project_id ? Number(d.project_id) : null,
            title: d.title,
            vendor: d.vendor || null,
            category: d.category,
            amount: Number(d.amount || 0),
            currency: d.currency || 'USD',
            expense_date: d.expense_date,
            billable: d.billable,
            notes: d.notes || null,
        }));
        expenseForm.post('/expenses', {
            preserveScroll: true,
            onSuccess: () => {
                expenseForm.reset();
                onClose();
            },
        });
    };

    // 6. Ticket Form
    const ticketForm = useForm({
        subject: '',
        contact_id: '',
        project_id: '',
        assignee_id: '',
        priority: 'medium' as PriorityLevel,
        category: 'support' as TicketCategory,
        description: '',
    });

    const handleTicketSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        ticketForm.transform((d) => ({
            company_id: companyId,
            contact_id: d.contact_id ? Number(d.contact_id) : null,
            project_id: d.project_id ? Number(d.project_id) : null,
            assignee_id: d.assignee_id ? Number(d.assignee_id) : null,
            subject: d.subject,
            priority: d.priority,
            category: d.category,
            description: d.description || null,
        }));
        ticketForm.post('/tickets', {
            preserveScroll: true,
            onSuccess: () => {
                ticketForm.reset();
                onClose();
            },
        });
    };

    // 7. Vault Form
    const vaultForm = useForm({
        title: '',
        username: '',
        secret: '',
        host_url: '',
        notes: '',
    });

    const handleVaultSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        vaultForm.post(`/companies/${companyId}/vault`, {
            preserveScroll: true,
            onSuccess: () => {
                vaultForm.reset();
                onClose();
            },
        });
    };

    return (
        <>
            {/* Add Contact */}
            <Modal
                open={activeModal === 'contact'}
                onClose={onClose}
                title="Add Contact"
                subtitle={`Create a stakeholder under ${companyName}`}
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="company-contact-form"
                            disabled={contactForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {contactForm.processing ? 'Saving...' : 'Create Contact'}
                        </button>
                    </>
                }
            >
                <form
                    id="company-contact-form"
                    onSubmit={handleContactSubmit}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Full Name *</label>
                            <input
                                type="text"
                                required
                                value={contactForm.data.name}
                                onChange={(e) => contactForm.setData('name', e.target.value)}
                                placeholder="e.g. Jordan Rivera"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Role / Title</label>
                            <input
                                type="text"
                                value={contactForm.data.role_title}
                                onChange={(e) =>
                                    contactForm.setData('role_title', e.target.value)
                                }
                                placeholder="e.g. VP of Engineering"
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Email</label>
                            <input
                                type="email"
                                value={contactForm.data.email}
                                onChange={(e) => contactForm.setData('email', e.target.value)}
                                placeholder="name@company.com"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Phone</label>
                            <input
                                type="text"
                                value={contactForm.data.phone}
                                onChange={(e) => contactForm.setData('phone', e.target.value)}
                                placeholder="+1-555-0100"
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Lead Status</label>
                            <select
                                value={contactForm.data.lead_status}
                                onChange={(e) =>
                                    contactForm.setData(
                                        'lead_status',
                                        e.target.value as LeadStatus,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="new">New</option>
                                <option value="contacted">Contacted</option>
                                <option value="qualified">Qualified</option>
                                <option value="customer">Customer</option>
                                <option value="churned">Churned</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Lead Score</label>
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={contactForm.data.lead_score}
                                onChange={(e) =>
                                    contactForm.setData('lead_score', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Owner</label>
                            <select
                                value={contactForm.data.owner_id}
                                onChange={(e) =>
                                    contactForm.setData('owner_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">Assign me</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Notes</label>
                        <textarea
                            rows={2}
                            value={contactForm.data.notes}
                            onChange={(e) => contactForm.setData('notes', e.target.value)}
                            className={textareaClass}
                        />
                    </div>
                </form>
            </Modal>

            {/* New Quote */}
            <Modal
                open={activeModal === 'quote'}
                onClose={onClose}
                title="New Quote"
                subtitle={`Create a proposal for ${companyName}`}
                maxWidth="2xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="company-quote-form"
                            disabled={quoteSubmitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {quoteSubmitting ? 'Creating...' : 'Create Quote'}
                        </button>
                    </>
                }
            >
                <form
                    id="company-quote-form"
                    onSubmit={handleQuoteSubmit}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Deal (optional)</label>
                            <select
                                value={quoteDealId}
                                onChange={(e) => setQuoteDealId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">No deal linked</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Contact</label>
                            <select
                                value={quoteContactId}
                                onChange={(e) => setQuoteContactId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Select contact</option>
                                {contacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div>
                            <label className={labelClass}>Issue Date</label>
                            <input
                                type="date"
                                required
                                value={quoteIssueDate}
                                onChange={(e) => setQuoteIssueDate(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Valid Until</label>
                            <input
                                type="date"
                                value={quoteValidUntil}
                                onChange={(e) => setQuoteValidUntil(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Tax Rate (%)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                value={quoteTaxRate}
                                onChange={(e) => setQuoteTaxRate(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Discount ($)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={quoteDiscount}
                                onChange={(e) => setQuoteDiscount(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Line Items</label>
                        <LineItemEditor
                            items={quoteItems}
                            onChange={setQuoteItems}
                            currency={defaultCurrency}
                            taxRate={quoteTaxRate}
                            discount={quoteDiscount}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Notes / Terms</label>
                        <textarea
                            rows={2}
                            value={quoteNotes}
                            onChange={(e) => setQuoteNotes(e.target.value)}
                            placeholder="Proposal scope, Net-30 terms..."
                            className={textareaClass}
                        />
                    </div>
                </form>
            </Modal>

            {/* New Invoice */}
            <Modal
                open={activeModal === 'invoice'}
                onClose={onClose}
                title="New Invoice"
                subtitle={`Bill ${companyName} with line items & terms`}
                maxWidth="2xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="company-invoice-form"
                            disabled={invSubmitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {invSubmitting ? 'Creating...' : 'Create Invoice'}
                        </button>
                    </>
                }
            >
                <form
                    id="company-invoice-form"
                    onSubmit={handleInvoiceSubmit}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Project (optional)</label>
                            <select
                                value={invProjectId}
                                onChange={(e) => setInvProjectId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">No project linked</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Contact</label>
                            <select
                                value={invContactId}
                                onChange={(e) => setInvContactId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Select contact</option>
                                {contacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div>
                            <label className={labelClass}>Issue Date</label>
                            <input
                                type="date"
                                required
                                value={invIssueDate}
                                onChange={(e) => setInvIssueDate(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Due Date</label>
                            <input
                                type="date"
                                value={invDueDate}
                                onChange={(e) => setInvDueDate(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Tax Rate (%)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                value={invTaxRate}
                                onChange={(e) => setInvTaxRate(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Discount ($)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={invDiscount}
                                onChange={(e) => setInvDiscount(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <LineItemEditor
                        items={invItems}
                        onChange={setInvItems}
                        currency={defaultCurrency}
                        taxRate={invTaxRate}
                        discount={invDiscount}
                    />
                    <div>
                        <label className={labelClass}>Notes / Payment Instructions</label>
                        <textarea
                            rows={2}
                            value={invNotes}
                            onChange={(e) => setInvNotes(e.target.value)}
                            placeholder="ACH instructions, Net-30 terms..."
                            className={textareaClass}
                        />
                    </div>
                </form>
            </Modal>

            {/* New Project */}
            <Modal
                open={activeModal === 'project'}
                onClose={onClose}
                title="New Project"
                subtitle={`Launch a delivery project for ${companyName}`}
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="company-project-form"
                            disabled={projectForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {projectForm.processing ? 'Creating...' : 'Create Project'}
                        </button>
                    </>
                }
            >
                <form
                    id="company-project-form"
                    onSubmit={handleProjectSubmit}
                    className="space-y-4"
                >
                    <div>
                        <label className={labelClass}>Project Name *</label>
                        <input
                            type="text"
                            required
                            value={projectForm.data.name}
                            onChange={(e) => projectForm.setData('name', e.target.value)}
                            placeholder="e.g. Q3 Enterprise Onboarding"
                            className={inputClass}
                        />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Linked Deal</label>
                            <select
                                value={projectForm.data.deal_id}
                                onChange={(e) => projectForm.setData('deal_id', e.target.value)}
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Project Owner</label>
                            <select
                                value={projectForm.data.owner_id}
                                onChange={(e) => projectForm.setData('owner_id', e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Assign me</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Status</label>
                            <select
                                value={projectForm.data.status}
                                onChange={(e) =>
                                    projectForm.setData(
                                        'status',
                                        e.target.value as ProjectStatus,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="planning">Planning</option>
                                <option value="active">Active</option>
                                <option value="on_hold">On Hold</option>
                                <option value="completed">Completed</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Priority</label>
                            <select
                                value={projectForm.data.priority}
                                onChange={(e) =>
                                    projectForm.setData(
                                        'priority',
                                        e.target.value as PriorityLevel,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Budget ($)</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={projectForm.data.budget}
                                onChange={(e) => projectForm.setData('budget', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Start Date</label>
                            <input
                                type="date"
                                value={projectForm.data.start_date}
                                onChange={(e) =>
                                    projectForm.setData('start_date', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Due Date</label>
                            <input
                                type="date"
                                value={projectForm.data.due_date}
                                onChange={(e) => projectForm.setData('due_date', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Description</label>
                        <textarea
                            rows={2}
                            value={projectForm.data.description}
                            onChange={(e) =>
                                projectForm.setData('description', e.target.value)
                            }
                            placeholder="Scope, goals, and deliverables..."
                            className={textareaClass}
                        />
                    </div>
                </form>
            </Modal>

            {/* Log Expense */}
            <Modal
                open={activeModal === 'expense'}
                onClose={onClose}
                title="Log Expense"
                subtitle={`Record an expense for ${companyName}`}
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="company-expense-form"
                            disabled={expenseForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {expenseForm.processing ? 'Saving...' : 'Log Expense'}
                        </button>
                    </>
                }
            >
                <form
                    id="company-expense-form"
                    onSubmit={handleExpenseSubmit}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Title *</label>
                            <input
                                type="text"
                                required
                                value={expenseForm.data.title}
                                onChange={(e) => expenseForm.setData('title', e.target.value)}
                                placeholder="e.g. Cloud Sandbox Provisioning"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Vendor</label>
                            <input
                                type="text"
                                value={expenseForm.data.vendor}
                                onChange={(e) => expenseForm.setData('vendor', e.target.value)}
                                placeholder="e.g. AWS, Figma, Airline"
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Category *</label>
                            <select
                                value={expenseForm.data.category}
                                onChange={(e) =>
                                    expenseForm.setData(
                                        'category',
                                        e.target.value as ExpenseCategory,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="software">Software</option>
                                <option value="travel">Travel</option>
                                <option value="contractor">Contractor</option>
                                <option value="hardware">Hardware</option>
                                <option value="marketing">Marketing</option>
                                <option value="other">Other</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Amount *</label>
                            <input
                                type="number"
                                required
                                step="0.01"
                                min="0.01"
                                value={expenseForm.data.amount}
                                onChange={(e) => expenseForm.setData('amount', e.target.value)}
                                placeholder="0.00"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Expense Date *</label>
                            <input
                                type="date"
                                required
                                value={expenseForm.data.expense_date}
                                onChange={(e) =>
                                    expenseForm.setData('expense_date', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Project (optional)</label>
                            <select
                                value={expenseForm.data.project_id}
                                onChange={(e) =>
                                    expenseForm.setData('project_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">Account-level expense</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex items-end pb-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={expenseForm.data.billable}
                                    onChange={(e) =>
                                        expenseForm.setData('billable', e.target.checked)
                                    }
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                Billable to customer
                            </label>
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Notes</label>
                        <textarea
                            rows={2}
                            value={expenseForm.data.notes}
                            onChange={(e) => expenseForm.setData('notes', e.target.value)}
                            className={textareaClass}
                        />
                    </div>
                </form>
            </Modal>

            {/* New Ticket */}
            <Modal
                open={activeModal === 'ticket'}
                onClose={onClose}
                title="New Support Ticket"
                subtitle={`Open a support request for ${companyName}`}
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="company-ticket-form"
                            disabled={ticketForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {ticketForm.processing ? 'Creating...' : 'Create Ticket'}
                        </button>
                    </>
                }
            >
                <form
                    id="company-ticket-form"
                    onSubmit={handleTicketSubmit}
                    className="space-y-4"
                >
                    <div>
                        <label className={labelClass}>Subject *</label>
                        <input
                            type="text"
                            required
                            value={ticketForm.data.subject}
                            onChange={(e) => ticketForm.setData('subject', e.target.value)}
                            placeholder="Brief summary of the request or issue"
                            className={inputClass}
                        />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Contact</label>
                            <select
                                value={ticketForm.data.contact_id}
                                onChange={(e) =>
                                    ticketForm.setData('contact_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {contacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Project</label>
                            <select
                                value={ticketForm.data.project_id}
                                onChange={(e) =>
                                    ticketForm.setData('project_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Assignee</label>
                            <select
                                value={ticketForm.data.assignee_id}
                                onChange={(e) =>
                                    ticketForm.setData('assignee_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Priority</label>
                            <select
                                value={ticketForm.data.priority}
                                onChange={(e) =>
                                    ticketForm.setData(
                                        'priority',
                                        e.target.value as PriorityLevel,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Category</label>
                            <select
                                value={ticketForm.data.category}
                                onChange={(e) =>
                                    ticketForm.setData(
                                        'category',
                                        e.target.value as TicketCategory,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="support">Support</option>
                                <option value="bug">Bug</option>
                                <option value="billing">Billing</option>
                                <option value="onboarding">Onboarding</option>
                                <option value="feature">Feature</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Description</label>
                        <textarea
                            rows={3}
                            value={ticketForm.data.description}
                            onChange={(e) =>
                                ticketForm.setData('description', e.target.value)
                            }
                            placeholder="Details, reproduction steps, or context..."
                            className={textareaClass}
                        />
                    </div>
                </form>
            </Modal>

            {/* Add Vault Entry */}
            <Modal
                open={activeModal === 'vault'}
                onClose={onClose}
                title="Add Vault Entry"
                subtitle={`Encrypted credentials & secrets for ${companyName}`}
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="company-vault-form"
                            disabled={vaultForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {vaultForm.processing ? 'Encrypting...' : 'Store Secret'}
                        </button>
                    </>
                }
            >
                <form
                    id="company-vault-form"
                    onSubmit={handleVaultSubmit}
                    className="space-y-4"
                >
                    <div>
                        <label className={labelClass}>Title *</label>
                        <input
                            type="text"
                            required
                            value={vaultForm.data.title}
                            onChange={(e) => vaultForm.setData('title', e.target.value)}
                            placeholder="e.g. Production SAML IdP Key"
                            className={inputClass}
                        />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Username / Client ID</label>
                            <input
                                type="text"
                                value={vaultForm.data.username}
                                onChange={(e) => vaultForm.setData('username', e.target.value)}
                                placeholder="e.g. sso-admin"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Host / Portal URL</label>
                            <input
                                type="text"
                                value={vaultForm.data.host_url}
                                onChange={(e) => vaultForm.setData('host_url', e.target.value)}
                                placeholder="https://..."
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Secret / Password / API Token *</label>
                        <input
                            type="password"
                            required
                            value={vaultForm.data.secret}
                            onChange={(e) => vaultForm.setData('secret', e.target.value)}
                            placeholder="Encrypted at rest via Laravel Crypt"
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Notes</label>
                        <textarea
                            rows={2}
                            value={vaultForm.data.notes}
                            onChange={(e) => vaultForm.setData('notes', e.target.value)}
                            placeholder="Rotation schedule or usage instructions..."
                            className={textareaClass}
                        />
                    </div>
                </form>
            </Modal>
        </>
    );
}
