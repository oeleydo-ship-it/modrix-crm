import type { OrganizationPlan, OrgRole } from '@/types';

export type WorkspaceStatus = 'active' | 'suspended';
export type UserStatus = 'active' | 'suspended';
export type DomainType = 'subdomain' | 'custom_domain';
export type DomainStatus = 'pending_dns' | 'verifying' | 'active' | 'failed';
export type DomainSslStatus = 'pending' | 'active' | 'failed';

export interface PlatformBranding {
    app_name: string;
    tagline?: string | null;
    logo_url?: string | null;
    dark_logo_url?: string | null;
    favicon_url?: string | null;
    base_domain?: string | null;
}

export interface WorkspaceDomainItem {
    id: number;
    org_id: number;
    type: DomainType;
    domain: string;
    subdomain_label: string | null;
    status: DomainStatus;
    ssl_status: DomainSslStatus;
    cloudflare_record_id?: string | null;
    cloudflare_hostname_id?: string | null;
    cname_target?: string | null;
    txt_name?: string | null;
    txt_value?: string | null;
    error_message?: string | null;
    last_checked_at?: string | null;
    verified_at?: string | null;
    is_primary: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface SuperAdminWorkspace {
    id: number;
    name: string;
    slug: string;
    plan: OrganizationPlan;
    status: WorkspaceStatus;
    subdomain: string | null;
    custom_domain: string | null;
    logo_url: string | null;
    seats_limit: number;
    ai_credits_used: number;
    ai_credits_limit: number;
    suspended_at: string | null;
    users_count: number;
    domains_count: number;
    contacts_count?: number;
    deals_count?: number;
    projects_count?: number;
    tickets_count?: number;
    created_at?: string;
    domains?: WorkspaceDomainItem[];
    users?: Array<{
        id: number;
        name: string;
        email: string;
        avatar_color?: string;
        last_login_at?: string | null;
        pivot?: {
            role: OrgRole;
        };
    }>;
}

export interface SuperAdminUserOrgMembership {
    id: number;
    name: string;
    slug: string;
    plan?: OrganizationPlan;
    pivot: {
        org_id: number;
        user_id: number;
        role: OrgRole;
    };
}

export interface SuperAdminUser {
    id: number;
    name: string;
    email: string;
    is_superadmin: boolean;
    status: UserStatus;
    avatar_color: string;
    title: string | null;
    last_login_at: string | null;
    email_verified_at?: string | null;
    suspended_at: string | null;
    organizations_count: number;
    created_at?: string;
    organizations?: SuperAdminUserOrgMembership[];
}

export interface SuperAdminDashboardKpis {
    total_workspaces: number;
    active_workspaces: number;
    suspended_workspaces: number;
    total_users: number;
    active_users: number;
    suspended_users: number;
    superadmin_users: number;
    verified_custom_domains: number;
    active_subdomains: number;
    total_ai_credits_used: number;
    total_ai_credits_limit: number;
    total_contacts?: number;
    total_deals?: number;
    total_pipeline_value?: number;
    total_projects?: number;
    total_tickets?: number;
    new_workspaces_30d?: number;
    new_users_30d?: number;
    estimated_mrr?: number;
}

export interface SuperAdminPlanBreakdownItem {
    plan: OrganizationPlan;
    count: number;
}

export interface SuperAdminGrowthPoint {
    month: string;
    short_month: string;
    workspaces: number;
    users: number;
}

export interface SuperAdminSystemHealth {
    db_healthy: boolean;
    php_version: string;
    laravel_version: string;
    queue_connection: string;
    cache_driver: string;
    pending_jobs: number;
    failed_jobs: number;
    integrations: {
        smtp: boolean;
        ai: boolean;
        cloudflare: boolean;
        payments: boolean;
    };
}

export interface SuperAdminAuditItem {
    id: number;
    org_id: number | null;
    org_name: string;
    action: string;
    resource_type: string;
    resource_id: number | null;
    metadata?: Record<string, unknown> | null;
    actor?: {
        id: number;
        name: string;
        email: string;
        avatar_color?: string;
    } | null;
    created_at: string | null;
}

export interface SuperAdminDashboardProps {
    kpis: SuperAdminDashboardKpis;
    planBreakdown: SuperAdminPlanBreakdownItem[];
    growthSeries?: SuperAdminGrowthPoint[];
    systemHealth?: SuperAdminSystemHealth;
    recentWorkspaces: SuperAdminWorkspace[];
    recentUsers: SuperAdminUser[];
    recentAuditLogs?: SuperAdminAuditItem[];
}

export interface PaginatorLink {
    url: string | null;
    label: string;
    active: boolean;
}

export interface PaginatedResult<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    links: PaginatorLink[];
}

export interface SuperAdminWorkspacesProps {
    workspaces: PaginatedResult<SuperAdminWorkspace>;
    filters: {
        search?: string;
        plan?: string;
        status?: string;
    };
    users: Array<{
        id: number;
        name: string;
        email: string;
    }>;
    baseDomain: string;
}

export interface SuperAdminUsersProps {
    users: PaginatedResult<SuperAdminUser>;
    filters: {
        search?: string;
        role?: string;
        status?: string;
    };
    organizations: Array<{
        id: number;
        name: string;
        slug: string;
    }>;
}

export interface PlatformGeneralSettings {
    platform_name: string;
    tagline: string;
    base_domain: string;
    support_email: string;
    default_plan: OrganizationPlan;
    allow_registration: boolean;
    require_email_verification: boolean;
    maintenance_mode: boolean;
    maintenance_message: string;
    default_currency: string;
    default_timezone: string;
}

export interface PlatformBrandingAssets {
    logo_light_url: string | null;
    logo_dark_url: string | null;
    favicon_url: string | null;
}

export interface PlatformSmtpSettings {
    mailer: string;
    host: string;
    port: number | string;
    encryption: string;
    username: string;
    has_password: boolean;
    password_preview: string;
    from_address: string;
    from_name: string;
}

export interface PlatformPlanConfig {
    key?: 'free' | 'pro' | 'enterprise';
    id?: 'free' | 'pro' | 'enterprise';
    name?: string;
    tagline?: string;
    price_monthly: number | string;
    price_yearly: number | string;
    seats_limit: number | string;
    ai_credits_limit: number | string;
    contacts_limit?: number | string;
    companies_limit?: number | string;
    deals_limit?: number | string;
    quotes_limit?: number | string;
    projects_limit?: number | string;
    tasks_limit?: number | string;
    properties_limit?: number | string;
    badge?: string;
    highlighted?: boolean;
    is_active?: boolean;
    gates?: Record<string, boolean>;
    features?: string[];
}

export interface PlatformPaymentSettings {
    default_gateway: 'stripe' | 'paypal' | 'razorpay' | 'manual';
    currency: string;
    stripe: {
        enabled: boolean;
        mode: 'test' | 'live';
        publishable_key: string;
        has_secret: boolean;
        secret_preview: string;
        has_webhook_secret: boolean;
        webhook_secret_preview: string;
    };
    paypal: {
        enabled: boolean;
        mode: 'sandbox' | 'live';
        client_id: string;
        has_secret: boolean;
        secret_preview: string;
    };
    razorpay: {
        enabled: boolean;
        mode: 'test' | 'live';
        key_id: string;
        has_secret: boolean;
        secret_preview: string;
    };
    manual: {
        enabled: boolean;
        instructions: string;
    };
    plans: {
        free: PlatformPlanConfig;
        pro: PlatformPlanConfig;
        enterprise: PlatformPlanConfig;
    };
}

export interface PlatformCloudflareSettings {
    enabled: boolean;
    mode: 'sandbox' | 'live';
    has_api_token: boolean;
    api_token_preview: string;
    zone_id: string;
    account_id: string;
    base_domain: string;
    cname_target: string;
    fallback_origin: string;
    subdomain_ip: string;
    proxied: boolean;
    ssl_mode: 'flexible' | 'full' | 'strict' | 'off';
}

export type AiProviderId = 'claude' | 'openai' | 'deepseek' | 'kimi' | 'gemini';

export interface PlatformAiProviderConfig {
    id: AiProviderId;
    name: string;
    description: string;
    enabled: boolean;
    model: string;
    default_model: string;
    suggested_models: string[];
    base_url: string;
    default_base_url: string;
    has_key: boolean;
    key_preview: string;
}

export interface PlatformAiSettings {
    enabled: boolean;
    default_provider: AiProviderId;
    allow_workspace_override: boolean;
    temperature: number;
    max_tokens: number;
    system_prompt_prefix: string;
    providers: PlatformAiProviderConfig[];
}

export interface SuperAdminAiTestResult {
    ok: boolean;
    provider: string;
    model: string;
    reply?: string | null;
    latency_ms?: number | null;
    error?: string | null;
}

export interface SuperAdminOAuthSettings {
    google_enabled: boolean;
    google_client_id: string;
    google_client_secret?: string;
    has_google_secret?: boolean;
    google_secret_preview?: string;
    google_login_enabled: boolean;
    google_sync_enabled: boolean;
    outlook_enabled: boolean;
    outlook_client_id: string;
    outlook_client_secret?: string;
    has_outlook_secret?: boolean;
    outlook_secret_preview?: string;
    outlook_tenant_id: string;
    outlook_login_enabled: boolean;
    outlook_sync_enabled: boolean;
    zoom_enabled?: boolean;
    zoom_client_id?: string;
    zoom_client_secret?: string;
    zoom_has_secret?: boolean;
    zoom_client_secret_preview?: string;
    zoom_configured?: boolean;
}

export interface SuperAdminOAuthCallbacks {
    google_login: string;
    google_sync: string;
    outlook_login: string;
    outlook_sync: string;
    zoom_sync?: string;
}

export interface PlatformAdsSettings {
    enabled: boolean;
    allow_workspace_custom_credentials: boolean;
    default_attribution_window_days: number;
    meta_enabled: boolean;
    meta_app_id: string;
    meta_has_app_secret: boolean;
    meta_app_secret_preview: string;
    meta_marketing_api_version: string;
    meta_has_system_user_token: boolean;
    meta_system_user_token_preview: string;
    meta_has_webhook_verify_token: boolean;
    meta_webhook_verify_token_preview: string;
    meta_configured: boolean;
    google_enabled: boolean;
    google_has_developer_token: boolean;
    google_developer_token_preview: string;
    google_client_id: string;
    google_has_client_secret: boolean;
    google_client_secret_preview: string;
    google_manager_customer_id: string;
    google_has_refresh_token: boolean;
    google_refresh_token_preview: string;
    google_configured: boolean;
}

export interface SuperAdminAdsTestResult {
    ok: boolean;
    platform: 'meta' | 'google';
    details?: string;
    latency_ms?: number;
    error?: string | null;
}

export interface SuperAdminSettingsProps {
    general: PlatformGeneralSettings;
    branding: PlatformBrandingAssets;
    smtp: PlatformSmtpSettings;
    payment: PlatformPaymentSettings;
    plans?: {
        free: PlatformPlanConfig;
        pro: PlatformPlanConfig;
        enterprise: PlatformPlanConfig;
    };
    planStats?: Record<string, number>;
    cloudflare: PlatformCloudflareSettings;
    ai?: PlatformAiSettings;
    ads?: PlatformAdsSettings;
    adsWebhooks?: {
        meta_lead_webhook: string;
        meta_oauth_callback?: string;
        google_oauth_callback?: string;
    };
    oauth?: SuperAdminOAuthSettings;
    oauthCallbacks?: SuperAdminOAuthCallbacks;
}
