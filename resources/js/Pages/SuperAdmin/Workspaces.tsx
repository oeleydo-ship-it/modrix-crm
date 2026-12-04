import React, { useEffect, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import {
    Building2,
    CheckCircle2,
    Edit2,
    Eye,
    Globe,
    Layers,
    LogIn,
    PauseCircle,
    PlayCircle,
    Plus,
    RotateCcw,
    Search,
    Sparkles,
    Trash2,
    Users,
} from 'lucide-react';
import SuperAdminLayout from '@/Layouts/SuperAdminLayout';
import Badge, { PlanBadge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { OrganizationPlan } from '@/types';
import type {
    SuperAdminWorkspace,
    SuperAdminWorkspacesProps,
} from '@/types/superadmin';

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]';

export default function SuperAdminWorkspaces({
    workspaces,
    filters = {},
    users = [],
    baseDomain = 'modrixcrm.io',
}: SuperAdminWorkspacesProps) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [planFilter, setPlanFilter] = useState(filters.plan ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');

    const [createOpen, setCreateOpen] = useState(false);
    const [editingWs, setEditingWs] = useState<SuperAdminWorkspace | null>(null);
    const [inspectingWs, setInspectingWs] = useState<SuperAdminWorkspace | null>(null);
    const [deletingWs, setDeletingWs] = useState<SuperAdminWorkspace | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkBusy, setBulkBusy] = useState(false);

    const createForm = useForm({
        name: '',
        owner_id: '',
        owner_email: '',
        plan: 'free' as OrganizationPlan,
        subdomain: '',
        seats_limit: '5',
        ai_credits_limit: '500',
    });

    const editForm = useForm({
        name: '',
        plan: 'free' as OrganizationPlan,
        seats_limit: '5',
        ai_credits_limit: '500',
        status: 'active',
        subdomain: '',
    });

    useEffect(() => {
        const timer = setTimeout(() => {
            const curSearch = filters.search ?? '';
            const curPlan = filters.plan ?? '';
            const curStatus = filters.status ?? '';
            if (
                search === curSearch &&
                planFilter === curPlan &&
                statusFilter === curStatus
            ) {
                return;
            }
            router.get(
                '/superadmin/workspaces',
                {
                    search: search || undefined,
                    plan: planFilter || undefined,
                    status: statusFilter || undefined,
                },
                { preserveState: true, replace: true },
            );
        }, 250);

        return () => clearTimeout(timer);
    }, [search, planFilter, statusFilter]);

    const openCreate = () => {
        createForm.reset();
        createForm.clearErrors();
        setCreateOpen(true);
    };

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        createForm.post('/superadmin/workspaces', {
            preserveScroll: true,
            onSuccess: () => {
                setCreateOpen(false);
                createForm.reset();
            },
        });
    };

    const openEdit = (ws: SuperAdminWorkspace) => {
        setEditingWs(ws);
        editForm.clearErrors();
        editForm.setData({
            name: ws.name,
            plan: ws.plan,
            seats_limit: String(ws.seats_limit ?? 5),
            ai_credits_limit: String(ws.ai_credits_limit ?? 500),
            status: ws.status ?? 'active',
            subdomain: ws.subdomain ?? '',
        });
    };

    const handleUpdate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingWs) return;
        editForm.patch(`/superadmin/workspaces/${editingWs.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setEditingWs(null);
            },
        });
    };

    const handleToggleStatus = (ws: SuperAdminWorkspace) => {
        setBusyId(ws.id);
        router.post(
            `/superadmin/workspaces/${ws.id}/toggle-status`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleResetAiCredits = (ws: SuperAdminWorkspace) => {
        setBusyId(ws.id);
        router.post(
            `/superadmin/workspaces/${ws.id}/reset-ai-credits`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleEnterWorkspace = (ws: SuperAdminWorkspace) => {
        setBusyId(ws.id);
        router.post(
            `/superadmin/workspaces/${ws.id}/switch`,
            {},
            {
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleSeedTemplates = (ws: SuperAdminWorkspace) => {
        setBusyId(ws.id);
        router.post(
            `/superadmin/workspaces/${ws.id}/seed-templates`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            },
        );
    };

    const toggleSelect = (id: number) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        );
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === rows.length && rows.length > 0) {
            setSelectedIds([]);
        } else {
            setSelectedIds(rows.map((r) => r.id));
        }
    };

    const handleBulkAction = (action: 'activate' | 'suspend' | 'reset_ai_credits') => {
        if (selectedIds.length === 0) return;
        setBulkBusy(true);
        router.post(
            '/superadmin/workspaces/bulk-action',
            { action, workspace_ids: selectedIds },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => setBulkBusy(false),
            },
        );
    };

    const handleDelete = () => {
        if (!deletingWs) return;
        setBusyId(deletingWs.id);
        router.delete(`/superadmin/workspaces/${deletingWs.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingWs(null),
            onFinish: () => setBusyId(null),
        });
    };

    const rows = workspaces?.data ?? [];

    return (
        <SuperAdminLayout
            title="Workspaces"
            subtitle="Provision, inspect, suspend, or impersonate multi-tenant CRM workspaces."
            headerIcon={<Building2 className="h-5 w-5" />}
            headerActions={
                <button
                    type="button"
                    onClick={openCreate}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                >
                    <Plus className="h-3.5 w-3.5" />
                    Create Workspace
                </button>
            }
        >
            {/* Filters Bar */}
            <div className="polaris-card mb-4 p-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                    <div className="relative md:col-span-2">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by workspace name, slug, subdomain, or custom domain..."
                            className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <select
                        value={planFilter}
                        onChange={(e) => setPlanFilter(e.target.value)}
                        className={inputClass}
                        aria-label="Filter by plan"
                    >
                        <option value="">All Plans</option>
                        <option value="free">Free</option>
                        <option value="pro">Pro</option>
                        <option value="enterprise">Enterprise</option>
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className={inputClass}
                        aria-label="Filter by status"
                    >
                        <option value="">All Statuses</option>
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                    </select>
                </div>
            </div>

            {/* Bulk Action Bar */}
            {selectedIds.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--crm-accent)]/30 bg-[var(--crm-accent)]/5 px-4 py-2.5 text-xs">
                    <span className="font-semibold text-[var(--crm-text)]">
                        {selectedIds.length} workspace{selectedIds.length === 1 ? '' : 's'} selected
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={() => handleBulkAction('activate')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                        >
                            <PlayCircle className="h-3.5 w-3.5" />
                            Activate
                        </button>
                        <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={() => handleBulkAction('suspend')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 font-medium text-rose-700 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                        >
                            <PauseCircle className="h-3.5 w-3.5" />
                            Suspend
                        </button>
                        <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={() => handleBulkAction('reset_ai_credits')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset AI Credits
                        </button>
                        <button
                            type="button"
                            onClick={() => setSelectedIds([])}
                            className="px-2 py-1 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                        >
                            Clear
                        </button>
                    </div>
                </div>
            )}

            {/* Table */}
            <div className="polaris-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                <th className="w-10 px-4 py-3">
                                    <input
                                        type="checkbox"
                                        checked={rows.length > 0 && selectedIds.length === rows.length}
                                        onChange={toggleSelectAll}
                                        className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                                    />
                                </th>
                                <th className="px-4 py-3">Workspace</th>
                                <th className="px-4 py-3">Plan &amp; Quotas</th>
                                <th className="px-4 py-3">Domain Routing</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--crm-border)]">
                            {rows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-12 text-center text-sm text-[var(--crm-text-muted)]"
                                    >
                                        No workspaces match your current filters.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((ws) => {
                                    const aiPct =
                                        ws.ai_credits_limit > 0
                                            ? Math.min(
                                                  100,
                                                  Math.round(
                                                      (ws.ai_credits_used /
                                                          ws.ai_credits_limit) *
                                                          100,
                                                  ),
                                              )
                                            : 0;
                                    const isBusy = busyId === ws.id;

                                    return (
                                        <tr
                                            key={ws.id}
                                            className="transition hover:bg-[var(--crm-surface-muted)]/40"
                                        >
                                            <td className="px-4 py-3.5">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.includes(ws.id)}
                                                    onChange={() => toggleSelect(ws.id)}
                                                    className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                                                />
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    {ws.logo_url ? (
                                                        <img
                                                            src={ws.logo_url}
                                                            alt={ws.name}
                                                            className="h-8 w-8 shrink-0 rounded-lg border border-[var(--crm-border)] object-contain bg-[var(--crm-surface)] p-0.5"
                                                        />
                                                    ) : (
                                                        <div
                                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                                                            style={{
                                                                backgroundColor:
                                                                    'var(--crm-accent)',
                                                            }}
                                                        >
                                                            {ws.name[0]?.toUpperCase() ??
                                                                'W'}
                                                        </div>
                                                    )}
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-[var(--crm-text)]">
                                                            {ws.name}
                                                        </div>
                                                        <div className="flex items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                                            <span>@{ws.slug}</span>
                                                            <span>·</span>
                                                            <span className="inline-flex items-center gap-1">
                                                                <Users className="h-3 w-3" />
                                                                {ws.users_count} /{' '}
                                                                {ws.seats_limit} seats
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5">
                                                <div className="flex items-center gap-2">
                                                    <PlanBadge plan={ws.plan} />
                                                    <span className="inline-flex items-center gap-1 text-[11px] tabular-nums text-[var(--crm-text-muted)]">
                                                        <Sparkles className="h-3 w-3 text-amber-500" />
                                                        {ws.ai_credits_used.toLocaleString()}
                                                        /{ws.ai_credits_limit.toLocaleString()}
                                                    </span>
                                                </div>
                                                <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                    <div
                                                        className="h-full rounded-full bg-[var(--crm-accent)]"
                                                        style={{ width: `${aiPct}%` }}
                                                    />
                                                </div>
                                                <div className="mt-1 text-[11px] tabular-nums text-[var(--crm-text-muted)]">
                                                    {(ws.contacts_count ?? 0).toLocaleString()} contacts ·{' '}
                                                    {(ws.deals_count ?? 0).toLocaleString()} deals ·{' '}
                                                    {(ws.projects_count ?? 0).toLocaleString()} projects
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5">
                                                <div className="space-y-1">
                                                    {ws.subdomain ? (
                                                        <div className="flex items-center gap-1 text-[11px] text-[var(--crm-text)]">
                                                            <Globe className="h-3 w-3 text-[var(--crm-accent)]" />
                                                            <code className="font-mono">
                                                                {ws.subdomain}.{baseDomain}
                                                            </code>
                                                        </div>
                                                    ) : (
                                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                            No subdomain
                                                        </span>
                                                    )}
                                                    {ws.custom_domain && (
                                                        <div className="flex items-center gap-1 text-[11px] text-[#0C5132] dark:text-emerald-400">
                                                            <CheckCircle2 className="h-3 w-3" />
                                                            <code className="font-mono">
                                                                {ws.custom_domain}
                                                            </code>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5">
                                                <Badge
                                                    variant={
                                                        ws.status === 'active'
                                                            ? 'emerald'
                                                            : 'rose'
                                                    }
                                                    dot
                                                >
                                                    {ws.status}
                                                </Badge>
                                            </td>

                                            <td className="px-4 py-3.5">
                                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => setInspectingWs(ws)}
                                                        title="Inspect Workspace Details"
                                                        className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                    >
                                                        <Eye className="h-3 w-3" />
                                                        Inspect
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            handleEnterWorkspace(ws)
                                                        }
                                                        title="Enter Workspace"
                                                        className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                    >
                                                        <LogIn className="h-3 w-3" />
                                                        Enter
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => openEdit(ws)}
                                                        title="Edit Workspace"
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-50"
                                                    >
                                                        <Edit2 className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            handleResetAiCredits(ws)
                                                        }
                                                        title="Reset AI Credits Used to 0"
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-50"
                                                    >
                                                        <RotateCcw className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            handleToggleStatus(ws)
                                                        }
                                                        title={
                                                            ws.status === 'active'
                                                                ? 'Suspend Workspace'
                                                                : 'Activate Workspace'
                                                        }
                                                        className={`rounded-md border border-[var(--crm-border)] p-1.5 transition disabled:opacity-50 ${
                                                            ws.status === 'active'
                                                                ? 'text-amber-600 hover:bg-[#FFF1D0] dark:text-amber-400 dark:hover:bg-amber-500/10'
                                                                : 'text-[#0C5132] hover:bg-[#CDFEE1] dark:text-emerald-400 dark:hover:bg-emerald-500/10'
                                                        }`}
                                                    >
                                                        {ws.status === 'active' ? (
                                                            <PauseCircle className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <PlayCircle className="h-3.5 w-3.5" />
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => setDeletingWs(ws)}
                                                        title="Delete Workspace"
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-[#8E1F0B] transition hover:bg-[#FEE8EB] dark:text-rose-400 dark:hover:bg-rose-500/10 disabled:opacity-50"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {workspaces?.links && workspaces.last_page > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--crm-border)] px-4 py-3 text-xs text-[var(--crm-text-muted)]">
                        <div>
                            Showing {workspaces.from ?? 0} to {workspaces.to ?? 0} of{' '}
                            {workspaces.total} workspaces
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                            {workspaces.links.map((link, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    disabled={!link.url || link.active}
                                    onClick={() =>
                                        link.url &&
                                        router.visit(link.url, { preserveState: true })
                                    }
                                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                                        link.active
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : link.url
                                              ? 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                              : 'cursor-not-allowed opacity-40'
                                    }`}
                                    dangerouslySetInnerHTML={{ __html: link.label }}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Create Workspace Modal */}
            <Modal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                title="Create Workspace"
                subtitle="Provision a new tenant organization and assign its owner."
                maxWidth="lg"
            >
                <form onSubmit={handleCreate} className="space-y-4">
                    <div>
                        <label className={labelClass}>Workspace Name</label>
                        <input
                            type="text"
                            required
                            value={createForm.data.name}
                            onChange={(e) => createForm.setData('name', e.target.value)}
                            placeholder="Acme Corp"
                            className={inputClass}
                        />
                        {createForm.errors.name && (
                            <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                {createForm.errors.name}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Owner (Existing User)</label>
                            <select
                                value={createForm.data.owner_id}
                                onChange={(e) =>
                                    createForm.setData('owner_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">Select user (or enter email)</option>
                                {users.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name} ({u.email})
                                    </option>
                                ))}
                            </select>
                            {createForm.errors.owner_id && (
                                <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                    {createForm.errors.owner_id}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className={labelClass}>
                                Or Owner Email (optional)
                            </label>
                            <input
                                type="email"
                                value={createForm.data.owner_email}
                                onChange={(e) =>
                                    createForm.setData('owner_email', e.target.value)
                                }
                                placeholder="owner@acme.com"
                                className={inputClass}
                            />
                            {createForm.errors.owner_email && (
                                <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                    {createForm.errors.owner_email}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Plan</label>
                            <select
                                value={createForm.data.plan}
                                onChange={(e) =>
                                    createForm.setData(
                                        'plan',
                                        e.target.value as OrganizationPlan,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="free">Free</option>
                                <option value="pro">Pro</option>
                                <option value="enterprise">Enterprise</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Seats Limit</label>
                            <input
                                type="number"
                                min={1}
                                value={createForm.data.seats_limit}
                                onChange={(e) =>
                                    createForm.setData('seats_limit', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>AI Credits Limit</label>
                            <input
                                type="number"
                                min={0}
                                value={createForm.data.ai_credits_limit}
                                onChange={(e) =>
                                    createForm.setData('ai_credits_limit', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelClass}>Subdomain (optional)</label>
                        <div className="flex items-center">
                            <input
                                type="text"
                                value={createForm.data.subdomain}
                                onChange={(e) =>
                                    createForm.setData('subdomain', e.target.value)
                                }
                                placeholder="acme"
                                className="h-10 flex-1 rounded-l-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            <span className="flex h-10 items-center rounded-r-lg border border-l-0 border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-3 text-xs text-[var(--crm-text-muted)]">
                                .{baseDomain}
                            </span>
                        </div>
                        {createForm.errors.subdomain && (
                            <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                {createForm.errors.subdomain}
                            </p>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setCreateOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={createForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {createForm.processing ? 'Creating...' : 'Create Workspace'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Edit Workspace Modal */}
            <Modal
                open={Boolean(editingWs)}
                onClose={() => setEditingWs(null)}
                title={editingWs ? `Edit ${editingWs.name}` : 'Edit Workspace'}
                subtitle="Update plan tier, seat/AI quotas, status, and subdomain."
                maxWidth="lg"
            >
                <form onSubmit={handleUpdate} className="space-y-4">
                    <div>
                        <label className={labelClass}>Workspace Name</label>
                        <input
                            type="text"
                            required
                            value={editForm.data.name}
                            onChange={(e) => editForm.setData('name', e.target.value)}
                            className={inputClass}
                        />
                        {editForm.errors.name && (
                            <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                {editForm.errors.name}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Plan</label>
                            <select
                                value={editForm.data.plan}
                                onChange={(e) =>
                                    editForm.setData(
                                        'plan',
                                        e.target.value as OrganizationPlan,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="free">Free</option>
                                <option value="pro">Pro</option>
                                <option value="enterprise">Enterprise</option>
                            </select>
                        </div>

                        <div>
                            <label className={labelClass}>Status</label>
                            <select
                                value={editForm.data.status}
                                onChange={(e) =>
                                    editForm.setData('status', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="active">Active</option>
                                <option value="suspended">Suspended</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Seats Limit</label>
                            <input
                                type="number"
                                min={1}
                                value={editForm.data.seats_limit}
                                onChange={(e) =>
                                    editForm.setData('seats_limit', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>AI Credits Limit</label>
                            <input
                                type="number"
                                min={0}
                                value={editForm.data.ai_credits_limit}
                                onChange={(e) =>
                                    editForm.setData('ai_credits_limit', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelClass}>Subdomain</label>
                        <div className="flex items-center">
                            <input
                                type="text"
                                value={editForm.data.subdomain}
                                onChange={(e) =>
                                    editForm.setData('subdomain', e.target.value)
                                }
                                placeholder="acme"
                                className="h-10 flex-1 rounded-l-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            <span className="flex h-10 items-center rounded-r-lg border border-l-0 border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-3 text-xs text-[var(--crm-text-muted)]">
                                .{baseDomain}
                            </span>
                        </div>
                        {editForm.errors.subdomain && (
                            <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                {editForm.errors.subdomain}
                            </p>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setEditingWs(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={editForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {editForm.processing ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingWs)}
                onClose={() => setDeletingWs(null)}
                title="Delete Workspace"
                subtitle="This permanently deletes the workspace and all tenant records."
                maxWidth="sm"
            >
                <div className="space-y-4">
                    <p className="text-xs leading-relaxed text-[var(--crm-text-muted)]">
                        Are you sure you want to delete{' '}
                        <strong className="text-[var(--crm-text)]">
                            {deletingWs?.name}
                        </strong>
                        ? This action cannot be undone.
                    </p>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setDeletingWs(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={busyId === deletingWs?.id}
                            onClick={handleDelete}
                            className="rounded-lg bg-[#D72C0D] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                            {busyId === deletingWs?.id ? 'Deleting...' : 'Delete Workspace'}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Workspace Inspector Modal */}
            <Modal
                open={Boolean(inspectingWs)}
                onClose={() => setInspectingWs(null)}
                title={inspectingWs?.name ?? 'Workspace Inspector'}
                subtitle={inspectingWs ? `@${inspectingWs.slug} · ID #${inspectingWs.id}` : ''}
                maxWidth="lg"
            >
                {inspectingWs && (
                    <div className="space-y-4 text-xs">
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                <div className="text-[11px] text-[var(--crm-text-muted)]">Plan &amp; Status</div>
                                <div className="mt-1 flex items-center gap-1.5">
                                    <PlanBadge plan={inspectingWs.plan} />
                                    <Badge variant={inspectingWs.status === 'active' ? 'emerald' : 'rose'} size="sm">
                                        {inspectingWs.status}
                                    </Badge>
                                </div>
                            </div>
                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                <div className="text-[11px] text-[var(--crm-text-muted)]">Seats</div>
                                <div className="mt-1 text-base font-semibold tabular-nums text-[var(--crm-text)]">
                                    {inspectingWs.users_count} / {inspectingWs.seats_limit}
                                </div>
                            </div>
                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                <div className="text-[11px] text-[var(--crm-text-muted)]">AI Credits</div>
                                <div className="mt-1 text-base font-semibold tabular-nums text-[var(--crm-text)]">
                                    {inspectingWs.ai_credits_used.toLocaleString()} / {inspectingWs.ai_credits_limit.toLocaleString()}
                                </div>
                            </div>
                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                <div className="text-[11px] text-[var(--crm-text-muted)]">CRM &amp; Delivery</div>
                                <div className="mt-1 font-medium tabular-nums text-[var(--crm-text)]">
                                    {inspectingWs.contacts_count ?? 0} contacts · {inspectingWs.deals_count ?? 0} deals ·{' '}
                                    {inspectingWs.projects_count ?? 0} projects · {inspectingWs.tickets_count ?? 0} tickets
                                </div>
                            </div>
                        </div>

                        {/* Members */}
                        <div>
                            <h4 className="mb-1.5 font-semibold text-[var(--crm-text)]">
                                Workspace Members ({inspectingWs.users?.length ?? inspectingWs.users_count})
                            </h4>
                            <div className="max-h-40 divide-y divide-[var(--crm-border)] overflow-y-auto rounded-lg border border-[var(--crm-border)]">
                                {(inspectingWs.users ?? []).length === 0 ? (
                                    <div className="px-3 py-4 text-center text-[var(--crm-text-muted)]">
                                        No members attached.
                                    </div>
                                ) : (
                                    (inspectingWs.users ?? []).map((member) => (
                                        <div key={member.id} className="flex items-center justify-between px-3 py-2">
                                            <div>
                                                <span className="font-medium text-[var(--crm-text)]">{member.name}</span>
                                                <span className="ml-2 text-[var(--crm-text-muted)]">{member.email}</span>
                                            </div>
                                            <Badge variant="neutral" size="sm">
                                                {member.pivot?.role ?? 'member'}
                                            </Badge>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* Domains */}
                        <div>
                            <h4 className="mb-1.5 font-semibold text-[var(--crm-text)]">
                                Domains ({inspectingWs.domains?.length ?? 0})
                            </h4>
                            {(inspectingWs.domains ?? []).length === 0 ? (
                                <div className="rounded-lg border border-[var(--crm-border)] px-3 py-3 text-[var(--crm-text-muted)]">
                                    No custom domains or subdomains configured.
                                </div>
                            ) : (
                                <div className="space-y-1.5">
                                    {(inspectingWs.domains ?? []).map((dom) => (
                                        <div
                                            key={dom.id}
                                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-2"
                                        >
                                            <code className="font-mono text-[var(--crm-text)]">{dom.domain}</code>
                                            <div className="flex items-center gap-1.5">
                                                <Badge variant={dom.status === 'active' ? 'emerald' : 'amber'} size="sm">
                                                    {dom.status}
                                                </Badge>
                                                <Badge variant={dom.ssl_status === 'active' ? 'emerald' : 'neutral'} size="sm">
                                                    SSL: {dom.ssl_status}
                                                </Badge>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Quick Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    disabled={busyId === inspectingWs.id}
                                    onClick={() => handleSeedTemplates(inspectingWs)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                >
                                    <Layers className="h-3.5 w-3.5" />
                                    Re-seed Starter Templates
                                </button>
                                <button
                                    type="button"
                                    disabled={busyId === inspectingWs.id}
                                    onClick={() => handleResetAiCredits(inspectingWs)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Reset AI Credits
                                </button>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={busyId === inspectingWs.id}
                                    onClick={() => handleEnterWorkspace(inspectingWs)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                >
                                    <LogIn className="h-3.5 w-3.5" />
                                    Enter Workspace
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>
        </SuperAdminLayout>
    );
}
