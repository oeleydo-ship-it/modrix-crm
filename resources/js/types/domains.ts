export type WorkspaceDomainType = 'subdomain' | 'custom_domain';

export type WorkspaceDomainStatus =
    | 'pending_dns'
    | 'verifying'
    | 'active'
    | 'failed';

export type WorkspaceDomainSslStatus = 'pending' | 'active' | 'failed';

export interface WorkspaceDomain {
    id: number;
    org_id: number;
    type: WorkspaceDomainType;
    domain: string;
    subdomain_label: string | null;
    status: WorkspaceDomainStatus;
    ssl_status: WorkspaceDomainSslStatus;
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

export interface DomainConfig {
    base_domain: string;
    cname_target: string;
    cloudflare_enabled: boolean;
    cloudflare_mode: 'sandbox' | 'live';
}

export interface SubdomainAvailabilityResult {
    available: boolean;
    subdomain: string;
    full_domain: string;
    message: string;
}
