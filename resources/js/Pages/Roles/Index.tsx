import React, { useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import {
    Check,
    CheckSquare,
    Copy,
    Edit2,
    KeyRound,
    Layers,
    Lock,
    Plus,
    RotateCcw,
    Search,
    Shield,
    ShieldAlert,
    ShieldCheck,
    SlidersHorizontal,
    Trash2,
    UserCog,
    Users,
    X,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, RoleBadge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { OrgRole, PageProps } from '@/types';
import type {
    BaseRoleDefaultsMap,
    CustomRoleRecord,
    MemberAccessRecord,
    PermissionGroup,
} from '@/types/roles';

interface RolesIndexProps {
    roles: CustomRoleRecord[];
    permissionGroups: PermissionGroup[];
    baseRoleDefaults: BaseRoleDefaultsMap;
    members: MemberAccessRecord[];
}

type ActiveTab = 'roles' | 'members';
type OverrideState = 'inherit' | 'allow' | 'deny';

const ROLE_COLORS = [
    '#008060',
    '#6366F1',
    '#2563EB',
    '#0EA5E9',
    '#10B981',
    '#D97706',
    '#DC2626',
    '#8B5CF6',
    '#EC4899',
    '#303030',
];

const BUILT_IN_DESCRIPTIONS: Record<OrgRole, string> = {
    owner: 'Full unrestricted workspace ownership, billing, deletion, and security controls.',
    admin: 'Full operational access across CRM, delivery, team management, and role governance.',
    member: 'Standard day-to-day access to create and manage CRM records, deals, projects, and tasks.',
    viewer: 'Read-only visibility across workspace pipelines, accounts, projects, and reports.',
};

const inputCls =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelCls = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function RolesIndex({
    roles = [],
    permissionGroups = [],
    baseRoleDefaults = {
        owner: ['*'],
        admin: [],
        member: [],
        viewer: [],
    },
    members = [],
}: RolesIndexProps) {
    const { auth, currentRole, currentPermissions = [] } =
        usePage<PageProps>().props;

    const isOwner = currentRole === 'owner';
    const canManageRoles =
        isOwner ||
        currentRole === 'admin' ||
        currentPermissions.includes('roles.manage');

    const [activeTab, setActiveTab] = useState<ActiveTab>('roles');
    const [roleSearch, setRoleSearch] = useState('');
    const [memberSearch, setMemberSearch] = useState('');

    // Role Create / Edit / Clone modal state
    const [roleModalOpen, setRoleModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState<CustomRoleRecord | null>(
        null,
    );
    const [roleName, setRoleName] = useState('');
    const [roleDescription, setRoleDescription] = useState('');
    const [roleBaseRole, setRoleBaseRole] = useState<'viewer' | 'member' | 'admin'>(
        'member',
    );
    const [roleColor, setRoleColor] = useState('#008060');
    const [rolePermissions, setRolePermissions] = useState<string[]>([]);
    const [rolePermFilter, setRolePermFilter] = useState('');
    const [roleSaving, setRoleSaving] = useState(false);

    // Delete role modal state
    const [deletingRole, setDeletingRole] = useState<CustomRoleRecord | null>(
        null,
    );
    const [roleDeleting, setRoleDeleting] = useState(false);

    // Role permission inspector modal (for built-in / read-only inspection)
    const [inspectingRole, setInspectingRole] =
        useState<CustomRoleRecord | null>(null);

    // Member privilege configuration drawer/modal state
    const [editingMember, setEditingMember] =
        useState<MemberAccessRecord | null>(null);
    const [memberBaseRole, setMemberBaseRole] = useState<OrgRole>('member');
    const [memberCustomRoleId, setMemberCustomRoleId] = useState<string>('');
    const [memberAllow, setMemberAllow] = useState<string[]>([]);
    const [memberDeny, setMemberDeny] = useState<string[]>([]);
    const [memberPermFilter, setMemberPermFilter] = useState('');
    const [memberSaving, setMemberSaving] = useState(false);
    const [inlineSavingUserId, setInlineSavingUserId] = useState<number | null>(
        null,
    );

    const allPermissionKeys = useMemo(() => {
        const keys = new Set<string>();
        for (const g of permissionGroups) {
            for (const p of g.permissions) {
                keys.add(p.key);
            }
        }
        return Array.from(keys);
    }, [permissionGroups]);

    const systemRoles = useMemo(() => {
        const existing = roles.filter((r) => r.is_system);
        if (existing.length > 0) return existing;

        const order: OrgRole[] = ['owner', 'admin', 'member', 'viewer'];
        return order.map((slug) => ({
            id: null,
            name: slug.charAt(0).toUpperCase() + slug.slice(1),
            slug,
            description: BUILT_IN_DESCRIPTIONS[slug],
            base_role: slug,
            permissions:
                slug === 'owner'
                    ? ['*']
                    : (baseRoleDefaults[slug] ?? []),
            is_system: true,
            color:
                slug === 'owner'
                    ? '#D97706'
                    : slug === 'admin'
                      ? '#6366F1'
                      : slug === 'member'
                        ? '#2563EB'
                        : '#616161',
            members_count: members.filter(
                (m) => m.base_role === slug && !m.custom_role_id,
            ).length,
        }));
    }, [roles, baseRoleDefaults, members]);

    const customRoles = useMemo(
        () => roles.filter((r) => !r.is_system),
        [roles],
    );

    const filteredCustomRoles = useMemo(() => {
        const q = roleSearch.trim().toLowerCase();
        if (!q) return customRoles;
        return customRoles.filter(
            (r) =>
                r.name.toLowerCase().includes(q) ||
                r.slug.toLowerCase().includes(q) ||
                (r.description ?? '').toLowerCase().includes(q) ||
                r.base_role.toLowerCase().includes(q),
        );
    }, [customRoles, roleSearch]);

    const filteredMembers = useMemo(() => {
        const q = memberSearch.trim().toLowerCase();
        if (!q) return members;
        return members.filter(
            (m) =>
                m.name.toLowerCase().includes(q) ||
                m.email.toLowerCase().includes(q) ||
                (m.title ?? '').toLowerCase().includes(q) ||
                m.base_role.toLowerCase().includes(q) ||
                (m.custom_role?.name ?? '').toLowerCase().includes(q),
        );
    }, [members, memberSearch]);

    const assignedCustomRoleCount = useMemo(
        () => members.filter((m) => m.custom_role_id !== null).length,
        [members],
    );

    const kpis = useMemo(
        () => ({
            totalRoles: systemRoles.length + customRoles.length,
            customRoles: customRoles.length,
            assignedCustomRoles: assignedCustomRoleCount,
            privilegeKeys: allPermissionKeys.length,
        }),
        [
            systemRoles.length,
            customRoles.length,
            assignedCustomRoleCount,
            allPermissionKeys.length,
        ],
    );

    const getGroupTitle = (group: PermissionGroup) => group.group || 'General';

    const openCreateRoleModal = () => {
        setEditingRole(null);
        setRoleName('');
        setRoleDescription('');
        setRoleBaseRole('member');
        setRoleColor('#008060');
        setRolePermissions([...(baseRoleDefaults.member ?? [])]);
        setRolePermFilter('');
        setRoleModalOpen(true);
    };

    const openEditRoleModal = (role: CustomRoleRecord) => {
        setEditingRole(role);
        setRoleName(role.name);
        setRoleDescription(role.description ?? '');
        setRoleBaseRole(
            role.base_role === 'owner' ? 'admin' : role.base_role,
        );
        setRoleColor(role.color || '#008060');
        setRolePermissions([...(role.permissions ?? [])]);
        setRolePermFilter('');
        setRoleModalOpen(true);
    };

    const openCloneRoleModal = (role: CustomRoleRecord) => {
        setEditingRole(null);
        setRoleName(`${role.name} Copy`);
        setRoleDescription(role.description ?? '');
        const base: 'viewer' | 'member' | 'admin' =
            role.base_role === 'owner' ? 'admin' : role.base_role;
        setRoleBaseRole(base);
        setRoleColor(role.color === '#616161' ? '#008060' : role.color || '#008060');
        const perms =
            role.permissions.includes('*')
                ? [...allPermissionKeys]
                : [...role.permissions];
        setRolePermissions(perms);
        setRolePermFilter('');
        setRoleModalOpen(true);
    };

    const toggleRolePermission = (key: string) => {
        setRolePermissions((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
        );
    };

    const toggleModulePermissions = (group: PermissionGroup) => {
        const keys = group.permissions.map((p) => p.key);
        const allSelected = keys.every((k) => rolePermissions.includes(k));
        setRolePermissions((prev) => {
            if (allSelected) {
                return prev.filter((k) => !keys.includes(k));
            }
            const next = new Set(prev);
            for (const k of keys) next.add(k);
            return Array.from(next);
        });
    };

    const loadBaseDefaultsIntoRole = () => {
        setRolePermissions([...(baseRoleDefaults[roleBaseRole] ?? [])]);
    };

    const handleSaveRole = (e: React.FormEvent) => {
        e.preventDefault();
        if (!roleName.trim()) return;
        setRoleSaving(true);
        const payload = {
            name: roleName.trim(),
            description: roleDescription.trim() || null,
            base_role: roleBaseRole,
            color: roleColor,
            permissions: rolePermissions,
        };

        if (editingRole) {
            router.put(`/roles/${editingRole.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setRoleModalOpen(false),
                onFinish: () => setRoleSaving(false),
            });
        } else {
            router.post('/roles', payload, {
                preserveScroll: true,
                onSuccess: () => setRoleModalOpen(false),
                onFinish: () => setRoleSaving(false),
            });
        }
    };

    const handleDeleteRole = () => {
        if (!deletingRole) return;
        setRoleDeleting(true);
        router.delete(`/roles/${deletingRole.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingRole(null),
            onFinish: () => setRoleDeleting(false),
        });
    };

    const handleInlineCustomRoleChange = (
        member: MemberAccessRecord,
        nextCustomRoleId: string,
    ) => {
        setInlineSavingUserId(member.id);
        router.patch(
            `/roles/members/${member.id}`,
            {
                custom_role_id: nextCustomRoleId
                    ? Number(nextCustomRoleId)
                    : null,
            },
            {
                preserveScroll: true,
                onFinish: () => setInlineSavingUserId(null),
            },
        );
    };

    const openMemberModal = (member: MemberAccessRecord) => {
        setEditingMember(member);
        setMemberBaseRole(member.base_role);
        setMemberCustomRoleId(
            member.custom_role_id ? String(member.custom_role_id) : '',
        );
        setMemberAllow([...(member.custom_permissions?.allow ?? [])]);
        setMemberDeny([...(member.custom_permissions?.deny ?? [])]);
        setMemberPermFilter('');
    };

    const setMemberOverrideState = (key: string, next: OverrideState) => {
        setMemberAllow((prev) => {
            const cleaned = prev.filter((k) => k !== key);
            return next === 'allow' ? [...cleaned, key] : cleaned;
        });
        setMemberDeny((prev) => {
            const cleaned = prev.filter((k) => k !== key);
            return next === 'deny' ? [...cleaned, key] : cleaned;
        });
    };

    const getMemberOverrideState = (key: string): OverrideState => {
        if (memberDeny.includes(key)) return 'deny';
        if (memberAllow.includes(key)) return 'allow';
        return 'inherit';
    };

    // Baseline permissions before allow/deny overrides in the Member modal
    const memberBaselinePermissions = useMemo(() => {
        if (memberBaseRole === 'owner') {
            return new Set<string>(['*', ...allPermissionKeys]);
        }
        const selectedRole = customRoles.find(
            (r) => String(r.id) === memberCustomRoleId,
        );
        if (selectedRole) {
            return new Set<string>(selectedRole.permissions ?? []);
        }
        return new Set<string>(baseRoleDefaults[memberBaseRole] ?? []);
    }, [
        memberBaseRole,
        memberCustomRoleId,
        customRoles,
        baseRoleDefaults,
        allPermissionKeys,
    ]);

    const liveEffectivePermissions = useMemo(() => {
        if (memberBaseRole === 'owner') {
            return ['*'];
        }
        const set = new Set<string>(memberBaselinePermissions);
        for (const k of memberAllow) set.add(k);
        for (const k of memberDeny) set.delete(k);
        return Array.from(set).sort();
    }, [
        memberBaseRole,
        memberBaselinePermissions,
        memberAllow,
        memberDeny,
    ]);

    const handleSaveMemberPrivileges = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingMember) return;
        setMemberSaving(true);
        router.patch(
            `/roles/members/${editingMember.id}`,
            {
                role: memberBaseRole,
                custom_role_id: memberCustomRoleId
                    ? Number(memberCustomRoleId)
                    : null,
                custom_permissions: {
                    allow: memberAllow,
                    deny: memberDeny,
                },
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditingMember(null),
                onFinish: () => setMemberSaving(false),
            },
        );
    };

    const filteredRoleModalGroups = useMemo(() => {
        const q = rolePermFilter.trim().toLowerCase();
        if (!q) return permissionGroups;
        return permissionGroups
            .map((g) => ({
                ...g,
                permissions: g.permissions.filter(
                    (p) =>
                        p.key.toLowerCase().includes(q) ||
                        p.label.toLowerCase().includes(q) ||
                        (p.description ?? '').toLowerCase().includes(q),
                ),
            }))
            .filter((g) => g.permissions.length > 0);
    }, [permissionGroups, rolePermFilter]);

    const filteredMemberModalGroups = useMemo(() => {
        const q = memberPermFilter.trim().toLowerCase();
        if (!q) return permissionGroups;
        return permissionGroups
            .map((g) => ({
                ...g,
                permissions: g.permissions.filter(
                    (p) =>
                        p.key.toLowerCase().includes(q) ||
                        p.label.toLowerCase().includes(q) ||
                        (p.description ?? '').toLowerCase().includes(q),
                ),
            }))
            .filter((g) => g.permissions.length > 0);
    }, [permissionGroups, memberPermFilter]);

    return (
        <AppLayout
            title="Roles & Access"
            subtitle="Configure custom roles, grouped module privileges, and per-member allow/deny overrides."
            headerIcon={<ShieldCheck className="h-5 w-5" />}
            headerActions={
                canManageRoles ? (
                    <button
                        type="button"
                        onClick={openCreateRoleModal}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" />
                        New Custom Role
                    </button>
                ) : null
            }
        >
            <div className="space-y-5">
                {!canManageRoles && (
                    <div className="polaris-card flex items-center gap-3 border-l-4 border-l-[var(--crm-accent)] px-4 py-3 text-[13px] text-[var(--crm-text-muted)]">
                        <Lock className="h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                        <span>
                            You are viewing workspace roles in read-only mode.
                            Workspace owners, admins, or users with{' '}
                            <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[12px] text-[var(--crm-text)]">
                                roles.manage
                            </code>{' '}
                            can modify role definitions and member privileges.
                        </span>
                    </div>
                )}

                {/* KPI Strip */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Total Roles</span>
                            <Shield className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.totalRoles}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Custom Roles</span>
                            <Layers className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.customRoles}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Assigned Custom Roles</span>
                            <Users className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.assignedCustomRoles}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Privilege Keys</span>
                            <KeyRound className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.privilegeKeys}
                        </div>
                    </div>
                </div>

                {/* Tab Navigation */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-3">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setActiveTab('roles')}
                            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium transition ${
                                activeTab === 'roles'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <ShieldCheck className="h-4 w-4" />
                            Roles &amp; Permission Matrix
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('members')}
                            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium transition ${
                                activeTab === 'members'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <UserCog className="h-4 w-4" />
                            Member Privileges &amp; Overrides
                            <span
                                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                                    activeTab === 'members'
                                        ? 'bg-white/20 text-[var(--crm-primary-fg)]'
                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                }`}
                            >
                                {members.length}
                            </span>
                        </button>
                    </div>
                </div>

                {/* TAB 1: Roles & Permission Matrix */}
                {activeTab === 'roles' && (
                    <div className="space-y-5">
                        {/* Built-in System Roles */}
                        <div>
                            <div className="mb-3 flex items-center justify-between">
                                <div>
                                    <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        Built-in Base Roles
                                    </h2>
                                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                                        System defaults that underpin every workspace
                                        member and custom role template.
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                                {systemRoles.map((role) => {
                                    const permCount = role.permissions.includes('*')
                                        ? allPermissionKeys.length
                                        : role.permissions.length;
                                    const memberCount =
                                        role.members_count ??
                                        members.filter(
                                            (m) => m.base_role === role.base_role,
                                        ).length;

                                    return (
                                        <div
                                            key={role.id ?? `system-${role.slug}`}
                                            className="polaris-card flex flex-col justify-between p-4"
                                        >
                                            <div>
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                                                            style={{
                                                                backgroundColor:
                                                                    role.color ||
                                                                    '#616161',
                                                            }}
                                                        />
                                                        <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                            {role.name}
                                                        </h3>
                                                    </div>
                                                    <Badge variant="neutral">
                                                        Built-in
                                                    </Badge>
                                                </div>

                                                <p className="mt-2 text-[13px] leading-relaxed text-[var(--crm-text-muted)]">
                                                    {role.description ||
                                                        BUILT_IN_DESCRIPTIONS[
                                                            role.base_role
                                                        ]}
                                                </p>
                                            </div>

                                            <div className="mt-4 border-t border-[var(--crm-border)] pt-3">
                                                <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                                                    <span>
                                                        {memberCount}{' '}
                                                        {memberCount === 1
                                                            ? 'member'
                                                            : 'members'}
                                                    </span>
                                                    <span className="font-medium text-[var(--crm-text)]">
                                                        {role.base_role === 'owner'
                                                            ? 'All privileges (*)'
                                                            : `${permCount} privileges`}
                                                    </span>
                                                </div>

                                                <div className="mt-3 flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setInspectingRole(role)
                                                        }
                                                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        View Matrix
                                                    </button>
                                                    {canManageRoles && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openCloneRoleModal(
                                                                    role,
                                                                )
                                                            }
                                                            title="Clone into a new custom role"
                                                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <Copy className="h-3.5 w-3.5" />
                                                            Clone
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Custom Roles Table */}
                        <div className="polaris-card overflow-hidden">
                            <div className="flex flex-col gap-3 border-b border-[var(--crm-border)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        Custom Roles ({customRoles.length})
                                    </h2>
                                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                                        Tailored privilege bundles for Sales Reps,
                                        Support Specialists, Finance, and team leads.
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                        <input
                                            type="text"
                                            value={roleSearch}
                                            onChange={(e) =>
                                                setRoleSearch(e.target.value)
                                            }
                                            placeholder="Filter custom roles..."
                                            className="h-9 w-56 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                    </div>
                                    {canManageRoles && (
                                        <button
                                            type="button"
                                            onClick={openCreateRoleModal}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Create Role
                                        </button>
                                    )}
                                </div>
                            </div>

                            {filteredCustomRoles.length === 0 ? (
                                <div className="px-6 py-12 text-center">
                                    <ShieldCheck className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                                    <p className="mt-2 text-[14px] font-medium text-[var(--crm-text)]">
                                        {customRoles.length === 0
                                            ? 'No custom roles created yet'
                                            : 'No custom roles match your search'}
                                    </p>
                                    <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                        {customRoles.length === 0
                                            ? 'Create a custom role or clone a built-in role to grant granular module permissions.'
                                            : 'Try clearing your search filter.'}
                                    </p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-[14px]">
                                        <thead>
                                            <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <th className="py-2.5 pl-4 pr-3 font-medium">
                                                    Role
                                                </th>
                                                <th className="px-3 py-2.5 font-medium">
                                                    Base Role
                                                </th>
                                                <th className="px-3 py-2.5 font-medium">
                                                    Members
                                                </th>
                                                <th className="px-3 py-2.5 font-medium">
                                                    Privileges
                                                </th>
                                                <th className="py-2.5 pl-3 pr-4 text-right font-medium">
                                                    Actions
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[var(--crm-border)]">
                                            {filteredCustomRoles.map((role) => {
                                                const memberCount =
                                                    role.members_count ??
                                                    members.filter(
                                                        (m) =>
                                                            m.custom_role_id ===
                                                            Number(role.id),
                                                    ).length;

                                                return (
                                                    <tr
                                                        key={role.id}
                                                        className="hover:bg-[var(--crm-surface-muted)]/60"
                                                    >
                                                        <td className="py-3 pl-4 pr-3">
                                                            <div className="flex items-start gap-2.5">
                                                                <span
                                                                    className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                                                                    style={{
                                                                        backgroundColor:
                                                                            role.color ||
                                                                            '#008060',
                                                                    }}
                                                                />
                                                                <div>
                                                                    <div className="font-semibold text-[var(--crm-text)]">
                                                                        {role.name}
                                                                    </div>
                                                                    {role.description && (
                                                                        <div className="mt-0.5 max-w-md text-[13px] text-[var(--crm-text-muted)]">
                                                                            {
                                                                                role.description
                                                                            }
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-3">
                                                            <RoleBadge
                                                                role={
                                                                    role.base_role
                                                                }
                                                            />
                                                        </td>
                                                        <td className="px-3 py-3 text-[13px] text-[var(--crm-text)]">
                                                            {memberCount}{' '}
                                                            {memberCount === 1
                                                                ? 'member'
                                                                : 'members'}
                                                        </td>
                                                        <td className="px-3 py-3">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setInspectingRole(
                                                                        role,
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-border-strong)]"
                                                            >
                                                                <KeyRound className="h-3 w-3 text-[var(--crm-accent)]" />
                                                                {
                                                                    role
                                                                        .permissions
                                                                        .length
                                                                }{' '}
                                                                / {allPermissionKeys.length}{' '}
                                                                keys
                                                            </button>
                                                        </td>
                                                        <td className="py-3 pl-3 pr-4 text-right">
                                                            <div className="inline-flex items-center gap-1">
                                                                {canManageRoles ? (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                openCloneRoleModal(
                                                                                    role,
                                                                                )
                                                                            }
                                                                            title="Clone role"
                                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                        >
                                                                            <Copy className="h-4 w-4" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                openEditRoleModal(
                                                                                    role,
                                                                                )
                                                                            }
                                                                            title="Edit role"
                                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                        >
                                                                            <Edit2 className="h-4 w-4" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setDeletingRole(
                                                                                    role,
                                                                                )
                                                                            }
                                                                            title="Delete role"
                                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                                        >
                                                                            <Trash2 className="h-4 w-4" />
                                                                        </button>
                                                                    </>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setInspectingRole(
                                                                                role,
                                                                            )
                                                                        }
                                                                        className="rounded-lg border border-[var(--crm-border)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        Inspect
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* TAB 2: Member Privileges & Overrides */}
                {activeTab === 'members' && (
                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-col gap-3 border-b border-[var(--crm-border)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Member Access &amp; Overrides (
                                    {members.length})
                                </h2>
                                <p className="text-[13px] text-[var(--crm-text-muted)]">
                                    Assign custom roles or configure fine-grained
                                    Allow/Deny privilege overrides per member.
                                </p>
                            </div>

                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={memberSearch}
                                    onChange={(e) =>
                                        setMemberSearch(e.target.value)
                                    }
                                    placeholder="Search members..."
                                    className="h-9 w-64 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="py-2.5 pl-4 pr-3 font-medium">
                                            Member
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Base Role
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Assigned Custom Role
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Overrides
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Effective
                                        </th>
                                        <th className="py-2.5 pl-3 pr-4 text-right font-medium">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredMembers.map((member) => {
                                        const isSelf =
                                            member.id === auth.user?.id;
                                        const allowCount =
                                            member.custom_permissions?.allow
                                                ?.length ?? 0;
                                        const denyCount =
                                            member.custom_permissions?.deny
                                                ?.length ?? 0;
                                        const canEditMember =
                                            canManageRoles &&
                                            (member.base_role !== 'owner' ||
                                                isOwner);

                                        return (
                                            <tr
                                                key={member.id}
                                                className="hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="py-3 pl-4 pr-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <div
                                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white"
                                                            style={{
                                                                backgroundColor:
                                                                    member.avatar_color ||
                                                                    '#008060',
                                                            }}
                                                        >
                                                            {member.name[0]?.toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <div className="font-medium text-[var(--crm-text)]">
                                                                {member.name}
                                                                {isSelf && (
                                                                    <span className="ml-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                                                        (you)
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                                {member.email}
                                                                {member.title
                                                                    ? ` · ${member.title}`
                                                                    : ''}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="px-3 py-3">
                                                    <RoleBadge
                                                        role={member.base_role}
                                                    />
                                                </td>

                                                <td className="px-3 py-3">
                                                    {canEditMember &&
                                                    member.base_role !==
                                                        'owner' ? (
                                                        <select
                                                            value={
                                                                member.custom_role_id ??
                                                                ''
                                                            }
                                                            disabled={
                                                                inlineSavingUserId ===
                                                                member.id
                                                            }
                                                            onChange={(e) =>
                                                                handleInlineCustomRoleChange(
                                                                    member,
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            className="h-9 min-w-[180px] rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-50"
                                                        >
                                                            <option value="">
                                                                None (Base role
                                                                defaults)
                                                            </option>
                                                            {customRoles.map(
                                                                (role) => (
                                                                    <option
                                                                        key={
                                                                            role.id ??
                                                                            role.slug
                                                                        }
                                                                        value={
                                                                            role.id ??
                                                                            ''
                                                                        }
                                                                    >
                                                                        {
                                                                            role.name
                                                                        }{' '}
                                                                        (
                                                                        {
                                                                            role.base_role
                                                                        }
                                                                        )
                                                                    </option>
                                                                ),
                                                            )}
                                                        </select>
                                                    ) : member.custom_role ? (
                                                        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--crm-text)]">
                                                            <span
                                                                className="h-2 w-2 rounded-full"
                                                                style={{
                                                                    backgroundColor:
                                                                        member
                                                                            .custom_role
                                                                            .color,
                                                                }}
                                                            />
                                                            {
                                                                member
                                                                    .custom_role
                                                                    .name
                                                            }
                                                        </span>
                                                    ) : (
                                                        <span className="text-[13px] text-[var(--crm-text-muted)]">
                                                            {member.base_role ===
                                                            'owner'
                                                                ? 'Full Owner Access'
                                                                : 'Base defaults'}
                                                        </span>
                                                    )}
                                                </td>

                                                <td className="px-3 py-3">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {allowCount === 0 &&
                                                        denyCount === 0 ? (
                                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                None
                                                            </span>
                                                        ) : (
                                                            <>
                                                                {allowCount >
                                                                    0 && (
                                                                    <Badge variant="emerald">
                                                                        +
                                                                        {
                                                                            allowCount
                                                                        }{' '}
                                                                        Allow
                                                                    </Badge>
                                                                )}
                                                                {denyCount >
                                                                    0 && (
                                                                    <Badge variant="rose">
                                                                        -
                                                                        {
                                                                            denyCount
                                                                        }{' '}
                                                                        Deny
                                                                    </Badge>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </td>

                                                <td className="px-3 py-3 text-[13px] text-[var(--crm-text)]">
                                                    {member.effective_permissions.includes(
                                                        '*',
                                                    ) ? (
                                                        <Badge variant="amber">
                                                            All (*)
                                                        </Badge>
                                                    ) : (
                                                        <span>
                                                            {
                                                                member
                                                                    .effective_permissions
                                                                    .length
                                                            }{' '}
                                                            keys
                                                        </span>
                                                    )}
                                                </td>

                                                <td className="py-3 pl-3 pr-4 text-right">
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            !canEditMember
                                                        }
                                                        onClick={() =>
                                                            openMemberModal(
                                                                member,
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
                                                    >
                                                        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                        Configure Privileges
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal 1: Create / Edit Custom Role */}
            <Modal
                open={roleModalOpen}
                onClose={() => setRoleModalOpen(false)}
                title={
                    editingRole
                        ? `Edit Role — ${editingRole.name}`
                        : 'Create Custom Role'
                }
                subtitle="Choose a base role template and customize module privileges."
                maxWidth="2xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setRoleModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="role-editor-form"
                            disabled={roleSaving || !roleName.trim()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Check className="h-4 w-4" />
                            {roleSaving
                                ? 'Saving...'
                                : editingRole
                                  ? 'Save Role Changes'
                                  : 'Create Custom Role'}
                        </button>
                    </>
                }
            >
                <form
                    id="role-editor-form"
                    onSubmit={handleSaveRole}
                    className="space-y-5"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Role Name</label>
                            <input
                                type="text"
                                required
                                value={roleName}
                                onChange={(e) => setRoleName(e.target.value)}
                                placeholder="e.g. Sales Representative"
                                className={inputCls}
                            />
                        </div>

                        <div>
                            <label className={labelCls}>Base Role Tier</label>
                            <div className="flex items-center gap-2">
                                <select
                                    value={roleBaseRole}
                                    onChange={(e) =>
                                        setRoleBaseRole(
                                            e.target.value as
                                                | 'viewer'
                                                | 'member'
                                                | 'admin',
                                        )
                                    }
                                    className={inputCls}
                                >
                                    <option value="viewer">
                                        viewer (Read-only base)
                                    </option>
                                    <option value="member">
                                        member (Standard base)
                                    </option>
                                    <option value="admin">
                                        admin (Elevated base)
                                    </option>
                                </select>
                                <button
                                    type="button"
                                    onClick={loadBaseDefaultsIntoRole}
                                    title="Reset checkboxes to selected base role defaults"
                                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-border)]/40"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Load Base Role Defaults
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                            <label className={labelCls}>Description</label>
                            <input
                                type="text"
                                value={roleDescription}
                                onChange={(e) =>
                                    setRoleDescription(e.target.value)
                                }
                                placeholder="Optional summary of responsibilities..."
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Badge Color</label>
                            <div className="flex h-10 flex-wrap items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5">
                                {ROLE_COLORS.map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        onClick={() => setRoleColor(c)}
                                        className={`h-5 w-5 rounded-full transition ${
                                            roleColor === c
                                                ? 'ring-2 ring-[var(--crm-text)] ring-offset-2 ring-offset-[var(--crm-surface)]'
                                                : 'opacity-80 hover:opacity-100'
                                        }`}
                                        style={{ backgroundColor: c }}
                                        aria-label={`Select color ${c}`}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Grouped Privilege Checkboxes */}
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Grouped Privileges ({rolePermissions.length}{' '}
                                    / {allPermissionKeys.length})
                                </h3>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Toggle individual keys or select entire
                                    modules at once.
                                </p>
                            </div>

                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={rolePermFilter}
                                    onChange={(e) =>
                                        setRolePermFilter(e.target.value)
                                    }
                                    placeholder="Filter privileges..."
                                    className="h-8 w-48 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-2.5 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>
                        </div>

                        <div className="space-y-3">
                            {filteredRoleModalGroups.map((group) => {
                                const keys = group.permissions.map((p) => p.key);
                                const selectedCount = keys.filter((k) =>
                                    rolePermissions.includes(k),
                                ).length;
                                const allSelected =
                                    keys.length > 0 &&
                                    selectedCount === keys.length;

                                return (
                                    <div
                                        key={getGroupTitle(group)}
                                        className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5"
                                    >
                                        <div className="mb-2.5 flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                    {getGroupTitle(group)}
                                                </span>
                                                <Badge variant="neutral">
                                                    {selectedCount}/{keys.length}
                                                </Badge>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleModulePermissions(
                                                        group,
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <CheckSquare className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                {allSelected
                                                    ? 'Clear Module'
                                                    : 'Select All'}
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                            {group.permissions.map((perm) => {
                                                const checked =
                                                    rolePermissions.includes(
                                                        perm.key,
                                                    );
                                                return (
                                                    <label
                                                        key={perm.key}
                                                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 transition ${
                                                            checked
                                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface)]'
                                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface)]/70 hover:border-[var(--crm-border-strong)]'
                                                        }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() =>
                                                                toggleRolePermission(
                                                                    perm.key,
                                                                )
                                                            }
                                                            className="mt-0.5 h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="text-[13px] font-medium text-[var(--crm-text)]">
                                                                {perm.label}
                                                            </div>
                                                            <div className="font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                                {perm.key}
                                                            </div>
                                                        </div>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Modal 2: Inspect Role Permission Matrix */}
            <Modal
                open={Boolean(inspectingRole)}
                onClose={() => setInspectingRole(null)}
                title={
                    inspectingRole
                        ? `${inspectingRole.name} — Privilege Matrix`
                        : ''
                }
                subtitle={
                    inspectingRole?.description ||
                    'Full read-only breakdown of privileges included in this role.'
                }
                maxWidth="2xl"
                footer={
                    <>
                        {canManageRoles && inspectingRole && (
                            <button
                                type="button"
                                onClick={() => {
                                    const target = inspectingRole;
                                    setInspectingRole(null);
                                    openCloneRoleModal(target);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Copy className="h-3.5 w-3.5" />
                                Clone as Custom Role
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setInspectingRole(null)}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-medium text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Done
                        </button>
                    </>
                }
            >
                {inspectingRole && (
                    <div className="space-y-3">
                        {permissionGroups.map((group) => (
                            <div
                                key={getGroupTitle(group)}
                                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3.5"
                            >
                                <h4 className="mb-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                    {getGroupTitle(group)}
                                </h4>
                                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                    {group.permissions.map((perm) => {
                                        const granted =
                                            inspectingRole.base_role ===
                                                'owner' ||
                                            inspectingRole.permissions.includes(
                                                '*',
                                            ) ||
                                            inspectingRole.permissions.includes(
                                                perm.key,
                                            );
                                        return (
                                            <div
                                                key={perm.key}
                                                className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px]"
                                            >
                                                <div className="min-w-0 pr-2">
                                                    <div className="truncate font-medium text-[var(--crm-text)]">
                                                        {perm.label}
                                                    </div>
                                                    <div className="font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                        {perm.key}
                                                    </div>
                                                </div>
                                                {granted ? (
                                                    <Badge variant="emerald">
                                                        Granted
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="neutral">
                                                        Off
                                                    </Badge>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Modal>

            {/* Modal 3: Delete Custom Role Confirmation */}
            <Modal
                open={Boolean(deletingRole)}
                onClose={() => setDeletingRole(null)}
                title="Delete Custom Role"
                subtitle="Members currently assigned this role will revert to their base role defaults."
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingRole(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleDeleteRole}
                            disabled={roleDeleting}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D72C0D] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            {roleDeleting ? 'Deleting...' : 'Delete Role'}
                        </button>
                    </>
                }
            >
                <div className="flex items-start gap-3 text-[14px] text-[var(--crm-text)]">
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#D72C0D]" />
                    <p>
                        Are you sure you want to delete{' '}
                        <strong className="font-semibold">
                            {deletingRole?.name}
                        </strong>
                        ? Any per-member Allow/Deny overrides remain intact,
                        while the role assignment itself is cleared.
                    </p>
                </div>
            </Modal>

            {/* Slide-Over Drawer: Configure Member Privileges & Live Preview */}
            {editingMember && (
                <div
                    className="fixed inset-0 z-50 flex justify-end"
                    role="dialog"
                    aria-modal="true"
                >
                    <div
                        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
                        onClick={() => setEditingMember(null)}
                    />
                    <div className="crm-main-canvas relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl">
                        {/* Drawer Header */}
                        <div className="flex items-start justify-between gap-4 border-b border-[var(--crm-border)] px-6 py-4">
                            <div className="flex items-center gap-3">
                                <div
                                    className="flex h-10 w-10 items-center justify-center rounded-lg text-sm font-semibold text-white"
                                    style={{
                                        backgroundColor:
                                            editingMember.avatar_color ||
                                            '#008060',
                                    }}
                                >
                                    {editingMember.name[0]?.toUpperCase()}
                                </div>
                                <div>
                                    <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                        Configure Privileges —{' '}
                                        {editingMember.name}
                                    </h2>
                                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                                        {editingMember.email}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingMember(null)}
                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                aria-label="Close panel"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Drawer Body */}
                        <form
                            id="member-privileges-form"
                            onSubmit={handleSaveMemberPrivileges}
                            className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
                        >
                            {/* Base Role & Custom Role */}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>Base Role</label>
                                    <select
                                        value={memberBaseRole}
                                        disabled={
                                            editingMember.base_role ===
                                                'owner' && !isOwner
                                        }
                                        onChange={(e) =>
                                            setMemberBaseRole(
                                                e.target.value as OrgRole,
                                            )
                                        }
                                        className={inputCls}
                                    >
                                        {isOwner && (
                                            <option value="owner">owner</option>
                                        )}
                                        <option value="admin">admin</option>
                                        <option value="member">member</option>
                                        <option value="viewer">viewer</option>
                                    </select>
                                </div>

                                <div>
                                    <label className={labelCls}>
                                        Custom Role
                                    </label>
                                    <select
                                        value={memberCustomRoleId}
                                        disabled={memberBaseRole === 'owner'}
                                        onChange={(e) =>
                                            setMemberCustomRoleId(
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    >
                                        <option value="">
                                            None (Use base role defaults)
                                        </option>
                                        {customRoles.map((role) => (
                                            <option
                                                key={role.id ?? role.slug}
                                                value={role.id ?? ''}
                                            >
                                                {role.name} ({role.base_role})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Live Effective Permission Preview */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <ShieldCheck className="h-4 w-4 text-[var(--crm-accent)]" />
                                        <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                            Live Effective Permission Preview
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {memberBaseRole === 'owner' ? (
                                            <Badge variant="amber">
                                                Owner — Full Access (*)
                                            </Badge>
                                        ) : (
                                            <>
                                                <Badge variant="indigo">
                                                    {
                                                        liveEffectivePermissions.length
                                                    }{' '}
                                                    Effective Keys
                                                </Badge>
                                                {memberAllow.length > 0 && (
                                                    <Badge variant="emerald">
                                                        +{memberAllow.length}{' '}
                                                        Allow
                                                    </Badge>
                                                )}
                                                {memberDeny.length > 0 && (
                                                    <Badge variant="rose">
                                                        -{memberDeny.length}{' '}
                                                        Deny
                                                    </Badge>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </div>

                                {memberBaseRole !== 'owner' && (
                                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                                        {liveEffectivePermissions.length ===
                                        0 ? (
                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                No privileges active.
                                            </span>
                                        ) : (
                                            liveEffectivePermissions
                                                .slice(0, 18)
                                                .map((key) => {
                                                    const isAdded =
                                                        memberAllow.includes(
                                                            key,
                                                        ) &&
                                                        !memberBaselinePermissions.has(
                                                            key,
                                                        );
                                                    return (
                                                        <span
                                                            key={key}
                                                            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                                                                isAdded
                                                                    ? 'border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)]'
                                                            }`}
                                                        >
                                                            {key}
                                                        </span>
                                                    );
                                                })
                                        )}
                                        {liveEffectivePermissions.length >
                                            18 && (
                                            <span className="px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                +
                                                {liveEffectivePermissions.length -
                                                    18}{' '}
                                                more
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Per-member Allow / Deny Overrides */}
                            {memberBaseRole === 'owner' ? (
                                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4 text-[13px] text-[var(--crm-text-muted)]">
                                    Workspace owners always retain full
                                    unrestricted access (`*`). Change the base
                                    role to Admin, Member, or Viewer to apply
                                    custom roles or per-member overrides.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                Per-Member Allow / Deny Overrides
                                            </h3>
                                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                Override inherited role
                                                privileges for this user only.
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {(memberAllow.length > 0 ||
                                                memberDeny.length > 0) && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMemberAllow([]);
                                                        setMemberDeny([]);
                                                    }}
                                                    className="rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    Reset Overrides
                                                </button>
                                            )}
                                            <div className="relative">
                                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                                <input
                                                    type="text"
                                                    value={memberPermFilter}
                                                    onChange={(e) =>
                                                        setMemberPermFilter(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Filter keys..."
                                                    className="h-8 w-44 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-2.5 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {filteredMemberModalGroups.map((group) => (
                                        <div
                                            key={getGroupTitle(group)}
                                            className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3.5"
                                        >
                                            <h4 className="mb-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                                {getGroupTitle(group)}
                                            </h4>
                                            <div className="divide-y divide-[var(--crm-border)] rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)]">
                                                {group.permissions.map(
                                                    (perm) => {
                                                        const state =
                                                            getMemberOverrideState(
                                                                perm.key,
                                                            );
                                                        const inherited =
                                                            memberBaselinePermissions.has(
                                                                perm.key,
                                                            );

                                                        return (
                                                            <div
                                                                key={perm.key}
                                                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                                                            >
                                                                <div className="min-w-0">
                                                                    <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--crm-text)]">
                                                                        <span>
                                                                            {
                                                                                perm.label
                                                                            }
                                                                        </span>
                                                                        <span
                                                                            className={`text-[11px] font-normal ${
                                                                                inherited
                                                                                    ? 'text-[var(--crm-accent)]'
                                                                                    : 'text-[var(--crm-text-muted)]'
                                                                            }`}
                                                                        >
                                                                            (
                                                                            {inherited
                                                                                ? 'Inherited: On'
                                                                                : 'Inherited: Off'}
                                                                            )
                                                                        </span>
                                                                    </div>
                                                                    <div className="font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                                        {
                                                                            perm.key
                                                                        }
                                                                    </div>
                                                                </div>

                                                                <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-0.5 text-[12px] font-medium">
                                                                    {(
                                                                        [
                                                                            'inherit',
                                                                            'allow',
                                                                            'deny',
                                                                        ] as const
                                                                    ).map(
                                                                        (
                                                                            opt,
                                                                        ) => {
                                                                            const active =
                                                                                state ===
                                                                                opt;
                                                                            const activeCls =
                                                                                opt ===
                                                                                'allow'
                                                                                    ? 'bg-[#CDFEE1] text-[#0C5132] dark:bg-emerald-500/25 dark:text-emerald-300'
                                                                                    : opt ===
                                                                                        'deny'
                                                                                      ? 'bg-[#FEE8EB] text-[#8E1F0B] dark:bg-rose-500/25 dark:text-rose-300'
                                                                                      : 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xs';

                                                                            return (
                                                                                <button
                                                                                    key={
                                                                                        opt
                                                                                    }
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        setMemberOverrideState(
                                                                                            perm.key,
                                                                                            opt,
                                                                                        )
                                                                                    }
                                                                                    className={`rounded-md px-2.5 py-1 capitalize transition ${
                                                                                        active
                                                                                            ? activeCls
                                                                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                                                    }`}
                                                                                >
                                                                                    {
                                                                                        opt
                                                                                    }
                                                                                </button>
                                                                            );
                                                                        },
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    },
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </form>

                        {/* Drawer Footer */}
                        <div className="flex items-center justify-end gap-3 border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-6 py-4">
                            <button
                                type="button"
                                onClick={() => setEditingMember(null)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                form="member-privileges-form"
                                disabled={memberSaving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Check className="h-4 w-4" />
                                {memberSaving
                                    ? 'Saving...'
                                    : 'Save Member Privileges'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
