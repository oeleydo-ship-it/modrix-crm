import React, { useEffect, useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Building2,
    Download,
    Edit2,
    FolderPlus,
    KeyRound,
    Mail,
    Megaphone,
    Phone,
    Plus,
    Search,
    Send,
    Trash2,
    UserPlus,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import CallDialerModal from '@/Components/CallDialerModal';
import Badge, { LeadStatusBadge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import SplitActionImportButton from '@/Components/SplitActionImportButton';
import {
    AssignContactGroupModal,
    SendMarketingEmailModal,
    type EmailTemplateOption,
} from '@/Components/EmailMarketing/BulkMarketingModals';
import type { ContactListRecord } from '@/types/emailMarketing';
import type {
    Company,
    Contact,
    LeadStatus,
    PageProps,
    User,
} from '@/types';

interface PaginatedContacts {
    data: Contact[];
    current_page?: number;
    last_page?: number;
    total?: number;
    links?: Array<{ url: string | null; label: string; active: boolean }>;
}

interface ContactsIndexProps {
    contacts: Contact[] | PaginatedContacts;
    companies?: Company[];
    members?: User[];
    contactLists?: ContactListRecord[];
    emailTemplates?: EmailTemplateOption[];
    filters?: {
        search?: string;
        q?: string;
        lead_status?: string;
        list_id?: string | number;
    };
}

const LEAD_STATUSES: Array<{ value: LeadStatus; label: string }> = [
    { value: 'new', label: 'New' },
    { value: 'contacted', label: 'Contacted' },
    { value: 'qualified', label: 'Qualified' },
    { value: 'customer', label: 'Customer' },
    { value: 'churned', label: 'Churned' },
];

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function ContactsIndex({
    contacts,
    companies = [],
    members = [],
    contactLists = [],
    emailTemplates = [],
    filters = {},
}: ContactsIndexProps) {
    const { currentRole, moduleSetup } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const propertiesEnabled = moduleSetup?.modules?.properties !== false;

    const contactList: Contact[] = Array.isArray(contacts)
        ? contacts
        : (contacts?.data ?? []);
    const pagination = Array.isArray(contacts) ? null : contacts;

    const [search, setSearch] = useState(filters.search ?? filters.q ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.lead_status ?? '');
    const [listFilter, setListFilter] = useState(
        filters.list_id ? String(filters.list_id) : '',
    );
    const [ownerFilter, setOwnerFilter] = useState('');
    const [portalFilter, setPortalFilter] = useState<'' | 'active' | 'inactive'>('');
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [emailModalOpen, setEmailModalOpen] = useState(false);
    const [groupModalOpen, setGroupModalOpen] = useState(false);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingContact, setEditingContact] = useState<Contact | null>(null);
    const [deletingContact, setDeletingContact] = useState<Contact | null>(null);
    const [callingContact, setCallingContact] = useState<Contact | null>(null);

    // Quick Portal Password Setup modal state
    const [portalContact, setPortalContact] = useState<Contact | null>(null);
    const [portalEmail, setPortalEmail] = useState('');
    const [portalEnabled, setPortalEnabled] = useState(true);
    const [portalPassword, setPortalPassword] = useState('');
    const [requirePasswordOnPortal, setRequirePasswordOnPortal] = useState(true);
    const [portalSaving, setPortalSaving] = useState(false);
    const [portalError, setPortalError] = useState<string | null>(null);

    const form = useForm({
        name: '',
        email: '',
        phone: '',
        role_title: '',
        property_role: '',
        company_id: '',
        owner_id: '',
        lead_status: 'new' as LeadStatus,
        lead_score: '50',
        tags_text: '',
        notes: '',
        contact_list_ids: [] as number[],
        portal_enabled: false,
        portal_password: '',
    });

    useEffect(() => {
        const timer = setTimeout(() => {
            const curSearch = filters.search ?? filters.q ?? '';
            const curStatus = filters.lead_status ?? '';
            const curList = filters.list_id ? String(filters.list_id) : '';
            if (
                search === curSearch &&
                statusFilter === curStatus &&
                listFilter === curList
            ) {
                return;
            }

            router.get(
                '/contacts',
                {
                    search: search || undefined,
                    lead_status: statusFilter || undefined,
                    list_id: listFilter || undefined,
                },
                { preserveState: true, replace: true },
            );
        }, 250);
        return () => clearTimeout(timer);
    }, [search, statusFilter, listFilter]);

    const openCreateModal = () => {
        setEditingContact(null);
        form.setData({
            name: '',
            email: '',
            phone: '',
            role_title: '',
            property_role: '',
            company_id: '',
            owner_id: '',
            lead_status: 'new',
            lead_score: '50',
            tags_text: '',
            notes: '',
            contact_list_ids: [],
            portal_enabled: false,
            portal_password: '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const openEditModal = (contact: Contact) => {
        setEditingContact(contact);
        form.setData({
            name: contact.name ?? '',
            email: contact.email ?? '',
            phone: contact.phone ?? '',
            role_title: contact.role_title ?? '',
            property_role: contact.property_role ?? '',
            company_id: contact.company_id ? String(contact.company_id) : '',
            owner_id: contact.owner_id ? String(contact.owner_id) : '',
            lead_status: contact.lead_status ?? 'new',
            lead_score: String(contact.lead_score ?? 50),
            tags_text: (contact.tags ?? []).join(', '),
            notes: contact.notes ?? '',
            contact_list_ids: (contact.contact_lists ?? []).map((l) => l.id),
            portal_enabled: Boolean(contact.portal_enabled),
            portal_password: '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const openPortalAccessModal = (contact: Contact) => {
        setPortalContact(contact);
        setPortalEmail(contact.email ?? '');
        setPortalEnabled(Boolean(contact.portal_enabled ?? true));
        setPortalPassword('');
        setRequirePasswordOnPortal(true);
        setPortalError(null);
    };

    const handleSavePortalAccess = (e: React.FormEvent) => {
        e.preventDefault();
        if (!portalContact) return;
        setPortalSaving(true);
        setPortalError(null);
        router.post(
            `/contacts/${portalContact.id}/portal-access`,
            {
                email: portalEmail || portalContact.email || null,
                portal_enabled: portalEnabled,
                portal_password: portalPassword.trim() || null,
                require_password: requirePasswordOnPortal,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setPortalContact(null);
                    setPortalPassword('');
                },
                onError: (errs) => {
                    setPortalError(
                        errs.portal_password ||
                            errs.email ||
                            'Unable to save Client Portal password.',
                    );
                },
                onFinish: () => setPortalSaving(false),
            },
        );
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const tags = form.data.tags_text
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

        const payload = {
            name: form.data.name,
            email: form.data.email || null,
            phone: form.data.phone || null,
            role_title: form.data.role_title || null,
            property_role: propertiesEnabled ? form.data.property_role || null : undefined,
            company_id: form.data.company_id ? Number(form.data.company_id) : null,
            owner_id: form.data.owner_id ? Number(form.data.owner_id) : null,
            lead_status: form.data.lead_status,
            lead_score: Number(form.data.lead_score || 0),
            tags,
            notes: form.data.notes || null,
            contact_list_ids: form.data.contact_list_ids,
            portal_enabled: form.data.portal_enabled,
            portal_password: form.data.portal_password.trim() || null,
        };

        if (editingContact) {
            router.put(`/contacts/${editingContact.id}`, payload, {
                onSuccess: () => setModalOpen(false),
            });
        } else {
            router.post('/contacts', payload, {
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleDelete = () => {
        if (!deletingContact) return;
        router.delete(`/contacts/${deletingContact.id}`, {
            onSuccess: () => setDeletingContact(null),
        });
    };

    const displayedContacts = useMemo(() => {
        return contactList.filter((c) => {
            if (search) {
                const q = search.toLowerCase();
                const hit =
                    c.name.toLowerCase().includes(q) ||
                    (c.email ?? '').toLowerCase().includes(q) ||
                    (c.role_title ?? '').toLowerCase().includes(q) ||
                    (c.company?.name ?? '').toLowerCase().includes(q);
                if (!hit) return false;
            }
            if (statusFilter && c.lead_status !== statusFilter) return false;
            if (listFilter) {
                const lid = Number(listFilter);
                if (!(c.contact_lists ?? []).some((l) => l.id === lid)) {
                    return false;
                }
            }
            if (ownerFilter && String(c.owner_id ?? '') !== ownerFilter) {
                return false;
            }
            if (portalFilter === 'active' && !(c.portal_enabled && c.has_portal_password)) {
                return false;
            }
            if (portalFilter === 'inactive' && (c.portal_enabled && c.has_portal_password)) {
                return false;
            }
            return true;
        });
    }, [contactList, search, statusFilter, listFilter, ownerFilter, portalFilter]);

    const handleBulkContactAction = (
        action: 'assign_owner' | 'assign_company' | 'delete',
        extra: { owner_id?: number | null; company_id?: number | null } = {},
    ) => {
        if (selectedIds.length === 0) return;
        router.post(
            '/contacts/bulk-action',
            { ids: selectedIds, action, ...extra },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
            },
        );
    };

    const toggleSelectContact = (id: number) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        );
    };

    const toggleSelectAllDisplayed = () => {
        const visibleIds = displayedContacts.map((c) => c.id);
        const allSelected =
            visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
        if (allSelected) {
            setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
        } else {
            setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
        }
    };

    const selectedContactsPreview = useMemo(
        () =>
            contactList
                .filter((c) => selectedIds.includes(c.id))
                .map((c) => ({ id: c.id, name: c.name, email: c.email })),
        [contactList, selectedIds],
    );

    const metrics = useMemo(() => {
        const total = pagination?.total ?? contactList.length;
        const customers = displayedContacts.filter(
            (c) => c.lead_status === 'customer',
        ).length;
        const qualified = displayedContacts.filter(
            (c) => c.lead_status === 'qualified',
        ).length;
        const avgScore =
            displayedContacts.length > 0
                ? Math.round(
                      displayedContacts.reduce(
                          (acc, c) => acc + (c.lead_score ?? 0),
                          0,
                      ) / displayedContacts.length,
                  )
                : 0;
        return { total, customers, qualified, avgScore };
    }, [pagination?.total, contactList.length, displayedContacts]);

    return (
        <AppLayout
            title="All Contacts"
            subtitle="People, lead scores, lifecycle stages & customer intelligence"
            headerIcon={
                <Users className="h-4 w-4 text-white" />
            }
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center divide-x divide-[#747474] overflow-hidden rounded-full border border-[#747474] bg-white shadow-2xs">
                        {canMutate && (
                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                            >
                                New
                            </button>
                        )}
                        <Link
                            href="/import?entity=contacts"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                        >
                            Import
                        </Link>
                        <Link
                            href="/email-marketing"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                        >
                            Add to Campaign
                        </Link>
                        <Link
                            href="/leads"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                        >
                            Leads Pipeline
                        </Link>
                        <a
                            href="/contacts/export.csv"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                        >
                            Export CSV
                        </a>
                    </div>
                    {canMutate && (
                        <SplitActionImportButton
                            entity="contacts"
                            primaryLabel="Add Contact"
                            onPrimaryClick={openCreateModal}
                            heightClass="h-8"
                        />
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* Metric Summary Strip */}
                <div className="polaris-card grid grid-cols-2 divide-y divide-[var(--crm-border)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Total contacts
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                            {metrics.total}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Customers (page)
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[#0C5132] tabular-nums dark:text-emerald-400">
                            {metrics.customers}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Qualified leads
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                            {metrics.qualified}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Average lead score
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                            {metrics.avgScore} / 100
                        </div>
                    </div>
                </div>

                {/* Single Polaris Table Card */}
                <div className="polaris-card overflow-hidden">
                    {/* Compact Filter Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--crm-border)] px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setStatusFilter('')}
                                className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                                    statusFilter === ''
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                All
                            </button>
                            {LEAD_STATUSES.map((st) => (
                                <button
                                    key={st.value}
                                    type="button"
                                    onClick={() => setStatusFilter(st.value)}
                                    className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                                        statusFilter === st.value
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {st.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                value={ownerFilter}
                                onChange={(e) => setOwnerFilter(e.target.value)}
                                aria-label="Filter by owner"
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">All Owners</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>

                            <select
                                value={portalFilter}
                                onChange={(e) =>
                                    setPortalFilter(e.target.value as '' | 'active' | 'inactive')
                                }
                                aria-label="Filter by portal status"
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">All Portal Status</option>
                                <option value="active">Portal Active</option>
                                <option value="inactive">No Portal Login</option>
                            </select>

                            <select
                                value={listFilter}
                                onChange={(e) => setListFilter(e.target.value)}
                                aria-label="Filter by contact group or list"
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">All Groups / Lists</option>
                                {contactLists.map((list) => (
                                    <option key={list.id} value={list.id}>
                                        {list.name} ({list.contacts_count ?? 0})
                                    </option>
                                ))}
                            </select>

                            <div className="relative w-full min-w-[220px] sm:w-64">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search name, email, role, company..."
                                    className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>
                        </div>
                    </div>

                    {canMutate && selectedIds.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2">
                            <span className="text-[13px] font-medium text-[var(--crm-text)]">
                                {selectedIds.length} contact{selectedIds.length === 1 ? '' : 's'} selected
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    defaultValue=""
                                    onChange={(e) => {
                                        if (e.target.value) {
                                            handleBulkContactAction('assign_owner', {
                                                owner_id: Number(e.target.value),
                                            });
                                            e.target.value = '';
                                        }
                                    }}
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] text-[var(--crm-text)]"
                                >
                                    <option value="">Assign Owner...</option>
                                    {members.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    defaultValue=""
                                    onChange={(e) => {
                                        if (e.target.value) {
                                            handleBulkContactAction('assign_company', {
                                                company_id: Number(e.target.value),
                                            });
                                            e.target.value = '';
                                        }
                                    }}
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] text-[var(--crm-text)]"
                                >
                                    <option value="">Link Company...</option>
                                    {companies.map((co) => (
                                        <option key={co.id} value={co.id}>
                                            {co.name}
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => setGroupModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <FolderPlus className="h-3.5 w-3.5" />
                                    Add to Group / List
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEmailModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95"
                                >
                                    <Send className="h-3.5 w-3.5" />
                                    Send Marketing Email
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleBulkContactAction('delete')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[12px] font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSelectedIds([])}
                                    className="text-[12px] text-[var(--crm-text-muted)] hover:underline"
                                >
                                    Clear
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Table */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-[14px]">
                            <thead>
                                <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    {canMutate && (
                                        <th className="w-10 px-3 py-2.5 pl-4">
                                            <input
                                                type="checkbox"
                                                checked={
                                                    displayedContacts.length > 0 &&
                                                    displayedContacts.every((c) =>
                                                        selectedIds.includes(c.id),
                                                    )
                                                }
                                                onChange={toggleSelectAllDisplayed}
                                                aria-label="Select all contacts"
                                            />
                                        </th>
                                    )}
                                    <th className="px-3 py-2.5 font-medium">Contact</th>
                                    <th className="px-3 py-2.5 font-medium">Company</th>
                                    <th className="px-3 py-2.5 font-medium">Status</th>
                                    <th className="px-3 py-2.5 font-medium">Lead score</th>
                                    <th className="px-3 py-2.5 font-medium">Tags & Groups</th>
                                    <th className="px-3 py-2.5 font-medium">Owner</th>
                                    {canMutate && (
                                        <th className="px-3 py-2.5 pr-4 text-right font-medium">
                                            Actions
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)]">
                                {displayedContacts.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={canMutate ? 8 : 6}
                                            className="px-4 py-10 text-center text-[14px] text-[var(--crm-text-muted)]"
                                        >
                                            No contacts match your filters.
                                        </td>
                                    </tr>
                                ) : (
                                    displayedContacts.map((contact) => {
                                        const score = Math.max(
                                            0,
                                            Math.min(100, contact.lead_score ?? 0),
                                        );
                                        const scoreColor =
                                            score >= 75
                                                ? 'bg-[#008060] dark:bg-emerald-500'
                                                : score >= 45
                                                  ? 'bg-[#D97706] dark:bg-amber-500'
                                                  : 'bg-[#D72C0D] dark:bg-rose-500';
                                        return (
                                            <tr
                                                key={contact.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                {canMutate && (
                                                    <td className="px-3 py-2.5 pl-4">
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedIds.includes(contact.id)}
                                                            onChange={() => toggleSelectContact(contact.id)}
                                                            aria-label={`Select ${contact.name}`}
                                                        />
                                                    </td>
                                                )}
                                                <td className="px-3 py-2.5">
                                                    <Link
                                                        href={`/contacts/${contact.id}`}
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {contact.name}
                                                    </Link>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[12px] text-[var(--crm-text-muted)]">
                                                        {contact.role_title && (
                                                            <span>{contact.role_title}</span>
                                                        )}
                                                        {contact.email && (
                                                            <span className="inline-flex items-center gap-1">
                                                                <Mail className="h-3 w-3" />
                                                                {contact.email}
                                                            </span>
                                                        )}
                                                        {contact.phone && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setCallingContact(contact)}
                                                                className="inline-flex items-center gap-1 hover:text-emerald-600 hover:underline"
                                                                title={`Call ${contact.phone}`}
                                                            >
                                                                <Phone className="h-3 w-3 text-emerald-600" />
                                                                {contact.phone}
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-[13px]">
                                                    {contact.company ? (
                                                        <Link
                                                            href={`/companies/${contact.company.id}`}
                                                            className="inline-flex items-center gap-1.5 text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                        >
                                                            <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                            {contact.company.name}
                                                        </Link>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            —
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <LeadStatusBadge
                                                        status={contact.lead_status}
                                                    />
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div className="flex w-24 items-center gap-2">
                                                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                            <div
                                                                className={`h-full rounded-full ${scoreColor}`}
                                                                style={{
                                                                    width: `${score}%`,
                                                                }}
                                                            />
                                                        </div>
                                                        <span className="w-6 text-right text-[13px] font-semibold text-[var(--crm-text)] tabular-nums">
                                                            {score}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div className="flex flex-wrap gap-1">
                                                        {(contact.contact_lists ?? []).map((list) => (
                                                            <span
                                                                key={`list-${list.id}`}
                                                                className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                                            >
                                                                <span
                                                                    className="h-1.5 w-1.5 rounded-full"
                                                                    style={{
                                                                        backgroundColor:
                                                                            list.color || '#008060',
                                                                    }}
                                                                />
                                                                {list.name}
                                                            </span>
                                                        ))}
                                                        {(contact.tags ?? []).slice(0, 3).map((tag) => (
                                                            <Badge key={tag} variant="neutral">
                                                                {tag}
                                                            </Badge>
                                                        ))}
                                                        {(contact.tags ?? []).length === 0 &&
                                                            (contact.contact_lists ?? []).length === 0 && (
                                                                <span className="text-[13px] text-[var(--crm-text-muted)]">
                                                                    —
                                                                </span>
                                                            )}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-[13px] text-[var(--crm-text-muted)]">
                                                    {contact.owner?.name ?? '—'}
                                                </td>
                                                {canMutate && (
                                                    <td className="px-3 py-2.5 pr-4 text-right">
                                                        <div className="inline-flex items-center gap-1">
                                                            {!contact.is_lead &&
                                                                contact.lead_status ===
                                                                    'customer' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            openPortalAccessModal(
                                                                                contact,
                                                                            )
                                                                        }
                                                                        className={`rounded-lg p-1.5 transition hover:bg-[var(--crm-surface-muted)] ${
                                                                            contact.portal_enabled &&
                                                                            contact.has_portal_password
                                                                                ? 'text-[#008060] dark:text-emerald-400'
                                                                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                                        }`}
                                                                        title={
                                                                            contact.portal_enabled &&
                                                                            contact.has_portal_password
                                                                                ? 'Client Portal Login Active — Manage Password'
                                                                                : 'Set Client Portal Password'
                                                                        }
                                                                    >
                                                                        <KeyRound className="h-3.5 w-3.5" />
                                                                    </button>
                                                                )}
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setCallingContact(
                                                                        contact,
                                                                    )
                                                                }
                                                                className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-500/10"
                                                                title={
                                                                    contact.phone
                                                                        ? `Call ${contact.phone}`
                                                                        : 'Call / Log Call'
                                                                }
                                                            >
                                                                <Phone className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditModal(contact)
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                title="Edit contact"
                                                            >
                                                                <Edit2 className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingContact(contact)
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                                title="Delete contact"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {pagination?.links &&
                        pagination.last_page &&
                        pagination.last_page > 1 && (
                            <div className="flex items-center justify-between border-t border-[var(--crm-border)] px-4 py-2.5">
                                <span className="text-[12px] text-[var(--crm-text-muted)]">
                                    Page {pagination.current_page} of{' '}
                                    {pagination.last_page}
                                </span>
                                <div className="flex items-center gap-1">
                                    {pagination.links.map((link, idx) => (
                                        <button
                                            key={idx}
                                            type="button"
                                            disabled={!link.url}
                                            onClick={() =>
                                                link.url &&
                                                router.visit(link.url, {
                                                    preserveState: true,
                                                })
                                            }
                                            className={`rounded-lg px-2.5 py-1 text-[12px] transition ${
                                                link.active
                                                    ? 'bg-[var(--crm-primary)] font-semibold text-[var(--crm-primary-fg)]'
                                                    : link.url
                                                      ? 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                                      : 'cursor-not-allowed text-[var(--crm-text-muted)] opacity-45'
                                            }`}
                                            dangerouslySetInnerHTML={{
                                                __html: link.label,
                                            }}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                </div>
            </div>

            {/* Create / Edit Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingContact ? 'Edit Contact' : 'New Contact'}
                maxWidth="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="text-right text-[11px] text-[#444444]">
                        <span className="text-[#BA0517]">*</span> = Required Information
                    </div>

                    <div className="rounded bg-[#F3F3F3] px-3 py-1.5 text-[14px] font-normal text-[#181818]">
                        About
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Full Name *</label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Role / Title</label>
                            <input
                                type="text"
                                value={form.data.role_title}
                                onChange={(e) =>
                                    form.setData('role_title', e.target.value)
                                }
                                placeholder="VP of Engineering"
                                className={inputClass}
                            />
                        </div>
                        {propertiesEnabled && (
                            <div>
                                <label className={labelClass}>Property Role</label>
                                <select
                                    value={form.data.property_role}
                                    onChange={(e) =>
                                        form.setData('property_role', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="">None</option>
                                    <option value="tenant">Tenant</option>
                                    <option value="landlord">Landlord / Owner</option>
                                    <option value="buyer">Buyer</option>
                                    <option value="seller">Seller</option>
                                    <option value="broker">Broker / Agent</option>
                                    <option value="vendor">Vendor / Maintenance</option>
                                    <option value="investor">Investor</option>
                                </select>
                            </div>
                        )}
                    </div>

                    <div className="rounded bg-[#F3F3F3] px-3 py-1.5 text-[14px] font-normal text-[#181818]">
                        Get in Touch
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Email</label>
                            <input
                                type="email"
                                value={form.data.email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Phone</label>
                            <input
                                type="text"
                                value={form.data.phone}
                                onChange={(e) => form.setData('phone', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Company</label>
                            <select
                                value={form.data.company_id}
                                onChange={(e) =>
                                    form.setData('company_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {companies.map((co) => (
                                    <option key={co.id} value={co.id}>
                                        {co.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Owner</label>
                            <select
                                value={form.data.owner_id}
                                onChange={(e) =>
                                    form.setData('owner_id', e.target.value)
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
                            <label className={labelClass}>Lead Status</label>
                            <select
                                value={form.data.lead_status}
                                onChange={(e) =>
                                    form.setData(
                                        'lead_status',
                                        e.target.value as LeadStatus,
                                    )
                                }
                                className={inputClass}
                            >
                                {LEAD_STATUSES.map((st) => (
                                    <option key={st.value} value={st.value}>
                                        {st.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Lead Score (0–100)</label>
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={form.data.lead_score}
                                onChange={(e) =>
                                    form.setData('lead_score', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelClass}>
                            Tags (comma separated)
                        </label>
                        <input
                            type="text"
                            value={form.data.tags_text}
                            onChange={(e) =>
                                form.setData('tags_text', e.target.value)
                            }
                            placeholder="enterprise, champion, decision-maker"
                            className={inputClass}
                        />
                    </div>

                    {contactLists.length > 0 && (
                        <div>
                            <label className={labelClass}>
                                Contact Groups / Marketing Lists
                            </label>
                            <div className="flex flex-wrap gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-2.5">
                                {contactLists.map((list) => {
                                    const checked = form.data.contact_list_ids.includes(
                                        list.id,
                                    );
                                    return (
                                        <label
                                            key={list.id}
                                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition ${
                                                checked
                                                    ? 'border-[var(--crm-accent)] bg-[var(--crm-surface)] text-[var(--crm-text)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)]/60 text-[var(--crm-text-muted)]'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() =>
                                                    form.setData(
                                                        'contact_list_ids',
                                                        checked
                                                            ? form.data.contact_list_ids.filter(
                                                                  (id) => id !== list.id,
                                                              )
                                                            : [
                                                                  ...form.data.contact_list_ids,
                                                                  list.id,
                                                              ],
                                                    )
                                                }
                                                className="sr-only"
                                            />
                                            <span
                                                className="h-2 w-2 rounded-full"
                                                style={{
                                                    backgroundColor:
                                                        list.color || '#008060',
                                                }}
                                            />
                                            {list.name}
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div>
                        <label className={labelClass}>Notes</label>
                        <textarea
                            rows={3}
                            value={form.data.notes}
                            onChange={(e) => form.setData('notes', e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    {/* Client Portal Login & Password Setup (Customers only) */}
                    {form.data.lead_status === 'customer' && !editingContact?.is_lead && (
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                <KeyRound className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                Client Portal Login &amp; Password
                            </span>
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={form.data.portal_enabled}
                                    onChange={(e) =>
                                        form.setData(
                                            'portal_enabled',
                                            e.target.checked,
                                        )
                                    }
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                Enable Portal Login
                            </label>
                        </div>

                        <div>
                            <label className={labelClass}>
                                {editingContact?.has_portal_password
                                    ? 'New Portal Password (leave blank to keep existing)'
                                    : 'Set Client Portal Password (min 6 characters)'}
                            </label>
                            <input
                                type="password"
                                minLength={6}
                                value={form.data.portal_password}
                                onChange={(e) => {
                                    form.setData('portal_password', e.target.value);
                                    if (e.target.value.trim()) {
                                        form.setData('portal_enabled', true);
                                    }
                                }}
                                placeholder="••••••••"
                                className={inputClass}
                            />
                        </div>
                    </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {editingContact ? 'Save Changes' : 'Create Contact'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Quick Client Portal Password Setup Modal */}
            <Modal
                open={Boolean(portalContact)}
                onClose={() => setPortalContact(null)}
                title={
                    portalContact
                        ? `Client Portal Access — ${portalContact.name}`
                        : 'Client Portal Access'
                }
                subtitle="Set a password so this contact can sign in at /portal/login."
                maxWidth="md"
            >
                <form onSubmit={handleSavePortalAccess} className="space-y-4">
                    {portalError && (
                        <div className="rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 py-2 text-[13px] text-[#8E1F0B]">
                            {portalError}
                        </div>
                    )}

                    <div>
                        <label className={labelClass}>Client Login Email *</label>
                        <input
                            type="email"
                            required
                            value={portalEmail}
                            onChange={(e) => setPortalEmail(e.target.value)}
                            placeholder="client@company.com"
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className={labelClass}>
                            {portalContact?.has_portal_password
                                ? 'New Portal Password (leave blank to keep existing)'
                                : 'Portal Password (min 6 characters) *'}
                        </label>
                        <input
                            type="password"
                            required={
                                portalEnabled && !portalContact?.has_portal_password
                            }
                            minLength={6}
                            value={portalPassword}
                            onChange={(e) => setPortalPassword(e.target.value)}
                            placeholder="••••••••"
                            className={inputClass}
                        />
                    </div>

                    <div className="space-y-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={portalEnabled}
                                onChange={(e) => setPortalEnabled(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            <span>Enable Client Portal login for this contact</span>
                        </label>

                        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={requirePasswordOnPortal}
                                onChange={(e) =>
                                    setRequirePasswordOnPortal(e.target.checked)
                                }
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            <span>
                                Require password sign-in when opening the company portal URL
                            </span>
                        </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setPortalContact(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={portalSaving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <KeyRound className="h-3.5 w-3.5" />
                            {portalSaving ? 'Saving...' : 'Save Portal Password'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Modal */}
            <Modal
                open={Boolean(deletingContact)}
                onClose={() => setDeletingContact(null)}
                title="Delete Contact"
                maxWidth="sm"
            >
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Delete{' '}
                    <strong className="text-[var(--crm-text)]">
                        {deletingContact?.name}
                    </strong>
                    ? This action cannot be undone.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setDeletingContact(null)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleDelete}
                        className="rounded-lg bg-[#D72C0D] px-4 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                    >
                        Delete
                    </button>
                </div>
            </Modal>
            <SendMarketingEmailModal
                open={emailModalOpen}
                onClose={() => setEmailModalOpen(false)}
                selectedIds={selectedIds}
                selectedPreview={selectedContactsPreview}
                contactLists={contactLists}
                emailTemplates={emailTemplates}
                defaultListId={listFilter ? Number(listFilter) : ''}
                entityLabel="contacts"
                onSuccess={() => setSelectedIds([])}
            />

            <AssignContactGroupModal
                open={groupModalOpen}
                onClose={() => setGroupModalOpen(false)}
                selectedIds={selectedIds}
                contactLists={contactLists}
                defaultAudienceType="contacts"
                onSuccess={() => setSelectedIds([])}
            />

            <CallDialerModal
                open={Boolean(callingContact)}
                onClose={() => setCallingContact(null)}
                contactId={callingContact?.id ?? 0}
                contactName={callingContact?.name ?? ''}
                contactPhone={callingContact?.phone}
            />
        </AppLayout>
    );
}
