import React, { useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    BarChart3,
    Check,
    CheckCircle2,
    Code2,
    Copy,
    CopyPlus,
    Download,
    Edit3,
    ExternalLink,
    FlaskConical,
    Globe,
    KeyRound,
    Link2,
    Megaphone,
    MousePointerClick,
    Pause,
    Play,
    Plus,
    RefreshCw,
    RotateCw,
    Search,
    Send,
    ShieldCheck,
    Trash2,
    TrendingUp,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type {
    AdAccountRecord,
    AdCampaignRecord,
    AdCampaignStatus,
    AdConnectionMode,
    AdPlatform,
    AdWebsiteRecord,
    AdsManagementPageProps,
} from '@/types/ads';

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelCls = 'mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]';

const formatCurrency = (val: number | string | null | undefined, currency = 'USD') => {
    const num = Number(val ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency || 'USD',
        maximumFractionDigits: 2,
    }).format(Number.isNaN(num) ? 0 : num);
};

const formatInt = (val: number | string | null | undefined) =>
    new Intl.NumberFormat('en-US').format(Number(val ?? 0) || 0);

function PlatformPill({ platform }: { platform: string }) {
    if (platform === 'meta') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                Meta / FB Ads
            </span>
        );
    }
    if (platform === 'google') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                Google Ads
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--crm-text)]">
            Website Pixel
        </span>
    );
}

export default function AdsIndex({
    websites,
    accounts,
    campaigns,
    events,
    contactLists,
    members = [],
    audienceSyncs = [],
    channelBreakdown = [],
    platformAds,
    initialTab,
    kpis,
}: AdsManagementPageProps) {
    const { auth, currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const isSuperAdmin = Boolean(auth.user?.is_superadmin);

    const [activeTab, setActiveTab] = useState<'campaigns' | 'websites' | 'accounts' | 'events' | 'utm'>(
        initialTab || 'campaigns',
    );
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const copyText = (key: string, text: string) => {
        navigator.clipboard?.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 1800);
    };

    // Campaigns Filter, Status & Sort
    const [campPlatformFilter, setCampPlatformFilter] = useState<'all' | AdPlatform>('all');
    const [campStatusFilter, setCampStatusFilter] = useState<'all' | AdCampaignStatus>('all');
    const [campSort, setCampSort] = useState<'newest' | 'spend' | 'leads' | 'roas'>('newest');
    const [campSearch, setCampSearch] = useState('');

    // Website Modal State
    const [siteModalOpen, setSiteModalOpen] = useState(false);
    const [editingSite, setEditingSite] = useState<AdWebsiteRecord | null>(null);
    const [wName, setWName] = useState('');
    const [wUrl, setWUrl] = useState('');
    const [wDomain, setWDomain] = useState('');
    const [wMetaPixelId, setWMetaPixelId] = useState('');
    const [wMetaCapi, setWMetaCapi] = useState(false);
    const [wMetaTestCode, setWMetaTestCode] = useState('');
    const [wGoogleTagId, setWGoogleTagId] = useState('');
    const [wGoogleLabel, setWGoogleLabel] = useState('');
    const [wAutoCapture, setWAutoCapture] = useState(true);
    const [wLeadStatus, setWLeadStatus] = useState<'new' | 'contacted' | 'qualified' | 'customer'>('new');
    const [wListId, setWListId] = useState('');
    const [wDefaultOwnerId, setWDefaultOwnerId] = useState('');
    const [wAutoCreateDeal, setWAutoCreateDeal] = useState(false);
    const [wDefaultDealValue, setWDefaultDealValue] = useState('0');
    const [wSaving, setWSaving] = useState(false);
    const [wError, setWError] = useState<string | null>(null);

    // Snippet & Simulate Event Modals
    const [snippetSite, setSnippetSite] = useState<AdWebsiteRecord | null>(null);
    const [simSite, setSimSite] = useState<AdWebsiteRecord | null>(null);
    const [simEventName, setSimEventName] = useState('Lead');
    const [simPlatform, setSimPlatform] = useState<'meta' | 'google' | 'website'>('meta');
    const [simCampaignId, setSimCampaignId] = useState('');
    const [simLeadName, setSimLeadName] = useState('Sarah Connor');
    const [simLeadEmail, setSimLeadEmail] = useState('sarah.ads@example.com');
    const [simValue, setSimValue] = useState('150');
    const [simBusy, setSimBusy] = useState(false);

    // Ad Account Modal State
    const [accModalOpen, setAccModalOpen] = useState(false);
    const [editingAccount, setEditingAccount] = useState<AdAccountRecord | null>(null);
    const [aPlatform, setAPlatform] = useState<AdPlatform>('meta');
    const [aMode, setAMode] = useState<AdConnectionMode>('superadmin');
    const [aName, setAName] = useState('');
    const [aExternalId, setAExternalId] = useState('');
    const [aWebsiteId, setAWebsiteId] = useState('');
    const [aCurrency, setACurrency] = useState('USD');
    const [aPixelOrTag, setAPixelOrTag] = useState('');
    const [aAccessToken, setAAccessToken] = useState('');
    const [aRefreshToken, setARefreshToken] = useState('');
    const [aSaving, setASaving] = useState(false);
    const [aError, setAError] = useState<string | null>(null);

    // UTM Builder & Audience Sync State
    const [utmBaseUrl, setUtmBaseUrl] = useState(websites[0]?.website_url || 'https://example.com');
    const [utmSource, setUtmSource] = useState('facebook');
    const [utmMedium, setUtmMedium] = useState('paid_social');
    const [utmCampaignName, setUtmCampaignName] = useState('spring-launch');
    const [utmContent, setUtmContent] = useState('video-ad-1');
    const [syncListId, setSyncListId] = useState(contactLists[0] ? String(contactLists[0].id) : '');
    const [syncAccountId, setSyncAccountId] = useState(accounts[0] ? String(accounts[0].id) : '');
    const [syncAudienceName, setSyncAudienceName] = useState('');
    const [syncBusy, setSyncBusy] = useState(false);
    const [syncError, setSyncError] = useState<string | null>(null);
    const [replayingEventId, setReplayingEventId] = useState<number | null>(null);

    const generatedUtmUrl = useMemo(() => {
        const cleanBase = utmBaseUrl.trim() || 'https://example.com';
        const sep = cleanBase.includes('?') ? '&' : '?';
        const params = new URLSearchParams();
        if (utmSource.trim()) params.set('utm_source', utmSource.trim());
        if (utmMedium.trim()) params.set('utm_medium', utmMedium.trim());
        if (utmCampaignName.trim()) params.set('utm_campaign', utmCampaignName.trim());
        if (utmContent.trim()) params.set('utm_content', utmContent.trim());
        const q = params.toString();
        return q ? `${cleanBase}${sep}${q}` : cleanBase;
    }, [utmBaseUrl, utmSource, utmMedium, utmCampaignName, utmContent]);

    const filteredCampaigns = useMemo(() => {
        const q = campSearch.trim().toLowerCase();
        const rows = campaigns.filter((c) => {
            if (campPlatformFilter !== 'all' && c.platform !== campPlatformFilter) return false;
            if (campStatusFilter !== 'all' && c.status !== campStatusFilter) return false;
            if (!q) return true;
            return [c.name, c.utm_campaign, c.ad_headline, c.website?.domain]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(q);
        });
        if (campSort === 'spend') {
            return [...rows].sort((a, b) => Number(b.spend) - Number(a.spend));
        }
        if (campSort === 'leads') {
            return [...rows].sort((a, b) => b.leads_count - a.leads_count);
        }
        if (campSort === 'roas') {
            const getRoas = (c: AdCampaignRecord) =>
                Number(c.spend) > 0 ? Number(c.revenue_attributed) / Number(c.spend) : 0;
            return [...rows].sort((a, b) => getRoas(b) - getRoas(a));
        }
        return rows;
    }, [campaigns, campPlatformFilter, campStatusFilter, campSort, campSearch]);

    const openCreateWebsite = () => {
        setEditingSite(null);
        setWName('');
        setWUrl('');
        setWDomain('');
        setWMetaPixelId('');
        setWMetaCapi(false);
        setWMetaTestCode('');
        setWGoogleTagId('');
        setWGoogleLabel('');
        setWAutoCapture(true);
        setWLeadStatus('new');
        setWListId('');
        setWDefaultOwnerId('');
        setWAutoCreateDeal(false);
        setWDefaultDealValue('0');
        setWError(null);
        setSiteModalOpen(true);
    };

    const openEditWebsite = (site: AdWebsiteRecord) => {
        setEditingSite(site);
        setWName(site.name);
        setWUrl(site.website_url);
        setWDomain(site.domain);
        setWMetaPixelId(site.meta_pixel_id ?? '');
        setWMetaCapi(Boolean(site.meta_capi_enabled));
        setWMetaTestCode(site.meta_test_event_code ?? '');
        setWGoogleTagId(site.google_tag_id ?? '');
        setWGoogleLabel(site.google_conversion_label ?? '');
        setWAutoCapture(Boolean(site.auto_capture_leads));
        setWLeadStatus(site.default_lead_status ?? 'new');
        setWListId(site.default_contact_list_id ? String(site.default_contact_list_id) : '');
        setWDefaultOwnerId(site.default_owner_id ? String(site.default_owner_id) : '');
        setWAutoCreateDeal(Boolean(site.auto_create_deal));
        setWDefaultDealValue(String(site.default_deal_value ?? 0));
        setWError(null);
        setSiteModalOpen(true);
    };

    const submitWebsite = (e: React.FormEvent) => {
        e.preventDefault();
        if (!wName.trim() || !wUrl.trim()) {
            setWError('Website name and URL are required.');
            return;
        }
        setWSaving(true);
        setWError(null);
        const payload = {
            name: wName.trim(),
            website_url: wUrl.trim(),
            domain: wDomain.trim() || null,
            meta_pixel_id: wMetaPixelId.trim() || null,
            meta_capi_enabled: wMetaCapi,
            meta_test_event_code: wMetaTestCode.trim() || null,
            google_tag_id: wGoogleTagId.trim() || null,
            google_conversion_label: wGoogleLabel.trim() || null,
            auto_capture_leads: wAutoCapture,
            default_lead_status: wLeadStatus,
            default_contact_list_id: wListId ? Number(wListId) : null,
            default_owner_id: wDefaultOwnerId ? Number(wDefaultOwnerId) : null,
            auto_create_deal: wAutoCreateDeal,
            default_deal_value: Number(wDefaultDealValue || 0),
        };
        const opts = {
            preserveScroll: true,
            onSuccess: () => setSiteModalOpen(false),
            onError: (errs: Record<string, string>) => {
                setWError(Object.values(errs)[0] || 'Unable to save website.');
            },
            onFinish: () => setWSaving(false),
        };
        if (editingSite) {
            router.put(`/ads/websites/${editingSite.id}`, payload, opts);
        } else {
            router.post('/ads/websites', payload, opts);
        }
    };

    const openCreateAccount = () => {
        setEditingAccount(null);
        setAPlatform('meta');
        setAMode('superadmin');
        setAName('');
        setAExternalId('');
        setAWebsiteId(websites[0] ? String(websites[0].id) : '');
        setACurrency('USD');
        setAPixelOrTag('');
        setAAccessToken('');
        setARefreshToken('');
        setAError(null);
        setAccModalOpen(true);
    };

    const openEditAccount = (acc: AdAccountRecord) => {
        setEditingAccount(acc);
        setAPlatform(acc.platform);
        setAMode(acc.connection_mode);
        setAName(acc.name);
        setAExternalId(acc.external_account_id);
        setAWebsiteId(acc.ad_website_id ? String(acc.ad_website_id) : '');
        setACurrency(acc.currency || 'USD');
        setAPixelOrTag(acc.pixel_or_tag_id ?? '');
        setAAccessToken('');
        setARefreshToken('');
        setAError(null);
        setAccModalOpen(true);
    };

    const submitAccount = (e: React.FormEvent) => {
        e.preventDefault();
        if (!aName.trim() || !aExternalId.trim()) {
            setAError('Account name and External Ad Account ID are required.');
            return;
        }
        setASaving(true);
        setAError(null);
        const payload = {
            platform: aPlatform,
            connection_mode: aMode,
            name: aName.trim(),
            external_account_id: aExternalId.trim(),
            ad_website_id: aWebsiteId ? Number(aWebsiteId) : null,
            currency: aCurrency,
            pixel_or_tag_id: aPixelOrTag.trim() || null,
            access_token: aAccessToken.trim() || null,
            refresh_token: aRefreshToken.trim() || null,
        };
        const opts = {
            preserveScroll: true,
            onSuccess: () => setAccModalOpen(false),
            onError: (errs: Record<string, string>) => {
                setAError(Object.values(errs)[0] || 'Unable to save Ad Account.');
            },
            onFinish: () => setASaving(false),
        };
        if (editingAccount) {
            router.put(`/ads/accounts/${editingAccount.id}`, payload, opts);
        } else {
            router.post('/ads/accounts', payload, opts);
        }
    };

    const handleSimulateEvent = (e: React.FormEvent) => {
        e.preventDefault();
        if (!simSite) return;
        setSimBusy(true);
        router.post(
            `/ads/websites/${simSite.id}/simulate-event`,
            {
                event_name: simEventName,
                platform: simPlatform,
                ad_campaign_id: simCampaignId ? Number(simCampaignId) : null,
                lead_name: simLeadName.trim() || null,
                lead_email: simLeadEmail.trim() || null,
                conversion_value: Number(simValue || 0),
            },
            {
                preserveScroll: true,
                onSuccess: () => setSimSite(null),
                onFinish: () => setSimBusy(false),
            },
        );
    };

    const submitAudienceSync = (e: React.FormEvent) => {
        e.preventDefault();
        if (!syncListId || !syncAccountId || !syncAudienceName.trim()) {
            setSyncError('Select a contact list, an ad account, and enter an audience name.');
            return;
        }
        setSyncBusy(true);
        setSyncError(null);
        router.post(
            '/ads/audiences/sync',
            {
                contact_list_id: Number(syncListId),
                ad_account_id: Number(syncAccountId),
                audience_name: syncAudienceName.trim(),
            },
            {
                preserveScroll: true,
                onSuccess: () => setSyncAudienceName(''),
                onError: (errs: Record<string, string>) => {
                    setSyncError(Object.values(errs)[0] || 'Unable to sync audience.');
                },
                onFinish: () => setSyncBusy(false),
            },
        );
    };

    const handleReplayCapi = (eventId: number) => {
        setReplayingEventId(eventId);
        router.post(
            `/ads/events/${eventId}/replay-capi`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setReplayingEventId(null),
            },
        );
    };

    return (
        <AppLayout
            title="Ads Management & Website Tracking"
            subtitle="Run Facebook/Meta Ads & Google Ads campaigns, connect customer websites with pixel & CAPI tracking, and attribute CRM leads."
            headerIcon={<MousePointerClick className="h-5 w-5 text-[var(--crm-primary)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href="/ads/export.csv"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        Export ROI CSV
                    </a>
                    {canMutate && (
                        <>
                            <button
                                type="button"
                                onClick={openCreateWebsite}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Globe className="h-4 w-4 text-[var(--crm-accent)]" />
                                Connect Website
                            </button>
                            <button
                                type="button"
                                onClick={openCreateAccount}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <KeyRound className="h-4 w-4 text-[var(--crm-accent)]" />
                                Connect Ad Account
                            </button>
                            <Link
                                href="/ads/campaigns/create"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95"
                            >
                                <Plus className="h-4 w-4" />
                                New Ad Campaign
                            </Link>
                        </>
                    )}
                </div>
            }
        >
            <Head title="Ads Management" />

            <div className="space-y-4">
                {/* Ad Channel Auth Readiness Strip */}
                <div className="polaris-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
                        <span className="font-semibold text-[var(--crm-text)]">
                            Ad Integrations:
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span
                                className={`h-2 w-2 rounded-full ${
                                    platformAds.meta_oauth_ready || platformAds.meta_configured
                                        ? 'bg-emerald-500'
                                        : platformAds.meta_enabled
                                          ? 'bg-amber-500'
                                          : 'bg-slate-400'
                                }`}
                            />
                            Meta Auth:{' '}
                            <strong>
                                {platformAds.meta_oauth_ready || platformAds.meta_configured
                                    ? 'Ready'
                                    : platformAds.meta_enabled
                                      ? 'App ID Missing'
                                      : 'Off'}
                            </strong>
                        </span>
                        <span className="text-[var(--crm-border-strong)]">|</span>
                        <span className="inline-flex items-center gap-1.5">
                            <span
                                className={`h-2 w-2 rounded-full ${
                                    platformAds.google_oauth_ready || platformAds.google_configured
                                        ? 'bg-emerald-500'
                                        : platformAds.google_enabled
                                          ? 'bg-amber-500'
                                          : 'bg-slate-400'
                                }`}
                            />
                            Google Ads Auth:{' '}
                            <strong>
                                {platformAds.google_oauth_ready || platformAds.google_configured
                                    ? 'Ready'
                                    : platformAds.google_enabled
                                      ? 'Client ID Missing'
                                      : 'Off'}
                            </strong>
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        {canMutate && (
                            <>
                                <a
                                    href="/ads/oauth/meta/redirect"
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold transition ${
                                        platformAds.meta_oauth_ready
                                            ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    Connect Meta
                                </a>
                                <a
                                    href="/ads/oauth/google/redirect"
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold transition ${
                                        platformAds.google_oauth_ready
                                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    Connect Google
                                </a>
                            </>
                        )}
                        {isSuperAdmin && (
                            <Link
                                href="/superadmin/settings?tab=ads"
                                className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                Configure Platform Ads APIs
                                <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                        )}
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] sm:grid-cols-6 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Total Spend
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatCurrency(kpis.totalSpend)}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Impressions
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatInt(kpis.totalImpressions)}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Clicks (CTR)
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatInt(kpis.totalClicks)}{' '}
                            <span className="text-[12px] font-normal text-[var(--crm-text-muted)]">
                                ({kpis.ctr}%)
                            </span>
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Attributed Leads
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                            {kpis.totalLeads}{' '}
                            <span className="text-[11.5px] font-normal text-[var(--crm-text-muted)]">
                                ({kpis.avgCpl > 0 ? `CPL ${formatCurrency(kpis.avgCpl)}` : 'CPL —'})
                            </span>
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Attributed Revenue
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatCurrency(kpis.totalRevenue)}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Blended ROAS
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-accent)]">
                            {kpis.roas}x
                        </div>
                    </div>
                </div>

                {/* Tab Navigation */}
                <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--crm-border)] pb-2">
                    {[
                        { id: 'campaigns', label: `Ad Campaigns (${campaigns.length})`, icon: Megaphone },
                        { id: 'websites', label: `Connected Websites & Pixels (${websites.length})`, icon: Globe },
                        { id: 'accounts', label: `Ad Accounts (${accounts.length})`, icon: KeyRound },
                        { id: 'events', label: `Conversions & Lead Log (${events.length})`, icon: Activity },
                        { id: 'utm', label: 'UTM Builder & Audiences', icon: Link2 },
                    ].map((t) => {
                        const Icon = t.icon;
                        const active = activeTab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setActiveTab(t.id as typeof activeTab)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                                    active
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {/* TAB 1: AD CAMPAIGNS */}
                {activeTab === 'campaigns' && (
                    <div className="space-y-3">
                        {channelBreakdown.length > 0 && (
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                {channelBreakdown.map((ch) => (
                                    <div key={ch.platform} className="polaris-card p-3.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <PlatformPill platform={ch.platform} />
                                                <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                    {ch.campaignsCount} campaign{ch.campaignsCount === 1 ? '' : 's'}
                                                </span>
                                            </div>
                                            <span className="text-[12px] font-semibold tabular-nums text-[var(--crm-accent)]">
                                                ROAS {ch.roas}x
                                            </span>
                                        </div>
                                        <div className="mt-2.5 grid grid-cols-4 gap-2 border-t border-[var(--crm-border)] pt-2.5 text-[12px] tabular-nums">
                                            <div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">Spend</div>
                                                <div className="font-semibold text-[var(--crm-text)]">
                                                    {formatCurrency(ch.spend)}
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">Clicks / CTR</div>
                                                <div className="font-semibold text-[var(--crm-text)]">
                                                    {formatInt(ch.clicks)} ({ch.ctr}%)
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">Leads / CPL</div>
                                                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                                                    {ch.leads} ({ch.cpl > 0 ? formatCurrency(ch.cpl) : '—'})
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">Revenue</div>
                                                <div className="font-semibold text-[var(--crm-text)]">
                                                    {formatCurrency(ch.revenue)}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                                {(['all', 'meta', 'google'] as const).map((plat) => (
                                    <button
                                        key={plat}
                                        type="button"
                                        onClick={() => setCampPlatformFilter(plat)}
                                        className={`rounded-lg px-2.5 py-1 text-[12.5px] font-medium transition ${
                                            campPlatformFilter === plat
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        {plat === 'all'
                                            ? 'All Channels'
                                            : plat === 'meta'
                                              ? 'Facebook / Meta Ads'
                                              : 'Google Ads'}
                                    </button>
                                ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    value={campStatusFilter}
                                    onChange={(e) =>
                                        setCampStatusFilter(e.target.value as 'all' | AdCampaignStatus)
                                    }
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12.5px] text-[var(--crm-text)]"
                                >
                                    <option value="all">All Statuses</option>
                                    <option value="active">Active</option>
                                    <option value="draft">Draft</option>
                                    <option value="paused">Paused</option>
                                    <option value="completed">Completed</option>
                                    <option value="archived">Archived</option>
                                </select>
                                <select
                                    value={campSort}
                                    onChange={(e) =>
                                        setCampSort(
                                            e.target.value as 'newest' | 'spend' | 'leads' | 'roas',
                                        )
                                    }
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12.5px] text-[var(--crm-text)]"
                                >
                                    <option value="newest">Sort: Newest</option>
                                    <option value="spend">Sort: Highest Spend</option>
                                    <option value="leads">Sort: Most Leads</option>
                                    <option value="roas">Sort: Highest ROAS</option>
                                </select>
                                <div className="relative w-full sm:w-56">
                                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                    <input
                                        type="text"
                                        value={campSearch}
                                        onChange={(e) => setCampSearch(e.target.value)}
                                        placeholder="Search ad campaigns..."
                                        className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[13px]"
                                    />
                                </div>
                            </div>
                        </div>

                        {filteredCampaigns.length === 0 ? (
                            <div className="px-6 py-12 text-center">
                                <BarChart3 className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                                <h3 className="mt-2 text-[15px] font-semibold text-[var(--crm-text)]">
                                    No ad campaigns yet
                                </h3>
                                <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                    Create a Facebook/Meta Ads or Google Ads campaign for your connected website, or sync from an Ad Account.
                                </p>
                                {canMutate && (
                                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                                        <Link
                                            href="/ads/campaigns/create?platform=meta"
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)]"
                                        >
                                            <Plus className="h-4 w-4" />
                                            Create Meta Ad Campaign
                                        </Link>
                                        <Link
                                            href="/ads/campaigns/create?platform=google"
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Plus className="h-4 w-4" />
                                            Create Google Ad Campaign
                                        </Link>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2.5">Campaign</th>
                                            <th className="px-3 py-2.5">Channel &amp; Bidding</th>
                                            <th className="px-3 py-2.5">Website / Budget</th>
                                            <th className="px-3 py-2.5">Status</th>
                                            <th className="px-3 py-2.5 text-right">Impr. / Clicks</th>
                                            <th className="px-3 py-2.5 text-right">Spend</th>
                                            <th className="px-3 py-2.5 text-right">Leads / Rev.</th>
                                            <th className="px-3 py-2.5 text-right">ROAS</th>
                                            <th className="px-4 py-2.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {filteredCampaigns.map((camp) => {
                                            const roasVal =
                                                Number(camp.spend) > 0
                                                    ? (Number(camp.revenue_attributed) / Number(camp.spend)).toFixed(2)
                                                    : '0.00';
                                            return (
                                            <tr
                                                key={camp.id}
                                                className="hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-3">
                                                    <Link
                                                        href={`/ads/campaigns/${camp.id}/edit`}
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)] hover:underline"
                                                    >
                                                        {camp.name}
                                                    </Link>
                                                    <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                        utm_campaign: <code>{camp.utm_campaign || '—'}</code>
                                                        {camp.ad_headline ? ` · "${camp.ad_headline}"` : ''}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3">
                                                    <PlatformPill platform={camp.platform} />
                                                    <div className="mt-0.5 text-[11px] capitalize text-[var(--crm-text-muted)]">
                                                        {camp.objective}
                                                        {camp.targeting_summary?.bid_strategy
                                                            ? ` · ${camp.targeting_summary.bid_strategy.replace(/_/g, ' ')}`
                                                            : ''}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3 text-[12px]">
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {camp.website?.domain || 'Any site'}
                                                    </div>
                                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                        {formatCurrency(camp.budget_amount, camp.currency)}/{camp.budget_type}
                                                        {camp.targeting_summary?.placements?.length
                                                            ? ` · ${camp.targeting_summary.placements.length} placements`
                                                            : ''}
                                                    </div>
                                                    {(camp.targeting_summary?.geo_countries?.length ||
                                                        camp.targeting_summary?.geo_cities?.length ||
                                                        camp.targeting_summary?.locations) && (
                                                        <div className="mt-0.5 truncate max-w-[200px] text-[10.5px] text-[var(--crm-text-muted)]">
                                                            Geo:{' '}
                                                            {camp.targeting_summary?.geo_countries?.length ||
                                                            camp.targeting_summary?.geo_cities?.length
                                                                ? [
                                                                      ...(camp.targeting_summary?.geo_countries ?? []),
                                                                      ...(camp.targeting_summary?.geo_cities ?? []).map(
                                                                          (c) => `${c.name}, ${c.country_code}`,
                                                                      ),
                                                                  ].join(', ')
                                                                : camp.targeting_summary?.locations}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">
                                                    <Badge
                                                        variant={
                                                            camp.status === 'active'
                                                                ? 'emerald'
                                                                : camp.status === 'paused'
                                                                  ? 'amber'
                                                                  : 'neutral'
                                                        }
                                                    >
                                                        {camp.status}
                                                    </Badge>
                                                </td>
                                                <td className="px-3 py-3 text-right tabular-nums">
                                                    <div>{formatInt(camp.impressions)}</div>
                                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                        {formatInt(camp.clicks)} clicks
                                                        {camp.impressions > 0
                                                            ? ` (${((camp.clicks / camp.impressions) * 100).toFixed(1)}%)`
                                                            : ''}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3 text-right font-medium tabular-nums">
                                                    <div>{formatCurrency(camp.spend, camp.currency)}</div>
                                                    {camp.leads_count > 0 && Number(camp.spend) > 0 && (
                                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                            CPL {formatCurrency(Number(camp.spend) / camp.leads_count, camp.currency)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3 text-right tabular-nums">
                                                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                                                        {camp.leads_count} leads
                                                    </div>
                                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                        {formatCurrency(camp.revenue_attributed, camp.currency)}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3 text-right font-semibold tabular-nums text-[var(--crm-accent)]">
                                                    {roasVal}x
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1">
                                                        {canMutate && (
                                                            <>
                                                                {camp.status === 'draft' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            router.post(
                                                                                `/ads/campaigns/${camp.id}/publish`,
                                                                                {},
                                                                                { preserveScroll: true },
                                                                            )
                                                                        }
                                                                        title="Publish / Activate Campaign"
                                                                        className="inline-flex items-center gap-1 rounded-md bg-[var(--crm-primary)] px-2 py-1 text-[11px] font-semibold text-[var(--crm-primary-fg)]"
                                                                    >
                                                                        <Send className="h-3 w-3" />
                                                                        Launch
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.patch(
                                                                            `/ads/campaigns/${camp.id}/status`,
                                                                            {
                                                                                status:
                                                                                    camp.status === 'active'
                                                                                        ? 'paused'
                                                                                        : 'active',
                                                                            },
                                                                            { preserveScroll: true },
                                                                        )
                                                                    }
                                                                    title={
                                                                        camp.status === 'active'
                                                                            ? 'Pause Campaign'
                                                                            : 'Resume Campaign'
                                                                    }
                                                                    className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                                >
                                                                    {camp.status === 'active' ? (
                                                                        <Pause className="h-3.5 w-3.5" />
                                                                    ) : (
                                                                        <Play className="h-3.5 w-3.5" />
                                                                    )}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/ads/campaigns/${camp.id}/duplicate`,
                                                                            {},
                                                                            { preserveScroll: true },
                                                                        )
                                                                    }
                                                                    title="Duplicate campaign (A/B copy)"
                                                                    className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                                >
                                                                    <CopyPlus className="h-3.5 w-3.5" />
                                                                </button>
                                                                <Link
                                                                    href={`/ads/campaigns/${camp.id}/edit`}
                                                                    title="Open full-page campaign editor"
                                                                    className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                                >
                                                                    <Edit3 className="h-3.5 w-3.5" />
                                                                </Link>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        if (window.confirm(`Delete ad campaign "${camp.name}"?`)) {
                                                                            router.delete(`/ads/campaigns/${camp.id}`, {
                                                                                preserveScroll: true,
                                                                            });
                                                                        }
                                                                    }}
                                                                    title="Delete campaign"
                                                                    className="rounded-md border border-[var(--crm-border)] p-1.5 text-red-600 hover:bg-red-50"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </>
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

                {/* TAB 2: CONNECTED WEBSITES & PIXELS */}
                {activeTab === 'websites' && (
                    <div className="space-y-3">
                        {websites.length === 0 ? (
                            <div className="polaris-card px-6 py-12 text-center">
                                <Globe className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                                <h3 className="mt-2 text-[15px] font-semibold text-[var(--crm-text)]">
                                    No websites connected for Ads tracking yet
                                </h3>
                                <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                    Connect your website domain to install Meta Pixel + CAPI, Google Ads Tag, and automatic CRM Lead capture.
                                </p>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={openCreateWebsite}
                                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)]"
                                    >
                                        <Plus className="h-4 w-4" />
                                        Connect First Website
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                {websites.map((site) => (
                                    <div key={site.id} className="polaris-card p-4 space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                        {site.name}
                                                    </h3>
                                                    <Badge variant={site.is_verified ? 'emerald' : 'amber'}>
                                                        {site.is_verified ? 'Verified' : 'Pending Verification'}
                                                    </Badge>
                                                </div>
                                                <a
                                                    href={site.website_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1 text-[12px] text-[var(--crm-accent)] hover:underline"
                                                >
                                                    {site.website_url}
                                                    <ExternalLink className="h-3 w-3" />
                                                </a>
                                            </div>
                                            <span className="rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                {site.tracking_key}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-2.5 text-[12px]">
                                            <div>
                                                <span className="text-[var(--crm-text-muted)]">Meta Pixel:</span>{' '}
                                                <strong>{site.meta_pixel_id || '—'}</strong>
                                                {site.meta_capi_enabled && (
                                                    <span className="ml-1 text-[10px] font-semibold text-emerald-700">
                                                        (CAPI ON)
                                                    </span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[var(--crm-text-muted)]">Google Tag:</span>{' '}
                                                <strong>{site.google_tag_id || '—'}</strong>
                                            </div>
                                            <div>
                                                <span className="text-[var(--crm-text-muted)]">Events Tracked:</span>{' '}
                                                <strong>{site.events_count}</strong>
                                            </div>
                                            <div>
                                                <span className="text-[var(--crm-text-muted)]">Leads Captured:</span>{' '}
                                                <strong className="text-emerald-700 dark:text-emerald-400">
                                                    {site.leads_captured}
                                                </strong>
                                            </div>
                                        </div>

                                        {(site.default_contact_list || site.default_owner || site.auto_create_deal) && (
                                            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--crm-text-muted)]">
                                                {site.default_contact_list && (
                                                    <span>
                                                        List:{' '}
                                                        <strong className="text-[var(--crm-text)]">
                                                            {site.default_contact_list.name}
                                                        </strong>
                                                    </span>
                                                )}
                                                {site.default_owner && (
                                                    <span>
                                                        Owner:{' '}
                                                        <strong className="text-[var(--crm-text)]">
                                                            {site.default_owner.name}
                                                        </strong>
                                                    </span>
                                                )}
                                                {site.auto_create_deal && (
                                                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                                        Auto Deal
                                                        {Number(site.default_deal_value) > 0
                                                            ? ` (${formatCurrency(site.default_deal_value)})`
                                                            : ''}
                                                    </span>
                                                )}
                                            </div>
                                        )}

                                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => setSnippetSite(site)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Code2 className="h-3.5 w-3.5" />
                                                    Install Snippet
                                                </button>
                                                {canMutate && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                router.post(
                                                                    `/ads/websites/${site.id}/verify`,
                                                                    {},
                                                                    { preserveScroll: true },
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                                        >
                                                            <ShieldCheck className="h-3.5 w-3.5" />
                                                            Verify Site
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setSimSite(site)}
                                                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1 text-[12px] font-semibold text-[var(--crm-primary-fg)]"
                                                        >
                                                            <FlaskConical className="h-3.5 w-3.5" />
                                                            Test Lead / Event
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                            {canMutate && (
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditWebsite(site)}
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        <Edit3 className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (window.confirm(`Delete website "${site.name}"?`)) {
                                                                router.delete(`/ads/websites/${site.id}`, {
                                                                    preserveScroll: true,
                                                                });
                                                            }
                                                        }}
                                                        className="rounded-md border border-[var(--crm-border)] p-1.5 text-red-600 hover:bg-red-50"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 3: AD ACCOUNTS */}
                {activeTab === 'accounts' && (
                    <div className="polaris-card overflow-hidden">
                        {accounts.length === 0 ? (
                            <div className="px-6 py-12 text-center">
                                <KeyRound className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                                <h3 className="mt-2 text-[15px] font-semibold text-[var(--crm-text)]">
                                    No Facebook or Google Ad Accounts connected
                                </h3>
                                <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                    Sign in with Meta Auth or Google Auth to automatically link your workspace Ad Accounts.
                                </p>
                                {canMutate && (
                                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                                        <a
                                            href="/ads/oauth/meta/redirect"
                                            className="inline-flex items-center gap-2 rounded-lg bg-[#1877F2] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-95"
                                        >
                                            <ShieldCheck className="h-4 w-4" />
                                            Connect with Meta Auth
                                        </a>
                                        <a
                                            href="/ads/oauth/google/redirect"
                                            className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                        >
                                            <ShieldCheck className="h-4 w-4 text-amber-600" />
                                            Connect with Google Auth
                                        </a>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2.5">Account Name</th>
                                            <th className="px-3 py-2.5">Platform &amp; ID</th>
                                            <th className="px-3 py-2.5">Default Website</th>
                                            <th className="px-3 py-2.5">Last Synced</th>
                                            <th className="px-3 py-2.5">Status</th>
                                            <th className="px-4 py-2.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {accounts.map((acc) => (
                                            <tr key={acc.id} className="hover:bg-[var(--crm-surface-muted)]/60">
                                                <td className="px-4 py-3 font-semibold text-[var(--crm-text)]">
                                                    {acc.name}
                                                    <div className="text-[11px] font-normal text-[var(--crm-text-muted)]">
                                                        Currency: {acc.currency}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3">
                                                    <PlatformPill platform={acc.platform} />
                                                    <div className="mt-0.5 font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                        {acc.external_account_id}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3 text-[12px] text-[var(--crm-text-muted)]">
                                                    {acc.website?.domain || '—'}
                                                </td>
                                                <td className="px-3 py-3 text-[12px] text-[var(--crm-text-muted)]">
                                                    {acc.last_synced_at
                                                        ? new Date(acc.last_synced_at).toLocaleString()
                                                        : 'Not synced yet'}
                                                </td>
                                                <td className="px-3 py-3">
                                                    <Badge
                                                        variant={
                                                            acc.status === 'connected'
                                                                ? 'emerald'
                                                                : acc.status === 'error'
                                                                  ? 'rose'
                                                                  : 'amber'
                                                        }
                                                    >
                                                        {acc.status}
                                                    </Badge>
                                                    {acc.last_error && (
                                                        <div className="mt-0.5 text-[11px] text-red-600 line-clamp-1">
                                                            {acc.last_error}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    {canMutate && (
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    router.post(
                                                                        `/ads/accounts/${acc.id}/sync`,
                                                                        {},
                                                                        { preserveScroll: true },
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11.5px] font-medium hover:border-[var(--crm-accent)]"
                                                            >
                                                                <RefreshCw className="h-3 w-3" />
                                                                Sync Insights
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditAccount(acc)}
                                                                className="rounded-md border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)]"
                                                            >
                                                                <Edit3 className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    if (window.confirm(`Disconnect Ad Account "${acc.name}"?`)) {
                                                                        router.delete(`/ads/accounts/${acc.id}`, {
                                                                            preserveScroll: true,
                                                                        });
                                                                    }
                                                                }}
                                                                className="rounded-md border border-[var(--crm-border)] p-1.5 text-red-600"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 4: CONVERSIONS & LEAD ATTRIBUTION LOG */}
                {activeTab === 'events' && (
                    <div className="polaris-card overflow-hidden">
                        {events.length === 0 ? (
                            <div className="px-6 py-12 text-center text-[13px] text-[var(--crm-text-muted)]">
                                No pixel hits, Meta Lead Ads, Google Lead Form submissions, or website conversions logged yet.
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[12.5px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2.5">Event</th>
                                            <th className="px-3 py-2.5">Channel</th>
                                            <th className="px-3 py-2.5">Website / Campaign</th>
                                            <th className="px-3 py-2.5">UTM / Click ID</th>
                                            <th className="px-3 py-2.5">Captured CRM Lead</th>
                                            <th className="px-3 py-2.5 text-right">Value</th>
                                            <th className="px-4 py-2.5">CAPI Sync</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {events.map((ev) => (
                                            <tr key={ev.id} className="hover:bg-[var(--crm-surface-muted)]/60">
                                                <td className="px-4 py-2.5 font-semibold text-[var(--crm-text)]">
                                                    {ev.event_name}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <PlatformPill platform={ev.platform} />
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div>{ev.website?.domain || '—'}</div>
                                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                        {ev.campaign?.name || 'Unattributed'}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                    {[ev.utm_source, ev.utm_campaign, ev.gclid ? 'gclid' : '', ev.fbclid ? 'fbclid' : '']
                                                        .filter(Boolean)
                                                        .join(' · ') || '—'}
                                                </td>
                                                 <td className="px-3 py-2.5">
                                                    {ev.contact ? (
                                                        <div className="space-y-0.5">
                                                            <Link
                                                                href={`/contacts/${ev.contact.id}`}
                                                                className="font-medium text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {ev.contact.name}
                                                            </Link>
                                                            {ev.deal && (
                                                                <div className="text-[11px]">
                                                                    <Link
                                                                        href="/deals"
                                                                        className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                                    >
                                                                        Deal: {ev.deal.title} ({ev.deal.stage})
                                                                    </Link>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">—</span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-right tabular-nums">
                                                    {Number(ev.conversion_value) > 0
                                                        ? formatCurrency(ev.conversion_value, ev.currency)
                                                        : '—'}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    {ev.capi_forwarded ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                            CAPI Sent
                                                        </span>
                                                    ) : (
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                                Logged
                                                            </span>
                                                            {canMutate && (
                                                                <button
                                                                    type="button"
                                                                    disabled={replayingEventId === ev.id}
                                                                    onClick={() => handleReplayCapi(ev.id)}
                                                                    title="Send / Retry Meta CAPI Event"
                                                                    className="inline-flex items-center gap-1 rounded border border-[var(--crm-border-strong)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                                                >
                                                                    <RotateCw className="h-3 w-3" />
                                                                    {replayingEventId === ev.id ? 'Sending...' : 'Push CAPI'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 5: UTM BUILDER & RETARGETING AUDIENCES */}
                {activeTab === 'utm' && (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div className="polaris-card p-5 space-y-3.5">
                            <div className="flex items-center gap-2">
                                <Link2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Campaign UTM Tracking URL Builder
                                </h3>
                            </div>
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                Tag your Facebook Ads &amp; Google Ads destination URLs so website conversions automatically link back to the exact campaign in CRM.
                            </p>

                            <div>
                                <label className={labelCls}>Destination Website URL</label>
                                <input
                                    type="text"
                                    value={utmBaseUrl}
                                    onChange={(e) => setUtmBaseUrl(e.target.value)}
                                    className={inputCls}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className={labelCls}>utm_source</label>
                                    <input
                                        type="text"
                                        value={utmSource}
                                        onChange={(e) => setUtmSource(e.target.value)}
                                        placeholder="facebook / google"
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>utm_medium</label>
                                    <input
                                        type="text"
                                        value={utmMedium}
                                        onChange={(e) => setUtmMedium(e.target.value)}
                                        placeholder="paid_social / cpc"
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>utm_campaign</label>
                                    <input
                                        type="text"
                                        value={utmCampaignName}
                                        onChange={(e) => setUtmCampaignName(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>utm_content</label>
                                    <input
                                        type="text"
                                        value={utmContent}
                                        onChange={(e) => setUtmContent(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3">
                                <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                    Generated Ad Destination URL
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                    <code className="flex-1 break-all rounded bg-[var(--crm-surface)] p-2 font-mono text-[11.5px]">
                                        {generatedUtmUrl}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() => copyText('utm', generatedUtmUrl)}
                                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-2 text-[12px] font-semibold text-[var(--crm-primary-fg)]"
                                    >
                                        {copiedKey === 'utm' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                        {copiedKey === 'utm' ? 'Copied' : 'Copy'}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="polaris-card p-5 space-y-4">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Users className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        Custom Audience &amp; Customer Match Sync
                                    </h3>
                                </div>
                                <Link
                                    href="/contact-lists"
                                    className="text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    Manage Lists →
                                </Link>
                            </div>
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                Hash CRM Contact Lists (SHA-256) and push them to your connected Meta Custom Audiences or Google Ads Customer Match lists.
                            </p>

                            {canMutate && (
                                <form
                                    onSubmit={submitAudienceSync}
                                    className="space-y-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3"
                                >
                                    {syncError && (
                                        <div className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[12px] text-red-700">
                                            {syncError}
                                        </div>
                                    )}
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        <div>
                                            <label className={labelCls}>Contact List *</label>
                                            <select
                                                value={syncListId}
                                                onChange={(e) => setSyncListId(e.target.value)}
                                                className={inputCls}
                                            >
                                                <option value="">Select a list...</option>
                                                {contactLists.map((l) => (
                                                    <option key={l.id} value={l.id}>
                                                        {l.name} ({l.contacts_count ?? 0})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className={labelCls}>Target Ad Account *</label>
                                            <select
                                                value={syncAccountId}
                                                onChange={(e) => setSyncAccountId(e.target.value)}
                                                className={inputCls}
                                            >
                                                <option value="">Select ad account...</option>
                                                {accounts.map((a) => (
                                                    <option key={a.id} value={a.id}>
                                                        {a.name} ({a.platform.toUpperCase()})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                                        <div className="flex-1">
                                            <label className={labelCls}>Custom Audience Name *</label>
                                            <input
                                                type="text"
                                                value={syncAudienceName}
                                                onChange={(e) => setSyncAudienceName(e.target.value)}
                                                placeholder="e.g. Q4 Enterprise Customers"
                                                className={inputCls}
                                            />
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={syncBusy || contactLists.length === 0 || accounts.length === 0}
                                            className="inline-flex h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                                        >
                                            <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                                            {syncBusy ? 'Syncing...' : 'Push Audience'}
                                        </button>
                                    </div>
                                </form>
                            )}

                            {contactLists.length === 0 ? (
                                <div className="rounded-lg border border-dashed border-[var(--crm-border)] p-5 text-center text-[12px] text-[var(--crm-text-muted)]">
                                    No contact lists created yet. Create lists in Email Marketing to segment and sync ad audiences.
                                </div>
                            ) : (
                                <div className="space-y-1.5">
                                    <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        Available Contact Lists
                                    </div>
                                    {contactLists.map((list) => (
                                        <div
                                            key={list.id}
                                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-2 text-[12.5px]"
                                        >
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className="h-2.5 w-2.5 rounded-full"
                                                    style={{ backgroundColor: list.color || '#008060' }}
                                                />
                                                <span className="font-medium text-[var(--crm-text)]">
                                                    {list.name}
                                                </span>
                                            </div>
                                            <span className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                                                {list.contacts_count ?? 0} members
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {audienceSyncs.length > 0 && (
                                <div className="space-y-1.5 border-t border-[var(--crm-border)] pt-3">
                                    <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        Recent Audience Syncs
                                    </div>
                                    <div className="space-y-1.5">
                                        {audienceSyncs.map((sync) => (
                                            <div
                                                key={sync.id}
                                                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-3 py-2 text-[12px]"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <PlatformPill platform={sync.platform} />
                                                        <span className="truncate font-semibold text-[var(--crm-text)]">
                                                            {sync.audience_name}
                                                        </span>
                                                    </div>
                                                    <div className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                        List: {sync.contact_list?.name || '—'} · {sync.matched_count} hashed emails
                                                        {sync.external_audience_id ? ` · ID: ${sync.external_audience_id}` : ''}
                                                    </div>
                                                </div>
                                                <Badge variant={sync.status === 'synced' ? 'emerald' : 'amber'}>
                                                    {sync.status}
                                                </Badge>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* CONNECT WEBSITE MODAL */}
            <Modal
                open={siteModalOpen}
                onClose={() => setSiteModalOpen(false)}
                title={editingSite ? `Edit Website: ${editingSite.name}` : 'Connect Website for Ads & Pixel Tracking'}
                subtitle="Configure Meta Pixel + CAPI, Google Ads Tag, and automatic CRM Lead capture."
                maxWidth="lg"
                footer={
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setSiteModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="ad-website-form"
                            disabled={wSaving}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)]"
                        >
                            {wSaving ? 'Saving...' : editingSite ? 'Save Website' : 'Connect Website'}
                        </button>
                    </div>
                }
            >
                <form id="ad-website-form" onSubmit={submitWebsite} className="space-y-3.5">
                    {wError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
                            {wError}
                        </div>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Website Label *</label>
                            <input
                                type="text"
                                required
                                value={wName}
                                onChange={(e) => setWName(e.target.value)}
                                placeholder="Main Marketing Site"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Website URL *</label>
                            <input
                                type="text"
                                required
                                value={wUrl}
                                onChange={(e) => setWUrl(e.target.value)}
                                placeholder="https://acme-saas.com"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Facebook / Meta Pixel ID</label>
                            <input
                                type="text"
                                value={wMetaPixelId}
                                onChange={(e) => setWMetaPixelId(e.target.value)}
                                placeholder="123456789012345"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Google Ads Tag ID (AW- / G-)</label>
                            <input
                                type="text"
                                value={wGoogleTagId}
                                onChange={(e) => setWGoogleTagId(e.target.value)}
                                placeholder="AW-1122334455"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Google Conversion Label</label>
                            <input
                                type="text"
                                value={wGoogleLabel}
                                onChange={(e) => setWGoogleLabel(e.target.value)}
                                placeholder="AbCdEfGhIjK"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Meta CAPI Test Event Code</label>
                            <input
                                type="text"
                                value={wMetaTestCode}
                                onChange={(e) => setWMetaTestCode(e.target.value)}
                                placeholder="TEST12345"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Default Lead Stage</label>
                            <select
                                value={wLeadStatus}
                                onChange={(e) =>
                                    setWLeadStatus(
                                        e.target.value as 'new' | 'contacted' | 'qualified' | 'customer',
                                    )
                                }
                                className={inputCls}
                            >
                                <option value="new">New</option>
                                <option value="contacted">Contacted</option>
                                <option value="qualified">Qualified</option>
                                <option value="customer">Customer</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Auto-Add Leads to Contact List</label>
                            <select
                                value={wListId}
                                onChange={(e) => setWListId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">None</option>
                                {contactLists.map((l) => (
                                    <option key={l.id} value={l.id}>
                                        {l.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Default Lead Owner (Auto-Assign)</label>
                            <select
                                value={wDefaultOwnerId}
                                onChange={(e) => setWDefaultOwnerId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Default Pipeline Deal Value</label>
                            <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={wDefaultDealValue}
                                onChange={(e) => setWDefaultDealValue(e.target.value)}
                                disabled={!wAutoCreateDeal}
                                placeholder="0.00"
                                className={`${inputCls} disabled:opacity-50`}
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-4 pt-1">
                        <label className="flex items-center gap-2 text-[12.5px]">
                            <input
                                type="checkbox"
                                checked={wAutoCapture}
                                onChange={(e) => setWAutoCapture(e.target.checked)}
                            />
                            Auto-create CRM Leads from website conversion events
                        </label>
                        <label className="flex items-center gap-2 text-[12.5px]">
                            <input
                                type="checkbox"
                                checked={wAutoCreateDeal}
                                onChange={(e) => setWAutoCreateDeal(e.target.checked)}
                            />
                            Auto-create Pipeline Deal for new ad leads
                        </label>
                        <label className="flex items-center gap-2 text-[12.5px]">
                            <input
                                type="checkbox"
                                checked={wMetaCapi}
                                onChange={(e) => setWMetaCapi(e.target.checked)}
                            />
                            Forward Lead/Purchase to Meta Conversions API (CAPI)
                        </label>
                    </div>
                </form>
            </Modal>

            {/* INSTALL TRACKING SNIPPET MODAL */}
            <Modal
                open={Boolean(snippetSite)}
                onClose={() => setSnippetSite(null)}
                title={snippetSite ? `Install Tracking on ${snippetSite.domain}` : 'Install Tracking'}
                subtitle="Paste into your website's <head> tag (WordPress, Shopify, Webflow, Next.js, or custom HTML)."
                maxWidth="xl"
                footer={
                    <button
                        type="button"
                        onClick={() => setSnippetSite(null)}
                        className="rounded-lg border border-[var(--crm-border-strong)] px-4 py-2 text-[13px] font-medium"
                    >
                        Close
                    </button>
                }
            >
                {snippetSite && (
                    <div className="space-y-4 text-[12.5px]">
                        <div>
                            <div className="mb-1 flex items-center justify-between">
                                <span className="font-semibold">1. Verification Meta Tag + Tracking Script</span>
                                <button
                                    type="button"
                                    onClick={() => copyText('snippet', snippetSite.embed_snippet || '')}
                                    className="inline-flex items-center gap-1 rounded border border-[var(--crm-border-strong)] px-2 py-1 text-[11px]"
                                >
                                    {copiedKey === 'snippet' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                    {copiedKey === 'snippet' ? 'Copied' : 'Copy Snippet'}
                                </button>
                            </div>
                            <pre className="overflow-x-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 font-mono text-[11.5px]">
                                {snippetSite.embed_snippet}
                            </pre>
                        </div>

                        <div>
                            <div className="mb-1 font-semibold">2. Capture Form Lead Conversions via JS</div>
                            <pre className="overflow-x-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 font-mono text-[11.5px]">
                                {`window.ModrixAds?.captureLead({ name: 'Jane Doe', email: 'jane@company.com' });`}
                            </pre>
                        </div>

                        {snippetSite.google_lead_webhook_url && (
                            <div>
                                <div className="mb-1 font-semibold">3. Google Ads Lead Form Webhook URL</div>
                                <code className="block truncate rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-2.5 font-mono text-[11.5px]">
                                    {snippetSite.google_lead_webhook_url}
                                </code>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* SIMULATE TEST CONVERSION / LEAD MODAL */}
            <Modal
                open={Boolean(simSite)}
                onClose={() => setSimSite(null)}
                title={simSite ? `Test Conversion & Lead Capture: ${simSite.domain}` : 'Test Event'}
                subtitle="Fire a test website pixel or ad lead event to verify campaign attribution and CRM Lead creation."
                maxWidth="md"
                footer={
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setSimSite(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] px-4 py-2 text-[13px] font-medium"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="sim-event-form"
                            disabled={simBusy}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)]"
                        >
                            {simBusy ? 'Sending...' : 'Trigger Test Event'}
                        </button>
                    </div>
                }
            >
                <form id="sim-event-form" onSubmit={handleSimulateEvent} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Event Name</label>
                            <select
                                value={simEventName}
                                onChange={(e) => setSimEventName(e.target.value)}
                                className={inputCls}
                            >
                                <option value="Lead">Lead</option>
                                <option value="Purchase">Purchase</option>
                                <option value="PageView">PageView</option>
                                <option value="CompleteRegistration">CompleteRegistration</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Ad Channel</label>
                            <select
                                value={simPlatform}
                                onChange={(e) =>
                                    setSimPlatform(e.target.value as 'meta' | 'google' | 'website')
                                }
                                className={inputCls}
                            >
                                <option value="meta">Facebook / Meta Ads</option>
                                <option value="google">Google Ads</option>
                                <option value="website">Direct Website</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className={labelCls}>Attribute to Campaign (optional)</label>
                        <select
                            value={simCampaignId}
                            onChange={(e) => setSimCampaignId(e.target.value)}
                            className={inputCls}
                        >
                            <option value="">None</option>
                            {campaigns.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} ({c.platform})
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Test Lead Name</label>
                            <input
                                type="text"
                                value={simLeadName}
                                onChange={(e) => setSimLeadName(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Test Lead Email</label>
                            <input
                                type="email"
                                value={simLeadEmail}
                                onChange={(e) => setSimLeadEmail(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>
                    <div>
                        <label className={labelCls}>Conversion Value (USD)</label>
                        <input
                            type="number"
                            min={0}
                            value={simValue}
                            onChange={(e) => setSimValue(e.target.value)}
                            className={inputCls}
                        />
                    </div>
                </form>
            </Modal>

            {/* CONNECT AD ACCOUNT (OAUTH) / EDIT MODAL */}
            <Modal
                open={accModalOpen}
                onClose={() => setAccModalOpen(false)}
                title={editingAccount ? `Edit Ad Account: ${editingAccount.name}` : 'Connect Ad Account'}
                subtitle={
                    editingAccount
                        ? 'Update linked website, currency, or re-authenticate your ad account.'
                        : 'Authorize access with Facebook / Meta or Google Ads to connect your workspace ad accounts.'
                }
                maxWidth="md"
                footer={
                    editingAccount ? (
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setAccModalOpen(false)}
                                className="rounded-lg border border-[var(--crm-border-strong)] px-4 py-2 text-[13px] font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                form="ad-account-form"
                                disabled={aSaving}
                                className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)]"
                            >
                                {aSaving ? 'Saving...' : 'Save Account'}
                            </button>
                        </div>
                    ) : (
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={() => setAccModalOpen(false)}
                                className="rounded-lg border border-[var(--crm-border-strong)] px-4 py-2 text-[13px] font-medium"
                            >
                                Close
                            </button>
                        </div>
                    )
                }
            >
                {!editingAccount ? (
                    <div className="space-y-4">
                        <div>
                            <label className={labelCls}>Link to Website (optional)</label>
                            <select
                                value={aWebsiteId}
                                onChange={(e) => setAWebsiteId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Any Connected Website</option>
                                {websites.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name} ({w.domain})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2.5">
                            <a
                                href={`/ads/oauth/meta/redirect${aWebsiteId ? `?ad_website_id=${aWebsiteId}` : ''}`}
                                className="flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-left transition hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:hover:bg-blue-950/60"
                            >
                                <div>
                                    <div className="text-[13.5px] font-semibold text-blue-800 dark:text-blue-200">
                                        Connect with Facebook / Meta Auth
                                    </div>
                                    <div className="text-[11.5px] text-blue-700/80 dark:text-blue-300/80">
                                        {platformAds.meta_oauth_ready
                                            ? 'Authorize Meta Business & import Ad Accounts automatically'
                                            : 'Meta App ID & Secret required in platform configuration'}
                                    </div>
                                </div>
                                <Badge variant={platformAds.meta_oauth_ready ? 'emerald' : 'neutral'}>
                                    {platformAds.meta_oauth_ready ? 'Connect' : 'Not Ready'}
                                </Badge>
                            </a>

                            <a
                                href={`/ads/oauth/google/redirect${aWebsiteId ? `?ad_website_id=${aWebsiteId}` : ''}`}
                                className="flex w-full items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:hover:bg-amber-950/60"
                            >
                                <div>
                                    <div className="text-[13.5px] font-semibold text-amber-900 dark:text-amber-200">
                                        Connect with Google Ads Auth
                                    </div>
                                    <div className="text-[11.5px] text-amber-800/80 dark:text-amber-300/80">
                                        {platformAds.google_oauth_ready
                                            ? 'Authorize Google Ads & import accessible Customer IDs'
                                            : 'Google Client ID & Secret required in platform configuration'}
                                    </div>
                                </div>
                                <Badge variant={platformAds.google_oauth_ready ? 'emerald' : 'neutral'}>
                                    {platformAds.google_oauth_ready ? 'Connect' : 'Not Ready'}
                                </Badge>
                            </a>
                        </div>
                    </div>
                ) : (
                    <form id="ad-account-form" onSubmit={submitAccount} autoComplete="off" className="space-y-3.5">
                        {aError && (
                            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
                                {aError}
                            </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className={labelCls}>Account Name *</label>
                                <input
                                    type="text"
                                    required
                                    autoComplete="off"
                                    value={aName}
                                    onChange={(e) => setAName(e.target.value)}
                                    className={inputCls}
                                />
                            </div>
                            <div>
                                <label className={labelCls}>Ad Account ID</label>
                                <input
                                    type="text"
                                    disabled
                                    value={aExternalId}
                                    className={`${inputCls} opacity-60`}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className={labelCls}>Default Website</label>
                                <select
                                    value={aWebsiteId}
                                    onChange={(e) => setAWebsiteId(e.target.value)}
                                    className={inputCls}
                                >
                                    <option value="">None</option>
                                    {websites.map((w) => (
                                        <option key={w.id} value={w.id}>
                                            {w.name} ({w.domain})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelCls}>Currency</label>
                                <input
                                    type="text"
                                    autoComplete="off"
                                    value={aCurrency}
                                    onChange={(e) => setACurrency(e.target.value.toUpperCase())}
                                    className={inputCls}
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2 text-[12px]">
                            <span className="text-[var(--crm-text-muted)]">Refresh OAuth Permissions</span>
                            <a
                                href={`/ads/oauth/${editingAccount.platform}/redirect${aWebsiteId ? `?ad_website_id=${aWebsiteId}` : ''}`}
                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                            >
                                Re-authenticate with {editingAccount.platform === 'meta' ? 'Meta' : 'Google'} →
                            </a>
                        </div>
                    </form>
                )}
            </Modal>
        </AppLayout>
    );
}
