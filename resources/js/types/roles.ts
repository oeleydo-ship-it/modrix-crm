import type { OrgRole } from '@/types';

export interface PermissionItem {
    key: string;
    label: string;
    description?: string;
}

export interface PermissionGroup {
    group: string;
    description?: string;
    permissions: PermissionItem[];
}

export interface CustomRoleRecord {
    id: number | null;
    org_id?: number | null;
    name: string;
    slug: string;
    description: string | null;
    base_role: OrgRole;
    permissions: string[];
    is_system: boolean;
    color: string;
    members_count?: number;
    created_at?: string | null;
    updated_at?: string | null;
}

export interface CustomPermissionOverrides {
    allow?: string[];
    deny?: string[];
}

export interface CustomRoleSummary {
    id: number;
    name: string;
    slug: string;
    color: string;
    base_role: OrgRole;
    permissions?: string[];
}

export interface MemberAccessRecord {
    id: number;
    name: string;
    email: string;
    avatar_color: string;
    title: string | null;
    base_role: OrgRole;
    pivot?: {
        role: OrgRole;
        custom_role_id: number | null;
        custom_permissions: CustomPermissionOverrides;
    };
    custom_role_id: number | null;
    custom_role: CustomRoleSummary | null;
    custom_permissions: CustomPermissionOverrides | null;
    effective_permissions: string[];
}

export type BaseRoleDefaultsMap = Record<OrgRole, string[]>;
