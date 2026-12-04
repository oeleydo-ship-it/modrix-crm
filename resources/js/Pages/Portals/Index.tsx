import React, { useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import {
    Building2,
    Check,
    Copy,
    ExternalLink,
    Eye,
    Globe,
    Pencil,
    Plus,
    Power,
    RefreshCw,
    Search,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { Company, Contact, PageProps } from '@/types';
import type {
    ClientPortal,
    ClientPortalFilters,
    ClientPortalKpis,
} from '@/types/portals';

interface PortalsIndexProps {
    portals: ClientPortal[];
    kpis: ClientPortalKpis;
    companies: Array<Pick<Company, 'id' | 'name'>>;
    contacts: Array<Pick<Contact, 'id' | 'company_id' | 'name' | 'email'>>;
    filters?: ClientPortalFilters;
}

const STATUS_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'inactive', label: 'Inactive' },
];

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const textareaClass =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

function formatDateTime(raw: string | null | undefined): string {
    if (!raw) return 'Never';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

export default function PortalsIndex({
    portals = [],
    kpis = { total: 0, active: 0, totalViews: 0, companiesCovered: 0 },
    companies = [],
    contacts = [],
    filters = {},
}: PortalsIndexProps) {
    const { currentRole, currentOrg } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [copiedId, setCopiedId] = useState<number | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingPortal, setEditingPortal] = useState<ClientPortal | null>(null);
    const [deletingPortal, setDeletingPortal] = useState<ClientPortal | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const [name, setName] = useState('');
    const [companyId, setCompanyId] = useState('');
    const [contactId, setContactId] = useState('');
    const [welcomeMessage, setWelcomeMessage] = useState('');
    const [allowTicketCreation, setAllowTicketCreation] = useState(true);
    const [allowQuoteAcceptance, setAllowQuoteAcceptance] = useState(true);
    const [requirePassword, setRequirePassword] = useState(false);
    const [contactPassword, setContactPassword] = useState('');
    const [active, setActive] = useState(true);

    const filteredPortals = useMemo(() => {
        const q = search.trim().toLowerCase();
        return portals.filter((portal) => {
            if (statusFilter === 'active' && !portal.active) return false;
            if (statusFilter === 'inactive' && portal.active) return false;
            if (q) {
                const hay = [
                    portal.name,
                    portal.token,
                    portal.company?.name ?? '',
                    portal.contact?.name ?? '',
                    portal.contact?.email ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [portals, search, statusFilter]);

    const filteredContacts = useMemo(() => {
        if (!companyId) return contacts;
        return contacts.filter(
            (c) => !c.company_id || String(c.company_id) === companyId,
        );
    }, [contacts, companyId]);

    const openCreateModal = () => {
        setEditingPortal(null);
        setName('');
        const defaultCompany = companies[0]?.id ? String(companies[0].id) : '';
        setCompanyId(defaultCompany);
        setContactId('');
        setWelcomeMessage('');
        setAllowTicketCreation(true);
        setAllowQuoteAcceptance(true);
        setRequirePassword(false);
        setContactPassword('');
        setActive(true);
        setModalOpen(true);
    };

    const openEditModal = (portal: ClientPortal) => {
        setEditingPortal(portal);
        setName(portal.name);
        setCompanyId(String(portal.company_id));
        setContactId(portal.contact_id ? String(portal.contact_id) : '');
        setWelcomeMessage(portal.welcome_message ?? '');
        setAllowTicketCreation(Boolean(portal.allow_ticket_creation));
        setAllowQuoteAcceptance(Boolean(portal.allow_quote_acceptance));
        setRequirePassword(Boolean(portal.require_password));
        setContactPassword('');
        setActive(Boolean(portal.active));
        setModalOpen(true);
    };

    const handleCompanyChange = (nextCompanyId: string) => {
        setCompanyId(nextCompanyId);
        if (contactId) {
            const currentContact = contacts.find((c) => String(c.id) === contactId);
            if (
                currentContact &&
                currentContact.company_id &&
                String(currentContact.company_id) !== nextCompanyId
            ) {
                setContactId('');
            }
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const payload = {
            name,
            company_id: companyId ? Number(companyId) : null,
            contact_id: contactId ? Number(contactId) : null,
            welcome_message: welcomeMessage || null,
            allow_ticket_creation: allowTicketCreation,
            allow_quote_acceptance: allowQuoteAcceptance,
            require_password: requirePassword,
            contact_password: contactPassword.trim() || null,
            active,
        };

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                setModalOpen(false);
                setEditingPortal(null);
            },
            onFinish: () => setSubmitting(false),
        };

        if (editingPortal) {
            router.put(`/client-portals/${editingPortal.id}`, payload, options);
        } else {
            router.post('/client-portals', payload, options);
        }
    };

    const handleCopyLink = async (portal: ClientPortal) => {
        const shareUrl = `${window.location.origin}/portal/${portal.token}`;
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopiedId(portal.id);
            setTimeout(() => {
                setCopiedId((prev) => (prev === portal.id ? null : prev));
            }, 2000);
        } catch {
            // Fallback for non-clipboard contexts
            window.prompt('Copy client portal share link:', shareUrl);
        }
    };

    const handleToggle = (portal: ClientPortal) => {
        router.patch(
            `/client-portals/${portal.id}/toggle`,
            {},
            { preserveScroll: true },
        );
    };

    const handleRegenerateToken = (portal: ClientPortal) => {
        router.post(
            `/client-portals/${portal.id}/regenerate-token`,
            {},
            { preserveScroll: true },
        );
    };

    const handleDelete = () => {
        if (!deletingPortal) return;
        router.delete(`/client-portals/${deletingPortal.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingPortal(null),
        });
    };

    return (
        <AppLayout
            title="Client Portals"
            subtitle="Share branded self-service hubs for customer projects, quotes, invoices, contracts, and support tickets."
            headerIcon={<Globe className="h-5 w-5" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href={
                            currentOrg?.slug
                                ? `/portal/login?org=${currentOrg.slug}`
                                : '/portal/login'
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ExternalLink className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        Client Login Page
                    </a>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-4 w-4" />
                            New Client Portal
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-5 text-[14px]">
                {/* KPI Strip (17px numbers) */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Total Portals</span>
                            <Globe className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.total}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Active Portals</span>
                            <Power className="h-4 w-4 text-[#008060]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.active}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Total Portal Views</span>
                            <Eye className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.totalViews.toLocaleString()}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Companies Covered</span>
                            <Building2 className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.companiesCovered}
                        </div>
                    </div>
                </div>

                {/* Filter Toolbar */}
                <div className="polaris-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:max-w-xs">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search portals, companies, contacts..."
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        {STATUS_TABS.map((tab) => {
                            const selected = statusFilter === tab.key;
                            return (
                                <button
                                    key={tab.key || 'all'}
                                    type="button"
                                    onClick={() => setStatusFilter(tab.key)}
                                    className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                                        selected
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Portals Table */}
                <div className="polaris-card overflow-hidden">
                    {filteredPortals.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                <Globe className="h-5 w-5" />
                            </div>
                            <h3 className="mt-3 text-[15px] font-semibold text-[var(--crm-text)]">
                                No client portals found
                            </h3>
                            <p className="mt-1 max-w-md text-[14px] text-[var(--crm-text-muted)]">
                                Create a self-service portal for a customer company to share live project milestones, quotes, invoices, contracts, and support tickets.
                            </p>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={openCreateModal}
                                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <Plus className="h-4 w-4" />
                                    Create First Portal
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-3">Portal</th>
                                        <th className="px-4 py-3">Company & Contact</th>
                                        <th className="px-4 py-3">Self-Service</th>
                                        <th className="px-4 py-3">Engagement</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredPortals.map((portal) => (
                                        <tr
                                            key={portal.id}
                                            className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                        >
                                            <td className="px-4 py-3.5 align-top">
                                                <div className="font-semibold text-[var(--crm-text)]">
                                                    {portal.name}
                                                </div>
                                                <div className="mt-0.5 font-mono text-[12px] text-[var(--crm-text-muted)]">
                                                    /portal/{portal.token}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 align-top">
                                                <div className="font-medium text-[var(--crm-text)]">
                                                    {portal.company?.name ?? '—'}
                                                </div>
                                                <div className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                                    {portal.contact
                                                        ? `${portal.contact.name}${portal.contact.email ? ` • ${portal.contact.email}` : ''}`
                                                        : 'No primary contact'}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 align-top">
                                                <div className="flex flex-wrap gap-1.5">
                                                    <Badge
                                                        variant={
                                                            portal.allow_quote_acceptance
                                                                ? 'indigo'
                                                                : 'neutral'
                                                        }
                                                    >
                                                        {portal.allow_quote_acceptance
                                                            ? 'Quote Responses'
                                                            : 'Quotes Read-Only'}
                                                    </Badge>
                                                    <Badge
                                                        variant={
                                                            portal.allow_ticket_creation
                                                                ? 'sky'
                                                                : 'neutral'
                                                        }
                                                    >
                                                        {portal.allow_ticket_creation
                                                            ? 'Ticket Creation'
                                                            : 'Tickets Read-Only'}
                                                    </Badge>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 align-top">
                                                <div className="font-medium text-[var(--crm-text)]">
                                                    {portal.views_count.toLocaleString()} views
                                                </div>
                                                <div className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                                    Last: {formatDateTime(portal.last_accessed_at)}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 align-top">
                                                <Badge
                                                    variant={portal.active ? 'emerald' : 'neutral'}
                                                    dot
                                                >
                                                    {portal.active ? 'Active' : 'Inactive'}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3.5 text-right align-top">
                                                <div className="inline-flex items-center justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCopyLink(portal)}
                                                        title="Copy share link"
                                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        {copiedId === portal.id ? (
                                                            <>
                                                                <Check className="h-3.5 w-3.5 text-[#008060]" />
                                                                Copied
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Copy className="h-3.5 w-3.5" />
                                                                Copy Link
                                                            </>
                                                        )}
                                                    </button>

                                                    {portal.active && (
                                                        <a
                                                            href={`/portal/${portal.token}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            title="Open public portal"
                                                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                        >
                                                            <ExternalLink className="h-3.5 w-3.5" />
                                                        </a>
                                                    )}

                                                    {canMutate && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleToggle(portal)}
                                                                title={
                                                                    portal.active
                                                                        ? 'Deactivate portal'
                                                                        : 'Activate portal'
                                                                }
                                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            >
                                                                <Power className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleRegenerateToken(portal)
                                                                }
                                                                title="Regenerate share token"
                                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            >
                                                                <RefreshCw className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal(portal)}
                                                                title="Edit portal"
                                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingPortal(portal)
                                                                }
                                                                title="Delete portal"
                                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[#8E1F0B] transition hover:bg-[#FEE8EB]"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Create / Edit Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingPortal ? 'Edit Client Portal' : 'Create Client Portal'}
                subtitle="Configure the customer company hub, welcome message, and self-service permissions."
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="client-portal-form"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting
                                ? 'Saving...'
                                : editingPortal
                                  ? 'Save Changes'
                                  : 'Create Portal'}
                        </button>
                    </>
                }
            >
                <form id="client-portal-form" onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="portal-name" className={labelClass}>
                            Portal Name *
                        </label>
                        <input
                            id="portal-name"
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Vanguard Cloud Executive Hub"
                            className={inputClass}
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label htmlFor="portal-company" className={labelClass}>
                                Company *
                            </label>
                            <select
                                id="portal-company"
                                required
                                value={companyId}
                                onChange={(e) => handleCompanyChange(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Select company...</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="portal-contact" className={labelClass}>
                                Primary Contact
                            </label>
                            <select
                                id="portal-contact"
                                value={contactId}
                                onChange={(e) => setContactId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {filteredContacts.map((ct) => (
                                    <option key={ct.id} value={ct.id}>
                                        {ct.name}
                                        {ct.email ? ` (${ct.email})` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label htmlFor="portal-welcome" className={labelClass}>
                            Welcome Message
                        </label>
                        <textarea
                            id="portal-welcome"
                            rows={3}
                            value={welcomeMessage}
                            onChange={(e) => setWelcomeMessage(e.target.value)}
                            placeholder="Welcome to your dedicated customer hub. Review milestones, quotes, invoices, and open support tickets anytime."
                            className={textareaClass}
                        />
                    </div>

                    <div className="space-y-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5 text-[14px]">
                        <label className="flex cursor-pointer items-center gap-2.5">
                            <input
                                type="checkbox"
                                checked={allowQuoteAcceptance}
                                onChange={(e) => setAllowQuoteAcceptance(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            <span className="text-[var(--crm-text)]">
                                Allow customer to accept or decline quotes
                            </span>
                        </label>

                        <label className="flex cursor-pointer items-center gap-2.5">
                            <input
                                type="checkbox"
                                checked={allowTicketCreation}
                                onChange={(e) => setAllowTicketCreation(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            <span className="text-[var(--crm-text)]">
                                Allow customer to submit new support tickets
                            </span>
                        </label>

                        <label className="flex cursor-pointer items-center gap-2.5">
                            <input
                                type="checkbox"
                                checked={requirePassword}
                                onChange={(e) => setRequirePassword(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            <span className="text-[var(--crm-text)]">
                                Require client contact email &amp; password sign-in to access portal
                            </span>
                        </label>

                        {contactId && (
                            <div className="pt-1">
                                <label className={labelClass}>
                                    Set / Reset Primary Contact Portal Password (optional, min 6 chars)
                                </label>
                                <input
                                    type="password"
                                    minLength={6}
                                    value={contactPassword}
                                    onChange={(e) => setContactPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className={inputClass}
                                />
                            </div>
                        )}

                        <label className="flex cursor-pointer items-center gap-2.5">
                            <input
                                type="checkbox"
                                checked={active}
                                onChange={(e) => setActive(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            <span className="text-[var(--crm-text)]">
                                Portal link is active and publicly accessible
                            </span>
                        </label>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingPortal)}
                onClose={() => setDeletingPortal(null)}
                title="Delete Client Portal"
                subtitle="This immediately revokes the public share link for the customer."
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingPortal(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleDelete}
                            className="rounded-lg bg-[#8E1F0B] px-4 py-2 text-[13px] font-medium text-white transition hover:opacity-90"
                        >
                            Delete Portal
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text-muted)]">
                    Are you sure you want to delete{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {deletingPortal?.name}
                    </span>
                    ? Customers with this link will receive a 404 page.
                </p>
            </Modal>
        </AppLayout>
    );
}
