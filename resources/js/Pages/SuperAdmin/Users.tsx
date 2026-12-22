import React, { useEffect, useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import {
    Building2,
    Edit2,
    KeyRound,
    LogIn,
    MailCheck,
    PauseCircle,
    PlayCircle,
    Plus,
    Search,
    Shield,
    ShieldOff,
    Trash2,
    UserPlus,
    Users as UsersIcon,
    X,
} from 'lucide-react';
import SuperAdminLayout from '@/Layouts/SuperAdminLayout';
import Badge, { RoleBadge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { OrgRole, PageProps } from '@/types';
import type { SuperAdminUser, SuperAdminUsersProps } from '@/types/superadmin';

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]';

type MembershipEntry = {
    org_id: number;
    role: OrgRole;
};

export default function SuperAdminUsers({
    users,
    filters = {},
    organizations = [],
}: SuperAdminUsersProps) {
    const { auth } = usePage<PageProps>().props;
    const currentUserId = auth.user?.id;

    const [search, setSearch] = useState(filters.search ?? '');
    const [roleFilter, setRoleFilter] = useState(filters.role ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');

    const [createOpen, setCreateOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<SuperAdminUser | null>(null);
    const [membershipUser, setMembershipUser] = useState<SuperAdminUser | null>(null);
    const [deletingUser, setDeletingUser] = useState<SuperAdminUser | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    // Membership modal state
    const [memberships, setMemberships] = useState<MembershipEntry[]>([]);
    const [addOrgId, setAddOrgId] = useState('');
    const [addOrgRole, setAddOrgRole] = useState<OrgRole>('member');
    const [savingMemberships, setSavingMemberships] = useState(false);

    const createForm = useForm({
        name: '',
        email: '',
        password: '',
        title: '',
        is_superadmin: false,
        status: 'active',
    });

    const editForm = useForm({
        name: '',
        email: '',
        password: '',
        title: '',
        is_superadmin: false,
        status: 'active',
    });

    useEffect(() => {
        const timer = setTimeout(() => {
            const curSearch = filters.search ?? '';
            const curRole = filters.role ?? '';
            const curStatus = filters.status ?? '';
            if (
                search === curSearch &&
                roleFilter === curRole &&
                statusFilter === curStatus
            ) {
                return;
            }
            router.get(
                '/superadmin/users',
                {
                    search: search || undefined,
                    role: roleFilter || undefined,
                    status: statusFilter || undefined,
                },
                { preserveState: true, replace: true },
            );
        }, 250);

        return () => clearTimeout(timer);
    }, [search, roleFilter, statusFilter]);

    const openCreate = () => {
        createForm.reset();
        createForm.clearErrors();
        setCreateOpen(true);
    };

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        createForm.post('/superadmin/users', {
            preserveScroll: true,
            onSuccess: () => {
                setCreateOpen(false);
                createForm.reset();
            },
        });
    };

    const openEdit = (user: SuperAdminUser) => {
        setEditingUser(user);
        editForm.clearErrors();
        editForm.setData({
            name: user.name,
            email: user.email,
            password: '',
            title: user.title ?? '',
            is_superadmin: Boolean(user.is_superadmin),
            status: user.status ?? 'active',
        });
    };

    const handleUpdate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;
        editForm.patch(`/superadmin/users/${editingUser.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setEditingUser(null);
            },
        });
    };

    const openMemberships = (user: SuperAdminUser) => {
        setMembershipUser(user);
        const current = (user.organizations ?? []).map((org) => ({
            org_id: org.id,
            role: org.pivot?.role ?? ('member' as OrgRole),
        }));
        setMemberships(current);
        setAddOrgId('');
        setAddOrgRole('member');
    };

    const handleAddMembershipRow = () => {
        const orgId = Number(addOrgId);
        if (!orgId || memberships.some((m) => m.org_id === orgId)) return;
        setMemberships((prev) => [...prev, { org_id: orgId, role: addOrgRole }]);
        setAddOrgId('');
    };

    const handleSaveMemberships = (e: React.FormEvent) => {
        e.preventDefault();
        if (!membershipUser) return;
        setSavingMemberships(true);
        router.post(
            `/superadmin/users/${membershipUser.id}/workspaces`,
            { workspaces: memberships },
            {
                preserveScroll: true,
                onSuccess: () => setMembershipUser(null),
                onFinish: () => setSavingMemberships(false),
            },
        );
    };

    const handleToggleSuperAdmin = (user: SuperAdminUser) => {
        setBusyId(user.id);
        router.post(
            `/superadmin/users/${user.id}/toggle-superadmin`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleToggleStatus = (user: SuperAdminUser) => {
        setBusyId(user.id);
        router.post(
            `/superadmin/users/${user.id}/toggle-status`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleImpersonate = (user: SuperAdminUser) => {
        setBusyId(user.id);
        router.post(
            `/superadmin/users/${user.id}/impersonate`,
            {},
            {
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleVerifyEmail = (user: SuperAdminUser) => {
        setBusyId(user.id);
        router.post(
            `/superadmin/users/${user.id}/verify-email`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleSendPasswordReset = (user: SuperAdminUser) => {
        setBusyId(user.id);
        router.post(
            `/superadmin/users/${user.id}/send-reset-link`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleDelete = () => {
        if (!deletingUser) return;
        setBusyId(deletingUser.id);
        router.delete(`/superadmin/users/${deletingUser.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingUser(null),
            onFinish: () => setBusyId(null),
        });
    };

    const rows = users?.data ?? [];
    const availableOrgsToAdd = organizations.filter(
        (o) => !memberships.some((m) => m.org_id === o.id),
    );

    return (
        <SuperAdminLayout
            title="Platform Users"
            subtitle="Manage accounts, superadmin privileges, suspensions, and workspace memberships."
            headerIcon={<UsersIcon className="h-5 w-5" />}
            headerActions={
                <button
                    type="button"
                    onClick={openCreate}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                >
                    <UserPlus className="h-3.5 w-3.5" />
                    Create User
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
                            placeholder="Search by user name, email, or title..."
                            className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className={inputClass}
                        aria-label="Filter by role"
                    >
                        <option value="">All Roles</option>
                        <option value="superadmin">Superadmins</option>
                        <option value="standard">Standard Users</option>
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

            {/* Users Table */}
            <div className="polaris-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                <th className="px-4 py-3">User</th>
                                <th className="px-4 py-3">Privilege</th>
                                <th className="px-4 py-3">Workspaces</th>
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
                                        No users match your current filters.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((u) => {
                                    const isSelf = u.id === currentUserId;
                                    const isBusy = busyId === u.id;
                                    const initials = u.name
                                        .split(' ')
                                        .map((p) => p[0])
                                        .slice(0, 2)
                                        .join('')
                                        .toUpperCase();

                                    return (
                                        <tr
                                            key={u.id}
                                            className="transition hover:bg-[var(--crm-surface-muted)]/40"
                                        >
                                            <td className="px-4 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    <div
                                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold text-white"
                                                        style={{
                                                            backgroundColor:
                                                                u.avatar_color ||
                                                                '#008060',
                                                        }}
                                                    >
                                                        {initials}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 font-semibold text-[var(--crm-text)]">
                                                            <span className="truncate">
                                                                {u.name}
                                                            </span>
                                                            {isSelf && (
                                                                <Badge variant="sky">
                                                                    You
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                            {u.email}
                                                            {u.title
                                                                ? ` · ${u.title}`
                                                                : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5">
                                                {u.is_superadmin ? (
                                                    <Badge variant="amber" dot>
                                                        Superadmin
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="neutral">
                                                        Standard
                                                    </Badge>
                                                )}
                                            </td>

                                            <td className="px-4 py-3.5">
                                                <div className="flex flex-wrap items-center gap-1">
                                                    {(u.organizations ?? []).length ===
                                                    0 ? (
                                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                            No workspaces
                                                        </span>
                                                    ) : (
                                                        (u.organizations ?? [])
                                                            .slice(0, 2)
                                                            .map((org) => (
                                                                <span
                                                                    key={org.id}
                                                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] text-[var(--crm-text)]"
                                                                >
                                                                    <span className="max-w-[110px] truncate">
                                                                        {org.name}
                                                                    </span>
                                                                    <RoleBadge
                                                                        role={
                                                                            org.pivot
                                                                                ?.role
                                                                        }
                                                                    />
                                                                </span>
                                                            ))
                                                    )}
                                                    {(u.organizations ?? []).length >
                                                        2 && (
                                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                            +
                                                            {(u.organizations ?? [])
                                                                .length - 2}{' '}
                                                            more
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5">
                                                <div className="flex flex-col items-start gap-1">
                                                    <Badge
                                                        variant={
                                                            u.status === 'active'
                                                                ? 'emerald'
                                                                : 'rose'
                                                        }
                                                        dot
                                                    >
                                                        {u.status}
                                                    </Badge>
                                                    {!u.email_verified_at && (
                                                        <span className="text-[10.5px] font-medium text-amber-600 dark:text-amber-400">
                                                            Unverified email
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5">
                                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                    {!isSelf && u.status === 'active' && (
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handleImpersonate(u)}
                                                            title={`Login as ${u.name}`}
                                                            className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                        >
                                                            <LogIn className="h-3 w-3" />
                                                            Impersonate
                                                        </button>
                                                    )}

                                                    {!u.email_verified_at && (
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handleVerifyEmail(u)}
                                                            title="Mark Email Verified"
                                                            className="rounded-md border border-emerald-500/40 p-1.5 text-emerald-600 transition hover:bg-emerald-500/10 disabled:opacity-50 dark:text-emerald-400"
                                                        >
                                                            <MailCheck className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}

                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => handleSendPasswordReset(u)}
                                                        title="Send Password Reset Email"
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-50"
                                                    >
                                                        <KeyRound className="h-3.5 w-3.5" />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => openMemberships(u)}
                                                        title="Manage Workspace Memberships"
                                                        className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                    >
                                                        <Building2 className="h-3 w-3" />
                                                        Workspaces
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => openEdit(u)}
                                                        title="Edit User"
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-50"
                                                    >
                                                        <Edit2 className="h-3.5 w-3.5" />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={isBusy || isSelf}
                                                        onClick={() =>
                                                            handleToggleSuperAdmin(u)
                                                        }
                                                        title={
                                                            isSelf
                                                                ? 'Cannot change your own superadmin privilege'
                                                                : u.is_superadmin
                                                                  ? 'Revoke Superadmin'
                                                                  : 'Promote to Superadmin'
                                                        }
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-amber-600 transition hover:bg-[#FFF1D0] dark:text-amber-400 dark:hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                                    >
                                                        {u.is_superadmin ? (
                                                            <ShieldOff className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <Shield className="h-3.5 w-3.5" />
                                                        )}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={isBusy || isSelf}
                                                        onClick={() =>
                                                            handleToggleStatus(u)
                                                        }
                                                        title={
                                                            isSelf
                                                                ? 'Cannot suspend yourself'
                                                                : u.status === 'active'
                                                                  ? 'Suspend User'
                                                                  : 'Activate User'
                                                        }
                                                        className={`rounded-md border border-[var(--crm-border)] p-1.5 transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                                            u.status === 'active'
                                                                ? 'text-amber-600 hover:bg-[#FFF1D0] dark:text-amber-400 dark:hover:bg-amber-500/10'
                                                                : 'text-[#0C5132] hover:bg-[#CDFEE1] dark:text-emerald-400 dark:hover:bg-emerald-500/10'
                                                        }`}
                                                    >
                                                        {u.status === 'active' ? (
                                                            <PauseCircle className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <PlayCircle className="h-3.5 w-3.5" />
                                                        )}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={isBusy || isSelf}
                                                        onClick={() => setDeletingUser(u)}
                                                        title={
                                                            isSelf
                                                                ? 'Cannot delete your own account'
                                                                : 'Delete User'
                                                        }
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-[#8E1F0B] transition hover:bg-[#FEE8EB] dark:text-rose-400 dark:hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40"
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
                {users?.links && users.last_page > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--crm-border)] px-4 py-3 text-xs text-[var(--crm-text-muted)]">
                        <div>
                            Showing {users.from ?? 0} to {users.to ?? 0} of{' '}
                            {users.total} users
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                            {users.links.map((link, idx) => (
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

            {/* Create User Modal */}
            <Modal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                title="Create Platform User"
                subtitle="Create a new account and optionally grant superadmin access."
                maxWidth="md"
            >
                <form onSubmit={handleCreate} className="space-y-4">
                    <div>
                        <label className={labelClass}>Full Name</label>
                        <input
                            type="text"
                            required
                            value={createForm.data.name}
                            onChange={(e) => createForm.setData('name', e.target.value)}
                            placeholder="Taylor Morgan"
                            className={inputClass}
                        />
                        {createForm.errors.name && (
                            <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                {createForm.errors.name}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className={labelClass}>Email Address</label>
                        <input
                            type="email"
                            required
                            value={createForm.data.email}
                            onChange={(e) => createForm.setData('email', e.target.value)}
                            placeholder="taylor@company.io"
                            className={inputClass}
                        />
                        {createForm.errors.email && (
                            <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                {createForm.errors.email}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Password</label>
                            <input
                                type="password"
                                required
                                value={createForm.data.password}
                                onChange={(e) =>
                                    createForm.setData('password', e.target.value)
                                }
                                placeholder="Min. 10, with a letter and a number"
                                className={inputClass}
                            />
                            {createForm.errors.password && (
                                <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                    {createForm.errors.password}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className={labelClass}>Title (optional)</label>
                            <input
                                type="text"
                                value={createForm.data.title}
                                onChange={(e) =>
                                    createForm.setData('title', e.target.value)
                                }
                                placeholder="VP of Sales"
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Status</label>
                            <select
                                value={createForm.data.status}
                                onChange={(e) =>
                                    createForm.setData('status', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="active">Active</option>
                                <option value="suspended">Suspended</option>
                            </select>
                        </div>

                        <div className="flex items-end pb-2">
                            <label className="flex items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={createForm.data.is_superadmin}
                                    onChange={(e) =>
                                        createForm.setData(
                                            'is_superadmin',
                                            e.target.checked,
                                        )
                                    }
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                />
                                Grant Superadmin Access
                            </label>
                        </div>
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
                            {createForm.processing ? 'Creating...' : 'Create User'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Edit User Modal */}
            <Modal
                open={Boolean(editingUser)}
                onClose={() => setEditingUser(null)}
                title={editingUser ? `Edit ${editingUser.name}` : 'Edit User'}
                subtitle="Update profile details, password, status, or superadmin flag."
                maxWidth="md"
            >
                <form onSubmit={handleUpdate} className="space-y-4">
                    <div>
                        <label className={labelClass}>Full Name</label>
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

                    <div>
                        <label className={labelClass}>Email Address</label>
                        <input
                            type="email"
                            required
                            value={editForm.data.email}
                            onChange={(e) => editForm.setData('email', e.target.value)}
                            className={inputClass}
                        />
                        {editForm.errors.email && (
                            <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                {editForm.errors.email}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>
                                New Password (optional)
                            </label>
                            <input
                                type="password"
                                value={editForm.data.password}
                                onChange={(e) =>
                                    editForm.setData('password', e.target.value)
                                }
                                placeholder="Leave blank to keep"
                                className={inputClass}
                            />
                            {editForm.errors.password && (
                                <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                    {editForm.errors.password}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className={labelClass}>Title</label>
                            <input
                                type="text"
                                value={editForm.data.title}
                                onChange={(e) => editForm.setData('title', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Status</label>
                            <select
                                value={editForm.data.status}
                                disabled={editingUser?.id === currentUserId}
                                onChange={(e) =>
                                    editForm.setData('status', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="active">Active</option>
                                <option value="suspended">Suspended</option>
                            </select>
                        </div>

                        <div className="flex items-end pb-2">
                            <label className="flex items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    disabled={editingUser?.id === currentUserId}
                                    checked={editForm.data.is_superadmin}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'is_superadmin',
                                            e.target.checked,
                                        )
                                    }
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                />
                                Superadmin Privileges
                            </label>
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setEditingUser(null)}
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

            {/* Workspace Memberships Modal */}
            <Modal
                open={Boolean(membershipUser)}
                onClose={() => setMembershipUser(null)}
                title={
                    membershipUser
                        ? `Workspaces for ${membershipUser.name}`
                        : 'Workspace Memberships'
                }
                subtitle="Assign workspaces and organization roles, or remove access."
                maxWidth="lg"
            >
                <form onSubmit={handleSaveMemberships} className="space-y-4">
                    {/* Add row */}
                    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3">
                        <div className="min-w-[180px] flex-1">
                            <label className={labelClass}>Workspace</label>
                            <select
                                value={addOrgId}
                                onChange={(e) => setAddOrgId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Select workspace...</option>
                                {availableOrgsToAdd.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.name} (@{o.slug})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="w-32">
                            <label className={labelClass}>Role</label>
                            <select
                                value={addOrgRole}
                                onChange={(e) =>
                                    setAddOrgRole(e.target.value as OrgRole)
                                }
                                className={inputClass}
                            >
                                <option value="owner">Owner</option>
                                <option value="admin">Admin</option>
                                <option value="member">Member</option>
                                <option value="viewer">Viewer</option>
                            </select>
                        </div>
                        <button
                            type="button"
                            disabled={!addOrgId}
                            onClick={handleAddMembershipRow}
                            className="inline-flex h-10 items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-40"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Assign
                        </button>
                    </div>

                    {/* Assigned list */}
                    <div className="space-y-2">
                        {memberships.length === 0 ? (
                            <p className="py-6 text-center text-xs text-[var(--crm-text-muted)]">
                                This user is not assigned to any workspace.
                            </p>
                        ) : (
                            memberships.map((entry) => {
                                const org = organizations.find(
                                    (o) => o.id === entry.org_id,
                                );
                                return (
                                    <div
                                        key={entry.org_id}
                                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2"
                                    >
                                        <div className="min-w-0">
                                            <div className="truncate text-xs font-semibold text-[var(--crm-text)]">
                                                {org?.name ?? `Org #${entry.org_id}`}
                                            </div>
                                            {org?.slug && (
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                    @{org.slug}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <select
                                                value={entry.role}
                                                onChange={(e) =>
                                                    setMemberships((prev) =>
                                                        prev.map((m) =>
                                                            m.org_id === entry.org_id
                                                                ? {
                                                                      ...m,
                                                                      role: e.target
                                                                          .value as OrgRole,
                                                                  }
                                                                : m,
                                                        ),
                                                    )
                                                }
                                                className="h-8 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-xs text-[var(--crm-text)]"
                                            >
                                                <option value="owner">Owner</option>
                                                <option value="admin">Admin</option>
                                                <option value="member">Member</option>
                                                <option value="viewer">Viewer</option>
                                            </select>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setMemberships((prev) =>
                                                        prev.filter(
                                                            (m) =>
                                                                m.org_id !== entry.org_id,
                                                        ),
                                                    )
                                                }
                                                className="rounded-md p-1.5 text-[#8E1F0B] hover:bg-[#FEE8EB] dark:text-rose-400 dark:hover:bg-rose-500/10"
                                                title="Remove from workspace"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setMembershipUser(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingMemberships}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {savingMemberships ? 'Saving...' : 'Save Memberships'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete User Modal */}
            <Modal
                open={Boolean(deletingUser)}
                onClose={() => setDeletingUser(null)}
                title="Delete User"
                subtitle="This permanently removes the user account."
                maxWidth="sm"
            >
                <div className="space-y-4">
                    <p className="text-xs leading-relaxed text-[var(--crm-text-muted)]">
                        Are you sure you want to delete{' '}
                        <strong className="text-[var(--crm-text)]">
                            {deletingUser?.name}
                        </strong>{' '}
                        ({deletingUser?.email})?
                    </p>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setDeletingUser(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={busyId === deletingUser?.id}
                            onClick={handleDelete}
                            className="rounded-lg bg-[#D72C0D] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                            {busyId === deletingUser?.id ? 'Deleting...' : 'Delete User'}
                        </button>
                    </div>
                </div>
            </Modal>
        </SuperAdminLayout>
    );
}
