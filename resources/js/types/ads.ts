export type AdPlatform = 'meta' | 'google';
export type AdConnectionMode = 'superadmin' | 'custom';
export type AdCampaignObjective =
    | 'leads'
    | 'traffic'
    | 'conversions'
    | 'awareness'
    | 'sales';
export type AdCampaignStatus =
    | 'draft'
    | 'active'
    | 'paused'
    | 'completed'
    | 'archived';

export interface PlatformAdsSummary {
    enabled: boolean;
    allow_workspace_custom_credentials: boolean;
    default_attribution_window_days: number;
    meta_enabled: boolean;
    meta_configured: boolean;
    meta_oauth_ready?: boolean;
    meta_app_id: string;
    meta_marketing_api_version: string;
    google_enabled: boolean;
    google_configured: boolean;
    google_oauth_ready?: boolean;
    google_client_id: string;
    google_manager_customer_id: string;
}

export interface AdWebsiteRecord {
    id: number;
    org_id: number;
    name: string;
    domain: string;
    website_url: string;
    tracking_key: string;
    verification_token: string;
    is_verified: boolean;
    verified_at: string | null;
    meta_pixel_id: string | null;
    meta_capi_enabled: boolean;
    meta_test_event_code: string | null;
    google_tag_id: string | null;
    google_conversion_label: string | null;
    auto_capture_leads: boolean;
    default_lead_status: 'new' | 'contacted' | 'qualified' | 'customer';
    default_contact_list_id: number | null;
    default_contact_list?: { id: number; name: string; color: string } | null;
    default_owner_id: number | null;
    default_owner?: { id: number; name: string; avatar_color: string | null } | null;
    auto_create_deal: boolean;
    default_deal_value: string | number;
    status: 'active' | 'paused';
    events_count: number;
    leads_captured: number;
    last_event_at: string | null;
    embed_snippet?: string;
    pixel_script_url?: string;
    tracking_endpoint?: string;
    google_lead_webhook_url?: string;
}

export interface AdAccountRecord {
    id: number;
    org_id: number;
    ad_website_id: number | null;
    website?: { id: number; name: string; domain: string } | null;
    platform: AdPlatform;
    connection_mode: AdConnectionMode;
    name: string;
    external_account_id: string;
    currency: string;
    timezone: string;
    pixel_or_tag_id: string | null;
    status: 'connected' | 'paused' | 'error';
    last_synced_at: string | null;
    last_error: string | null;
    has_custom_token: boolean;
    token_preview: string;
}

export interface AdCampaignRecord {
    id: number;
    org_id: number;
    ad_account_id: number | null;
    ad_website_id: number | null;
    ad_account?: {
        id: number;
        name: string;
        platform: AdPlatform;
        external_account_id: string;
    } | null;
    website?: {
        id: number;
        name: string;
        domain: string;
        website_url: string;
    } | null;
    platform: AdPlatform;
    external_campaign_id: string | null;
    name: string;
    objective: AdCampaignObjective;
    status: AdCampaignStatus;
    budget_type: 'daily' | 'lifetime';
    budget_amount: string | number;
    currency: string;
    target_url: string | null;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
    utm_content: string | null;
    ad_headline: string | null;
    ad_primary_text: string | null;
    call_to_action: string | null;
    targeting_summary: AdTargetingSummary | null;
    start_date: string | null;
    end_date: string | null;
    impressions: number;
    clicks: number;
    spend: string | number;
    conversions: number;
    leads_count: number;
    revenue_attributed: string | number;
    last_synced_at: string | null;
}

export interface AdConversionEventRecord {
    id: number;
    org_id: number;
    ad_website_id: number | null;
    ad_campaign_id: number | null;
    contact_id: number | null;
    deal_id: number | null;
    platform: 'meta' | 'google' | 'website';
    event_name: string;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
    gclid: string | null;
    fbclid: string | null;
    page_url: string | null;
    conversion_value: string | number;
    currency: string;
    capi_forwarded: boolean;
    google_ec_forwarded: boolean;
    occurred_at: string | null;
    website?: { id: number; name: string; domain: string } | null;
    campaign?: { id: number; name: string; platform: AdPlatform } | null;
    contact?: { id: number; name: string; email: string | null; is_lead: boolean } | null;
    deal?: { id: number; title: string; stage: string; value: string | number } | null;
}

export interface AdCopyVariant {
    angle: string;
    headline: string;
    primary_text: string;
    call_to_action: string;
}

export interface AdAudienceSyncRecord {
    id: number;
    org_id: number;
    contact_list_id: number;
    ad_account_id: number;
    platform: AdPlatform;
    audience_name: string;
    external_audience_id: string | null;
    matched_count: number;
    status: string;
    last_error: string | null;
    synced_at: string | null;
    contact_list?: { id: number; name: string; color: string } | null;
    ad_account?: { id: number; name: string; platform: AdPlatform } | null;
}

export interface AdChannelBreakdown {
    platform: AdPlatform;
    campaignsCount: number;
    spend: number;
    impressions: number;
    clicks: number;
    ctr: number;
    leads: number;
    cpl: number;
    revenue: number;
    roas: number;
}

export interface AdsManagementPageProps {
    websites: AdWebsiteRecord[];
    accounts: AdAccountRecord[];
    campaigns: AdCampaignRecord[];
    events: AdConversionEventRecord[];
    contactLists: Array<{
        id: number;
        name: string;
        color: string;
        audience_type: string;
        contacts_count?: number;
    }>;
    members: Array<{
        id: number;
        name: string;
        email: string;
        avatar_color: string | null;
    }>;
    audienceSyncs: AdAudienceSyncRecord[];
    channelBreakdown: AdChannelBreakdown[];
    platformAds: PlatformAdsSummary;
    initialTab: 'campaigns' | 'websites' | 'accounts' | 'events' | 'utm';
    kpis: {
        totalSpend: number;
        totalImpressions: number;
        totalClicks: number;
        ctr: number;
        avgCpc: number;
        avgCpl: number;
        totalLeads: number;
        totalConversions: number;
        totalRevenue: number;
        roas: number;
        activeCampaigns: number;
        verifiedWebsites: number;
        connectedAccounts: number;
    };
}

export type AdGeoCityTarget = {
    name: string;
    country_code: string;
    radius_km: number;
};

export interface AdTargetingSummary {
    [key: string]:
        | string
        | number
        | boolean
        | null
        | undefined
        | string[]
        | AdGeoCityTarget[];
    locations?: string;
    geo_countries?: string[];
    geo_cities?: AdGeoCityTarget[];
    geo_excluded_countries?: string[];
    geo_excluded_cities?: AdGeoCityTarget[];
    geo_presence_type?: 'living_or_recently_in' | 'living_in' | 'recently_in' | 'traveling_in';
    languages?: string;
    audience_interests?: string;
    audience_funnel_stage?: 'prospecting' | 'retargeting' | 'lookalike' | 'retention';
    audience_segments?: string[];
    keywords?: string;
    match_type?: 'broad' | 'phrase' | 'exact';
    negative_keywords?: string;
    age_range?: string;
    age_min?: number;
    age_max?: number;
    gender?: 'all' | 'male' | 'female';
    bid_strategy?: 'lowest_cost' | 'cost_cap' | 'bid_cap' | 'target_cpa' | 'maximize_conversions' | 'target_roas';
    bid_amount?: number | string | null;
    daily_spend_cap?: number | string | null;
    conversion_event?: string;
    attribution_window?: string;
    frequency_cap?: string;
    placements?: string[];
    devices?: 'all' | 'mobile' | 'desktop';
    ad_scheduling?: 'always' | 'business_hours';
    creative_format?: 'single_image' | 'video' | 'carousel' | 'responsive_search';
    media_url?: string;
    display_path?: string;
    secondary_headline?: string;
    description_line_2?: string;
    retargeting_list_id?: number | null;
    excluded_list_id?: number | null;
    lookalike_pct?: number | string | null;
    utm_term?: string;
}

export interface AdCampaignFormPageProps {
    campaign: AdCampaignRecord | null;
    defaultPlatform: AdPlatform;
    orgName: string;
    websites: AdWebsiteRecord[];
    accounts: AdAccountRecord[];
    contactLists: Array<{
        id: number;
        name: string;
        color: string;
        audience_type: string;
        contacts_count?: number;
    }>;
    platformAds: PlatformAdsSummary;
}
