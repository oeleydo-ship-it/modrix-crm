import React, { useEffect, useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowUpDown,
    Filter,
    FolderPlus,
    KeyRound,
    Pencil,
    PieChart,
    Plus,
    RotateCw,
    Search,
    Send,
    Settings,
    Table2,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import {
    Caret,
    ColumnHeader,
    EmptyList,
    ListMenu,
    ListTitle,
    groupButtonClass,
    roundButtonClass,
    useTimeAgo,
    type SortDir,
} from '@/Components/ListView';
import { RecordIcon } from '@/Components/RecordIcon';
import { useCreateFromLink } from '@/lib/createFromLink';
import CallDialerModal from '@/Components/CallDialerModal';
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
    per_page?: number;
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
        lead_status?: string;
        list_id?: string | number;
        company_id?: string;
        owner_id?: string;
        portal?: '' | 'active' | 'inactive';
        view?: ViewKey;
        sort?: ContactSortKey | '';
        dir?: string;
    };
}

const LEAD_STATUSES: Array<{ value: LeadStatus; label: string }> = [
    { value: 'new', label: 'New' },
    { value: 'contacted', label: 'Contacted' },
    { value: 'qualified', label: 'Qualified' },
    { value: 'customer', label: 'Customer' },
    { value: 'churned', label: 'Churned' },
];

type ContactSortKey = 'name' | 'company' | 'phone' | 'email' | 'owner';

const CONTACT_COLUMNS: Array<{ key: ContactSortKey; label: string }> = [
    { key: 'name', label: 'Name' },
    { key: 'company', label: 'Company Name' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'owner', label: 'Contact Owner Alias' },
];

const LIST_VIEWS = [
    { key: 'all', label: 'All Contacts' },
    { key: 'recent', label: 'Recently Viewed' },
    { key: 'mine', label: 'My Contacts' },
    { key: 'customers', label: 'Customers' },
    { key: 'new_this_month', label: 'New This Month' },
] as const;

type ViewKey = (typeof LIST_VIEWS)[number]['key'];

const PINNED_VIEW_KEY = 'modrix_contacts_pinned_view';

function readPinnedView(): ViewKey {
    if (typeof window === 'undefined') return 'all';
    const saved = window.localStorage.getItem(PINNED_VIEW_KEY);
    return LIST_VIEWS.find((item) => item.key === saved)?.key ?? 'all';
}

const filterClass =
    'h-8 rounded-lg border border-[var(--list-control)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]';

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

    const [search, setSearch] = useState(filters.search ?? '');
    const statusFilter = filters.lead_status ?? '';
    const listFilter = filters.list_id ? String(filters.list_id) : '';
    const ownerFilter = filters.owner_id ?? '';
    const portalFilter = filters.portal ?? '';
    const view = filters.view ?? 'all';
    const sort = filters.sort ?? '';
    const dir: SortDir = filters.dir === 'desc' ? 'desc' : 'asc';
    const isFiltered = Boolean(
        search || statusFilter || listFilter || ownerFilter || portalFilter || filters.company_id,
    );
    const [pinnedView, setPinnedView] = useState<ViewKey>(readPinnedView);
    const [showFilters, setShowFilters] = useState(false);
    const [showCharts, setShowCharts] = useState(false);
    const [showAllColumns, setShowAllColumns] = useState(false);
    const [startCampaign, setStartCampaign] = useState(false);
    const [notice, setNotice] = useState('');
    const updatedAgo = useTimeAgo(contacts);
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

    const applyFilters = (changes: Record<string, string>) => {
        const query: Record<string, string | undefined> = {
            search,
            lead_status: statusFilter,
            list_id: listFilter,
            owner_id: ownerFilter,
            portal: portalFilter,
            company_id: filters.company_id,
            view: view === 'all' ? '' : view,
            sort,
            dir: sort ? dir : '',
            ...changes,
        };
        if (query.view === 'all') query.view = '';
        setSelectedIds([]);
        router.get(
            '/contacts',
            Object.fromEntries(Object.entries(query).filter(([, value]) => value)),
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    useEffect(() => {
        if (search === (filters.search ?? '')) return;
        const timer = setTimeout(() => applyFilters({}), 250);
        return () => clearTimeout(timer);
        // Only typing starts a search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    useEffect(() => {
        if (window.location.search === '' && pinnedView !== 'all') applyFilters({ view: pinnedView });
        // Only when the page is first opened.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handlePinView = () => {
        window.localStorage.setItem(PINNED_VIEW_KEY, view);
        setPinnedView(view);
    };

    const handleSort = (key: ContactSortKey, nextDir: SortDir) => applyFilters({ sort: key, dir: nextDir });

    const handleClearFilters = () => {
        setSearch('');
        applyFilters({ search: '', lead_status: '', list_id: '', owner_id: '', portal: '', company_id: '' });
    };

    const withSelection = (action: () => void) => {
        if (selectedIds.length === 0) {
            setNotice('Select at least one contact first.');
            return;
        }
        setNotice('');
        action();
    };

    const handleEditSelected = () => {
        const selected = contactList.filter((contact) => selectedIds.includes(contact.id));
        if (selected.length !== 1) {
            setNotice('Select one contact to edit.');
            return;
        }
        setNotice('');
        openEditModal(selected[0]);
    };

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

    useCreateFromLink(openCreateModal, canMutate);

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
        const visibleIds = contactList.map((c) => c.id);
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
        const customers = contactList.filter(
            (c) => c.lead_status === 'customer',
        ).length;
        const qualified = contactList.filter(
            (c) => c.lead_status === 'qualified',
        ).length;
        const avgScore =
            contactList.length > 0
                ? Math.round(
                      contactList.reduce(
                          (acc, c) => acc + (c.lead_score ?? 0),
                          0,
                      ) / contactList.length,
                  )
                : 0;
        return { total, customers, qualified, avgScore };
    }, [pagination?.total, contactList]);

    const itemCount = pagination?.total ?? contactList.length;
    const firstRow = ((pagination?.current_page ?? 1) - 1) * (pagination?.per_page ?? 0) + 1;
    const sortLabel = CONTACT_COLUMNS.find((column) => column.key === sort)?.label;
    const listMeta = [
        `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`,
        sortLabel && `Sorted by ${sortLabel}`,
        `Updated ${updatedAgo}`,
    ]
        .filter(Boolean)
        .join(' • ');

    return (
        <AppLayout title="Contacts" fullBleed>
            <div className="crm-list-view flex flex-1 flex-col">
                <div className="flex flex-col gap-3 px-2 pb-3 pt-[31px] sm:px-4 lg:flex-row lg:items-start lg:justify-between">
                    <ListTitle
                        label="Contacts"
                        icon={<RecordIcon type="contact" />}
                        views={LIST_VIEWS.map((item) => ({
                            label: item.label,
                            active: item.key === view,
                            onSelect: () => applyFilters({ view: item.key }),
                        }))}
                        activeLabel={LIST_VIEWS.find((item) => item.key === view)?.label ?? 'All Contacts'}
                        pinned={pinnedView === view}
                        onPin={handlePinView}
                        meta={listMeta}
                    />

                    <div className="flex min-w-0 flex-col gap-[31px] lg:items-end">
                        <div className="flex max-w-full overflow-x-auto lg:overflow-visible">
                            {canMutate && (
                                <>
                                    <SplitActionImportButton
                                        entity="contacts"
                                        primaryLabel="New"
                                        onPrimaryClick={openCreateModal}
                                        renderTrigger={(openImport) => (
                                            <button type="button" onClick={openImport} className={groupButtonClass}>
                                                Import
                                            </button>
                                        )}
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            withSelection(() => {
                                                setStartCampaign(false);
                                                setGroupModalOpen(true);
                                            })
                                        }
                                        className={groupButtonClass}
                                    >
                                        Add to an Actionable List
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            withSelection(() => {
                                                setStartCampaign(true);
                                                setGroupModalOpen(true);
                                            })
                                        }
                                        className={groupButtonClass}
                                    >
                                        Add to Campaign
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => withSelection(() => setEmailModalOpen(true))}
                                        className={groupButtonClass}
                                    >
                                        Send Email
                                    </button>
                                    <button type="button" onClick={openCreateModal} className={groupButtonClass}>
                                        New
                                    </button>
                                </>
                            )}
                            <ListMenu
                                label="More actions"
                                wrapperClassName={canMutate ? '-ml-px' : ''}
                                items={[
                                    { label: 'Export', href: '/contacts/export.csv' },
                                    { label: 'View Leads', onSelect: () => router.visit('/leads') },
                                ]}
                                className={`inline-flex h-8 w-8 items-center justify-center border border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] hover:bg-[var(--list-hover)] ${
                                    canMutate ? 'rounded-r-full' : 'rounded-full'
                                }`}
                            >
                                <Caret size={12} />
                            </ListMenu>
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                            <div className="relative w-full sm:w-[240px]">
                                <Search
                                    className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--list-muted)]"
                                    strokeWidth={2.5}
                                />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    aria-label="Search this list"
                                    placeholder="Search this list..."
                                    className="h-8 w-full rounded-lg border border-[var(--list-control)] bg-[var(--crm-surface)] pl-8 pr-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--list-muted)] focus:border-[var(--list-link)] focus:outline-none focus:ring-1 focus:ring-[var(--list-link)]"
                                />
                            </div>
                            <ListMenu
                                label="List view controls"
                                items={[
                                    { label: 'Clear filters', onSelect: handleClearFilters },
                                    { label: 'Export', href: '/contacts/export.csv' },
                                ]}
                                className={`${roundButtonClass} w-11`}
                            >
                                <Settings className="h-4 w-4" strokeWidth={2.5} />
                                <Caret size={8} />
                            </ListMenu>
                            <ListMenu
                                label="Display as"
                                items={[
                                    {
                                        label: 'Main columns',
                                        active: !showAllColumns,
                                        onSelect: () => setShowAllColumns(false),
                                    },
                                    {
                                        label: 'All columns',
                                        active: showAllColumns,
                                        onSelect: () => setShowAllColumns(true),
                                    },
                                ]}
                                className={`${roundButtonClass} w-11`}
                            >
                                <Table2 className="h-4 w-4" strokeWidth={2.5} />
                                <Caret size={8} />
                            </ListMenu>
                            <button
                                type="button"
                                onClick={() => router.reload()}
                                aria-label="Refresh"
                                title="Refresh"
                                className={`${roundButtonClass} w-8`}
                            >
                                <RotateCw className="h-4 w-4" strokeWidth={2.5} />
                            </button>
                            <ListMenu
                                label="Sort"
                                items={CONTACT_COLUMNS.map((column) => ({
                                    label: column.label,
                                    active: column.key === sort,
                                    onSelect: () =>
                                        handleSort(column.key, column.key === sort && dir === 'asc' ? 'desc' : 'asc'),
                                }))}
                                className={`${roundButtonClass} ml-1 w-8`}
                            >
                                <ArrowUpDown className="h-4 w-4" strokeWidth={2.5} />
                            </ListMenu>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={handleEditSelected}
                                    aria-label="Edit selected contact"
                                    title="Edit selected contact"
                                    className={`${roundButtonClass} ml-1 w-8`}
                                >
                                    <Pencil className="h-3.5 w-3.5" fill="currentColor" />
                                </button>
                            )}
                            <div className="ml-1 flex">
                                <button
                                    type="button"
                                    onClick={() => setShowCharts((prev) => !prev)}
                                    aria-pressed={showCharts}
                                    aria-label="Show key numbers"
                                    title="Show key numbers"
                                    className={`${roundButtonClass} w-8 rounded-r-none ${showCharts ? '!bg-[var(--list-hover)]' : ''}`}
                                >
                                    <PieChart className="h-4 w-4" strokeWidth={2.5} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowFilters((prev) => !prev)}
                                    aria-pressed={showFilters}
                                    aria-label="Show filters"
                                    title="Show filters"
                                    className={`${roundButtonClass} -ml-px w-8 rounded-l-none ${showFilters ? '!bg-[var(--list-hover)]' : ''}`}
                                >
                                    <Filter className="h-4 w-4" fill="currentColor" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {notice && (
                    <p
                        role="status"
                        className="mx-2 mb-3 rounded-lg border border-[var(--list-line)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] sm:mx-4"
                    >
                        {notice}
                    </p>
                )}

                {showCharts && (
                    <dl className="mb-3 grid grid-cols-2 gap-4 rounded-lg border border-[var(--list-line)] bg-[var(--crm-surface)] px-4 py-3 sm:grid-cols-4">
                        {[
                            ['Contacts in this list', metrics.total],
                            ['Customers on this page', metrics.customers],
                            ['Qualified on this page', metrics.qualified],
                            ['Average score on this page', `${metrics.avgScore} / 100`],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-[13px] text-[var(--list-muted)]">{label}</dt>
                                <dd className="text-[20px] leading-7 text-[var(--list-ink)] tabular-nums">{value}</dd>
                            </div>
                        ))}
                    </dl>
                )}

                <div className="flex flex-1 flex-col overflow-hidden rounded-t-[4px] rounded-b-lg border border-[var(--list-line)]">
                    {showFilters && (
                        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--list-line)] bg-[var(--crm-surface)] p-3">
                            <select
                                value={statusFilter}
                                onChange={(e) => applyFilters({ lead_status: e.target.value })}
                                aria-label="Filter by status"
                                className={filterClass}
                            >
                                <option value="">All Statuses</option>
                                {LEAD_STATUSES.map((status) => (
                                    <option key={status.value} value={status.value}>
                                        {status.label}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={ownerFilter}
                                onChange={(e) => applyFilters({ owner_id: e.target.value })}
                                aria-label="Filter by owner"
                                className={filterClass}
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
                                onChange={(e) => applyFilters({ portal: e.target.value })}
                                aria-label="Filter by portal status"
                                className={filterClass}
                            >
                                <option value="">All Portal Status</option>
                                <option value="active">Portal Active</option>
                                <option value="inactive">No Portal Login</option>
                            </select>
                            <select
                                value={listFilter}
                                onChange={(e) => applyFilters({ list_id: e.target.value })}
                                aria-label="Filter by contact group or list"
                                className={filterClass}
                            >
                                <option value="">All Groups / Lists</option>
                                {contactLists.map((list) => (
                                    <option key={list.id} value={list.id}>
                                        {list.name} ({list.contacts_count ?? 0})
                                    </option>
                                ))}
                            </select>
                            {isFiltered && (
                                <button
                                    type="button"
                                    onClick={handleClearFilters}
                                    className="px-1 text-[13px] text-[var(--list-link)] hover:underline"
                                >
                                    Clear filters
                                </button>
                            )}
                        </div>
                    )}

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
                                    onClick={() => {
                                        setStartCampaign(false);
                                        setGroupModalOpen(true);
                                    }}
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

                    <div className="relative overflow-x-auto">
                        <table
                            className={`w-full table-fixed text-left text-[13px] text-[var(--crm-text)] ${
                                showAllColumns ? 'min-w-[1500px]' : 'min-w-[900px]'
                            }`}
                        >
                            <thead>
                                <tr className="border-b border-[var(--list-line)] text-[var(--list-muted)]">
                                    <th scope="col" className="h-8 w-[92px] p-0 pl-[68px]">
                                        {canMutate && (
                                            <input
                                                type="checkbox"
                                                checked={
                                                    contactList.length > 0 &&
                                                    contactList.every((c) => selectedIds.includes(c.id))
                                                }
                                                onChange={toggleSelectAllDisplayed}
                                                disabled={contactList.length === 0}
                                                aria-label="Select all contacts"
                                                className="block h-4 w-4"
                                            />
                                        )}
                                    </th>
                                    {CONTACT_COLUMNS.map((column) => (
                                        <ColumnHeader
                                            key={column.key}
                                            column={column}
                                            sort={sort}
                                            dir={dir}
                                            onSort={handleSort}
                                        />
                                    ))}
                                    {showAllColumns &&
                                        ['Title', 'Status', 'Score', 'Groups', 'Tags'].map((label) => (
                                            <th
                                                key={label}
                                                scope="col"
                                                className="h-8 truncate border-r border-[var(--list-line)] px-2 py-0 font-semibold"
                                            >
                                                {label}
                                            </th>
                                        ))}
                                    <th scope="col" className="w-[52px] p-0">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--list-line)] border-b border-[var(--list-line)]">
                                {contactList.map((contact, index) => (
                                    <tr
                                        key={contact.id}
                                        className="h-[38px] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-muted)] [&>td]:truncate [&>td]:px-2 [&>td]:py-0"
                                    >
                                        <td className="!px-0">
                                            <div className="flex items-center">
                                                <span className="w-[68px] pr-9 text-right text-[12px] text-[var(--list-muted)]">
                                                    {firstRow + index}
                                                </span>
                                                {canMutate && (
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedIds.includes(contact.id)}
                                                        onChange={() => toggleSelectContact(contact.id)}
                                                        aria-label={`Select ${contact.name}`}
                                                        className="block h-4 w-4"
                                                    />
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            <Link
                                                href={`/contacts/${contact.id}`}
                                                className="font-semibold text-[var(--list-link)] hover:underline"
                                            >
                                                {contact.name}
                                            </Link>
                                        </td>
                                        <td>
                                            {contact.company && (
                                                <Link
                                                    href={`/companies/${contact.company.id}`}
                                                    className="text-[var(--list-link)] hover:underline"
                                                >
                                                    {contact.company.name}
                                                </Link>
                                            )}
                                        </td>
                                        <td>{contact.phone}</td>
                                        <td>
                                            {contact.email && (
                                                <a
                                                    href={`mailto:${contact.email}`}
                                                    className="text-[var(--list-link)] hover:underline"
                                                >
                                                    {contact.email}
                                                </a>
                                            )}
                                        </td>
                                        <td>{contact.owner?.name}</td>
                                        {showAllColumns && (
                                            <>
                                                <td>{contact.role_title}</td>
                                                <td>
                                                    {LEAD_STATUSES.find((s) => s.value === contact.lead_status)?.label ??
                                                        contact.lead_status}
                                                </td>
                                                <td>{contact.lead_score ?? 0}</td>
                                                <td>{(contact.contact_lists ?? []).map((l) => l.name).join(', ')}</td>
                                                <td>{(contact.tags ?? []).join(', ')}</td>
                                            </>
                                        )}
                                        <td className="!px-0 text-center">
                                            <ListMenu
                                                label={`Actions for ${contact.name}`}
                                                items={[
                                                    {
                                                        label: 'View',
                                                        onSelect: () => router.visit(`/contacts/${contact.id}`),
                                                    },
                                                    ...(canMutate
                                                        ? [
                                                              { label: 'Edit', onSelect: () => openEditModal(contact) },
                                                              { label: 'Call', onSelect: () => setCallingContact(contact) },
                                                              ...(contact.lead_status === 'customer'
                                                                  ? [
                                                                        {
                                                                            label: 'Client Portal Login',
                                                                            onSelect: () => openPortalAccessModal(contact),
                                                                        },
                                                                    ]
                                                                  : []),
                                                              {
                                                                  label: 'Delete',
                                                                  danger: true,
                                                                  onSelect: () => setDeletingContact(contact),
                                                              },
                                                          ]
                                                        : []),
                                                ]}
                                                className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--list-control)] text-[var(--list-link)] hover:bg-[var(--list-hover)]"
                                            >
                                                <Caret size={8} />
                                            </ListMenu>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {contactList.length === 0 && (
                        <EmptyList
                            color="#D6A3EA"
                            title={
                                isFiltered
                                    ? 'No contacts match this list'
                                    : view === 'recent'
                                      ? 'No recently viewed contacts'
                                      : 'Keep your people in one place'
                            }
                            text={
                                isFiltered
                                    ? 'Clear the search and filters to see more contacts.'
                                    : view === 'recent'
                                      ? 'Contacts you open appear here, newest first.'
                                      : 'Contacts are the people you do business with. Add one, or import them from a file.'
                            }
                            action={
                                isFiltered
                                    ? { label: 'Clear filters', onClick: handleClearFilters }
                                    : view !== 'all'
                                      ? { label: 'Show All Contacts', onClick: () => applyFilters({ view: 'all' }) }
                                      : canMutate
                                        ? { label: 'Add a Contact', onClick: openCreateModal }
                                        : undefined
                            }
                        />
                    )}

                    {pagination && (pagination.last_page ?? 1) > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--list-line)] bg-[var(--crm-surface)] px-4 py-2 text-[12px] text-[var(--list-muted)]">
                            <span>
                                Page {pagination.current_page} of {pagination.last_page} ({pagination.total} contacts)
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                                {(pagination.links ?? []).map((link, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        disabled={!link.url}
                                        onClick={() =>
                                            link.url &&
                                            router.visit(link.url, { preserveState: true, preserveScroll: true })
                                        }
                                        className={`rounded-md border px-2.5 py-1 text-[12px] font-medium transition ${
                                            link.active
                                                ? 'border-[#0250D9] bg-[#0250D9] text-white'
                                                : 'border-[var(--list-line)] text-[var(--crm-text)] hover:bg-[var(--list-hover)] disabled:opacity-40'
                                        }`}
                                        dangerouslySetInnerHTML={{ __html: link.label }}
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
                onSuccess={() => {
                    setSelectedIds([]);
                    if (startCampaign) router.visit('/email-marketing/campaigns/create');
                }}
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
