import React, { useEffect, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import {
    Building2,
    CheckCircle2,
    Edit2,
    Globe,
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
    const [deletingWs, setDeletingWs] = useState<SuperAdminWorkspace | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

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

            {/* Table */}
            <div className="polaris-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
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
                                        colSpan={5}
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
        </SuperAdminLayout>
    );
}
