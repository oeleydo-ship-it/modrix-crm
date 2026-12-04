import React, { useEffect, useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    Check,
    CheckCircle2,
    Cloud,
    Copy,
    CreditCard,
    Eye,
    EyeOff,
    Globe,
    Image as ImageIcon,
    KeyRound,
    Layers,
    Mail,
    Megaphone,
    MessageSquare,
    Plus,
    RotateCcw,
    Save,
    Send,
    Settings as SettingsIcon,
    Sparkles,
    Star,
    Trash2,
    Upload,
    Users,
    Wifi,
} from 'lucide-react';
import SuperAdminLayout from '@/Layouts/SuperAdminLayout';
import Badge from '@/Components/Badge';
import { CURRENCY_CODES as CURRENCY_OPTIONS } from '@/lib/currencies';
import type { OrganizationPlan } from '@/types';
import type {
    AiProviderId,
    PlatformAiProviderConfig,
    SuperAdminAdsTestResult,
    SuperAdminAiTestResult,
    SuperAdminSettingsProps,
} from '@/types/superadmin';

type SettingsTab =
    | 'general'
    | 'branding'
    | 'smtp'
    | 'payment'
    | 'plans'
    | 'cloudflare'
    | 'ai'
    | 'ads'
    | 'oauth'
    | 'whatsapp'
    | 'sms'
    | 'modules';

const VALID_TABS: SettingsTab[] = [
    'general',
    'branding',
    'smtp',
    'payment',
    'plans',
    'cloudflare',
    'ai',
    'ads',
    'oauth',
    'whatsapp',
    'sms',
    'modules',
];

const FALLBACK_AI_PROVIDERS: PlatformAiProviderConfig[] = [
    {
        id: 'claude',
        name: 'Anthropic Claude',
        description: 'Claude Sonnet & Haiku models via Anthropic Messages API.',
        enabled: true,
        model: 'claude-sonnet-4-20250514',
        default_model: 'claude-sonnet-4-20250514',
        suggested_models: [
            'claude-sonnet-4-20250514',
            'claude-3-7-sonnet-latest',
            'claude-3-5-haiku-latest',
        ],
        base_url: 'https://api.anthropic.com/v1/messages',
        default_base_url: 'https://api.anthropic.com/v1/messages',
        has_key: false,
        key_preview: '',
    },
    {
        id: 'openai',
        name: 'OpenAI',
        description: 'GPT-4o, GPT-4.1, and o3-mini models via OpenAI Chat Completions.',
        enabled: true,
        model: 'gpt-4o-mini',
        default_model: 'gpt-4o-mini',
        suggested_models: [
            'gpt-4o-mini',
            'gpt-4o',
            'gpt-4.1-mini',
            'gpt-4.1',
            'o3-mini',
        ],
        base_url: 'https://api.openai.com/v1/chat/completions',
        default_base_url: 'https://api.openai.com/v1/chat/completions',
        has_key: false,
        key_preview: '',
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        description: 'DeepSeek Chat and DeepSeek Reasoner models.',
        enabled: false,
        model: 'deepseek-chat',
        default_model: 'deepseek-chat',
        suggested_models: ['deepseek-chat', 'deepseek-reasoner'],
        base_url: 'https://api.deepseek.com/v1/chat/completions',
        default_base_url: 'https://api.deepseek.com/v1/chat/completions',
        has_key: false,
        key_preview: '',
    },
    {
        id: 'kimi',
        name: 'Kimi K3 (Moonshot AI)',
        description: 'Moonshot AI Kimi K3 & long-context models.',
        enabled: false,
        model: 'kimi-k3',
        default_model: 'kimi-k3',
        suggested_models: ['kimi-k3', 'kimi-k2-0711-preview', 'moonshot-v1-128k'],
        base_url: 'https://api.moonshot.ai/v1/chat/completions',
        default_base_url: 'https://api.moonshot.ai/v1/chat/completions',
        has_key: false,
        key_preview: '',
    },
    {
        id: 'gemini',
        name: 'Google Gemini',
        description: 'Gemini 2.0 & 2.5 Flash / Pro models via Google AI Studio.',
        enabled: false,
        model: 'gemini-2.0-flash',
        default_model: 'gemini-2.0-flash',
        suggested_models: [
            'gemini-2.0-flash',
            'gemini-2.5-flash',
            'gemini-2.5-pro',
        ],
        base_url: 'https://generativelanguage.googleapis.com/v1beta',
        default_base_url: 'https://generativelanguage.googleapis.com/v1beta',
        has_key: false,
        key_preview: '',
    },
];

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]';

const TIMEZONE_OPTIONS = [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Berlin',
    'Europe/Paris',
    'Asia/Dubai',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
];

function extractTabFromUrl(url: string): SettingsTab {
    const query = url.split('?')[1] ?? '';
    const tab = new URLSearchParams(query).get('tab') as SettingsTab | null;
    return tab && VALID_TABS.includes(tab) ? tab : 'general';
}

export default function SuperAdminSettings({
    general,
    branding,
    smtp,
    payment,
    plans,
    planStats = {},
    cloudflare,
    ai,
    ads,
    adsWebhooks,
    oauth,
    oauthCallbacks,
}: SuperAdminSettingsProps) {
    const pageProps = usePage().props as Record<string, any>;
    const whatsappCfg = pageProps.whatsapp ?? {};
    const whatsappWebhookBase: string = pageProps.whatsappWebhookBase ?? '';
    const smsCfg = pageProps.sms ?? {};
    const broadcastCfg = pageProps.broadcast ?? {};
    const [hiddenModules, setHiddenModules] = useState<string[]>(() =>
        Array.isArray(pageProps.hiddenModules)
            ? pageProps.hiddenModules
            : ['client_chat_whatsapp'],
    );
    const [savingModules, setSavingModules] = useState(false);

    const toggleHiddenModule = (key: string) => {
        setHiddenModules((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
        );
    };

    const handleSaveModules = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingModules(true);
        router.patch(
            '/superadmin/settings/modules',
            { hidden: hiddenModules },
            {
                preserveScroll: true,
                onFinish: () => setSavingModules(false),
            },
        );
    };

    const waForm = useForm({
        enabled: Boolean(whatsappCfg.enabled ?? false),
        api_version: String(whatsappCfg.api_version ?? 'v21.0'),
        graph_base_url: String(whatsappCfg.graph_base_url ?? 'https://graph.facebook.com'),
        app_id: String(whatsappCfg.app_id ?? ''),
        app_secret: '',
        system_access_token: '',
        webhook_verify_token: '',
    });

    const smsForm = useForm({
        enabled: Boolean(smsCfg.enabled ?? false),
        driver: String(smsCfg.driver ?? 'log'),
        from_number: String(smsCfg.from_number ?? ''),
        account_sid: String(smsCfg.account_sid ?? ''),
        auth_token: '',
        custom_endpoint: String(smsCfg.custom_endpoint ?? ''),
        custom_api_key: '',
    });

    const testSmsForm = useForm({
        to: '',
        message: '',
    });

    const broadcastForm = useForm({
        enabled: Boolean(broadcastCfg.enabled ?? false),
        driver: String(broadcastCfg.driver ?? 'reverb'),
        app_id: String(broadcastCfg.app_id ?? ''),
        app_key: String(broadcastCfg.app_key ?? ''),
        app_secret: '',
        host: String(broadcastCfg.host ?? '127.0.0.1'),
        port: String(broadcastCfg.port ?? 8080),
        cluster: String(broadcastCfg.cluster ?? 'mt1'),
        force_tls: Boolean(broadcastCfg.force_tls ?? false),
    });

    const currentUrl = usePage().url;
    const [activeTab, setActiveTab] = useState<SettingsTab>(() =>
        extractTabFromUrl(currentUrl),
    );

    useEffect(() => {
        setActiveTab(extractTabFromUrl(currentUrl));
    }, [currentUrl]);

    const switchTab = (tab: SettingsTab) => {
        setActiveTab(tab);
        router.get(
            '/superadmin/settings',
            { tab },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const buildPlanDraft = (tier: OrganizationPlan) => {
        const defaults: Record<
            OrganizationPlan,
            {
                name: string;
                tagline: string;
                price_monthly: string;
                price_yearly: string;
                seats_limit: string;
                ai_credits_limit: string;
                badge: string;
                highlighted: boolean;
                features: string[];
            }
        > = {
            free: {
                name: 'Free',
                tagline: 'Essential CRM for small teams getting started.',
                price_monthly: '0',
                price_yearly: '0',
                seats_limit: '5',
                ai_credits_limit: '500',
                badge: '',
                highlighted: false,
                features: [
                    'Contacts, leads, companies & deal pipeline',
                    'Client portal for quotes & invoices',
                    'Projects, tasks & team activity stream',
                ],
            },
            pro: {
                name: 'Pro',
                tagline: 'Full CRM, AI insights & automation workflows.',
                price_monthly: '49',
                price_yearly: '490',
                seats_limit: '25',
                ai_credits_limit: '5000',
                badge: 'Most Popular',
                highlighted: true,
                features: [
                    'Everything in Free plus AI insights & summaries',
                    'Email sequences & workflow automations',
                    'API keys, webhooks & Ads ROI tracking',
                ],
            },
            enterprise: {
                name: 'Enterprise',
                tagline: 'Unlimited scale, security & dedicated support.',
                price_monthly: '199',
                price_yearly: '1990',
                seats_limit: '100',
                ai_credits_limit: '25000',
                badge: 'Best Value',
                highlighted: false,
                features: [
                    'Everything in Pro plus custom domains & SSL',
                    'Priority AI quota, audit logs & RBAC governance',
                    'Dedicated onboarding & enterprise SLA',
                ],
            },
        };

        const src = plans?.[tier] ?? payment?.plans?.[tier];
        const fallback = defaults[tier];

        const defaultGatesMap: Record<OrganizationPlan, Record<string, boolean>> = {
            free: {
                contacts: true,
                companies: true,
                deals: true,
                quotes: true,
                projects: true,
                tasks: true,
                properties: true,
                invoices: true,
                contracts: false,
                subscriptions: false,
                automations: false,
                client_portal: true,
                custom_fields: false,
                custom_domains: false,
                api_keys: false,
                webhooks: false,
                payment_gateways: false,
                whatsapp: false,
                sms_marketing: false,
                ads_management: false,
            },
            pro: {
                contacts: true,
                companies: true,
                deals: true,
                quotes: true,
                projects: true,
                tasks: true,
                properties: true,
                invoices: true,
                contracts: true,
                subscriptions: true,
                automations: true,
                client_portal: true,
                custom_fields: true,
                custom_domains: true,
                api_keys: true,
                webhooks: true,
                payment_gateways: true,
                whatsapp: true,
                sms_marketing: true,
                ads_management: true,
            },
            enterprise: {
                contacts: true,
                companies: true,
                deals: true,
                quotes: true,
                projects: true,
                tasks: true,
                properties: true,
                invoices: true,
                contracts: true,
                subscriptions: true,
                automations: true,
                client_portal: true,
                custom_fields: true,
                custom_domains: true,
                api_keys: true,
                webhooks: true,
                payment_gateways: true,
                whatsapp: true,
                sms_marketing: true,
                ads_management: true,
            },
        };
        const defaultContactsLimit: Record<OrganizationPlan, string> = {
            free: '500',
            pro: '10000',
            enterprise: '0',
        };
        const defaultCompaniesLimit: Record<OrganizationPlan, string> = {
            free: '250',
            pro: '5000',
            enterprise: '0',
        };
        const defaultDealsLimit: Record<OrganizationPlan, string> = {
            free: '250',
            pro: '5000',
            enterprise: '0',
        };
        const defaultQuotesLimit: Record<OrganizationPlan, string> = {
            free: '100',
            pro: '2500',
            enterprise: '0',
        };
        const defaultProjectsLimit: Record<OrganizationPlan, string> = {
            free: '25',
            pro: '500',
            enterprise: '0',
        };
        const defaultTasksLimit: Record<OrganizationPlan, string> = {
            free: '500',
            pro: '10000',
            enterprise: '0',
        };
        const defaultPropertiesLimit: Record<OrganizationPlan, string> = {
            free: '25',
            pro: '500',
            enterprise: '0',
        };

        return {
            name: String(src?.name ?? fallback.name),
            tagline: String(src?.tagline ?? fallback.tagline),
            price_monthly: String(src?.price_monthly ?? fallback.price_monthly),
            price_yearly: String(src?.price_yearly ?? fallback.price_yearly),
            seats_limit: String(src?.seats_limit ?? fallback.seats_limit),
            ai_credits_limit: String(
                src?.ai_credits_limit ?? fallback.ai_credits_limit,
            ),
            contacts_limit: String(
                src?.contacts_limit ?? defaultContactsLimit[tier],
            ),
            companies_limit: String(
                src?.companies_limit ?? defaultCompaniesLimit[tier],
            ),
            deals_limit: String(src?.deals_limit ?? defaultDealsLimit[tier]),
            quotes_limit: String(src?.quotes_limit ?? defaultQuotesLimit[tier]),
            projects_limit: String(
                src?.projects_limit ?? defaultProjectsLimit[tier],
            ),
            tasks_limit: String(src?.tasks_limit ?? defaultTasksLimit[tier]),
            properties_limit: String(
                src?.properties_limit ?? defaultPropertiesLimit[tier],
            ),
            gates: {
                ...defaultGatesMap[tier],
                ...(src?.gates ?? {}),
            },
            badge: String(src?.badge ?? fallback.badge),
            highlighted: Boolean(src?.highlighted ?? fallback.highlighted),
            is_active: Boolean(src?.is_active ?? true),
            featuresText: (src?.features?.length
                ? src.features
                : fallback.features
            ).join('\n'),
        };
    };

    const [plansCurrency, setPlansCurrency] = useState(
        payment?.currency ?? 'USD',
    );
    const [plansDefaultSignup, setPlansDefaultSignup] =
        useState<OrganizationPlan>(
            (general?.default_plan ?? 'free') as OrganizationPlan,
        );
    const [plansDraft, setPlansDraft] = useState(() => ({
        free: buildPlanDraft('free'),
        pro: buildPlanDraft('pro'),
        enterprise: buildPlanDraft('enterprise'),
    }));
    const [savingPlans, setSavingPlans] = useState(false);

    const handleSavePlans = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingPlans(true);
        const serializeTier = (tier: OrganizationPlan) => {
            const d = plansDraft[tier];
            return {
                name: d.name.trim() || tier,
                tagline: d.tagline.trim(),
                price_monthly: Number(d.price_monthly) || 0,
                price_yearly: Number(d.price_yearly) || 0,
                seats_limit: Math.max(1, Number(d.seats_limit) || 1),
                ai_credits_limit: Math.max(0, Number(d.ai_credits_limit) || 0),
                contacts_limit: Math.max(0, Number(d.contacts_limit) || 0),
                companies_limit: Math.max(0, Number(d.companies_limit) || 0),
                deals_limit: Math.max(0, Number(d.deals_limit) || 0),
                quotes_limit: Math.max(0, Number(d.quotes_limit) || 0),
                projects_limit: Math.max(0, Number(d.projects_limit) || 0),
                tasks_limit: Math.max(0, Number(d.tasks_limit) || 0),
                properties_limit: Math.max(0, Number(d.properties_limit) || 0),
                gates: d.gates,
                badge: d.badge.trim(),
                highlighted: d.highlighted,
                is_active: d.is_active,
                features: d.featuresText
                    .split(/\r?\n/)
                    .map((line) => line.trim())
                    .filter(Boolean),
            };
        };

        router.patch(
            '/superadmin/settings/plans',
            {
                currency: plansCurrency,
                default_plan: plansDefaultSignup,
                plans: {
                    free: serializeTier('free'),
                    pro: serializeTier('pro'),
                    enterprise: serializeTier('enterprise'),
                },
            },
            {
                preserveScroll: true,
                onFinish: () => setSavingPlans(false),
            },
        );
    };

    // 1. General Form
    const generalForm = useForm({
        platform_name: general?.platform_name ?? 'ModrixCRM',
        tagline: general?.tagline ?? '',
        base_domain: general?.base_domain ?? 'modrixcrm.io',
        support_email: general?.support_email ?? '',
        default_plan: (general?.default_plan ?? 'free') as OrganizationPlan,
        allow_registration: Boolean(general?.allow_registration ?? true),
        require_email_verification: Boolean(general?.require_email_verification ?? true),
        maintenance_mode: Boolean(general?.maintenance_mode ?? false),
        maintenance_message: general?.maintenance_message ?? '',
        default_currency: general?.default_currency ?? 'USD',
        default_timezone: general?.default_timezone ?? 'UTC',
    });

    const handleSaveGeneral = (e: React.FormEvent) => {
        e.preventDefault();
        generalForm.patch('/superadmin/settings/general', {
            preserveScroll: true,
        });
    };

    // 2. Branding Upload State
    const [uploadingType, setUploadingType] = useState<string | null>(null);
    const [deletingType, setDeletingType] = useState<string | null>(null);
    const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
    const [selectedFiles, setSelectedFiles] = useState<Record<string, File | null>>({});

    const handleFileSelect = (
        type: 'logo_light' | 'logo_dark' | 'favicon',
        file: File | null,
    ) => {
        setSelectedFiles((prev) => ({ ...prev, [type]: file }));
        if (previewUrls[type]) {
            URL.revokeObjectURL(previewUrls[type]);
        }
        if (file) {
            const url = URL.createObjectURL(file);
            setPreviewUrls((prev) => ({ ...prev, [type]: url }));
        } else {
            setPreviewUrls((prev) => {
                const next = { ...prev };
                delete next[type];
                return next;
            });
        }
    };

    const handleUploadLogo = (type: 'logo_light' | 'logo_dark' | 'favicon') => {
        const file = selectedFiles[type];
        if (!file) return;
        setUploadingType(type);
        router.post(
            '/superadmin/settings/branding/logo',
            { type, file },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    handleFileSelect(type, null);
                },
                onFinish: () => setUploadingType(null),
            },
        );
    };

    const handleDeleteLogo = (type: 'logo_light' | 'logo_dark' | 'favicon') => {
        setDeletingType(type);
        router.delete('/superadmin/settings/branding/logo', {
            data: { type },
            preserveScroll: true,
            onFinish: () => setDeletingType(null),
        });
    };

    // 3. SMTP Form & Test Email
    const smtpForm = useForm({
        mailer: smtp?.mailer ?? 'smtp',
        host: smtp?.host ?? '',
        port: String(smtp?.port ?? '587'),
        encryption: smtp?.encryption ?? 'tls',
        username: smtp?.username ?? '',
        password: '',
        from_address: smtp?.from_address ?? '',
        from_name: smtp?.from_name ?? '',
    });

    const testEmailForm = useForm({
        to: '',
    });

    const handleSaveSmtp = (e: React.FormEvent) => {
        e.preventDefault();
        smtpForm.patch('/superadmin/settings/smtp', {
            preserveScroll: true,
            onSuccess: () => smtpForm.setData('password', ''),
        });
    };

    const handleSendTestEmail = (e: React.FormEvent) => {
        e.preventDefault();
        testEmailForm.post('/superadmin/settings/smtp/test', {
            preserveScroll: true,
        });
    };

    const applySmtpPreset = (preset: 'outlook' | 'gmail' | 'custom') => {
        if (preset === 'outlook') {
            smtpForm.setData((prev) => ({
                ...prev,
                mailer: 'smtp',
                host: 'smtp.office365.com',
                port: '587',
                encryption: 'tls',
            }));
        } else if (preset === 'gmail') {
            smtpForm.setData((prev) => ({
                ...prev,
                mailer: 'smtp',
                host: 'smtp.gmail.com',
                port: '587',
                encryption: 'tls',
            }));
        } else {
            smtpForm.setData((prev) => ({
                ...prev,
                mailer: 'smtp',
                host: '',
                port: '587',
                encryption: 'tls',
            }));
        }
    };

    // 3b. OAuth & Integrations Form
    const oauthForm = useForm({
        google_enabled: Boolean(oauth?.google_enabled ?? false),
        google_client_id: oauth?.google_client_id ?? '',
        google_client_secret: '',
        google_login_enabled: Boolean(oauth?.google_login_enabled ?? false),
        google_sync_enabled: Boolean(oauth?.google_sync_enabled ?? true),
        outlook_enabled: Boolean(oauth?.outlook_enabled ?? false),
        outlook_client_id: oauth?.outlook_client_id ?? '',
        outlook_client_secret: '',
        outlook_tenant_id: oauth?.outlook_tenant_id || 'common',
        outlook_login_enabled: Boolean(oauth?.outlook_login_enabled ?? false),
        outlook_sync_enabled: Boolean(oauth?.outlook_sync_enabled ?? true),
        zoom_enabled: Boolean(oauth?.zoom_enabled ?? false),
        zoom_client_id: oauth?.zoom_client_id ?? '',
        zoom_client_secret: '',
    });

    const [showOutlookSecret, setShowOutlookSecret] = useState(false);
    const [showGoogleSecret, setShowGoogleSecret] = useState(false);
    const [showZoomSecret, setShowZoomSecret] = useState(false);
    const [copiedOauthUri, setCopiedOauthUri] = useState<string | null>(null);

    const copyOauthUri = (key: string, uri: string) => {
        navigator.clipboard?.writeText(uri);
        setCopiedOauthUri(key);
        setTimeout(() => setCopiedOauthUri(null), 1800);
    };

    // 3c. Ads API (Meta & Google) State
    const [adsEnabled, setAdsEnabled] = useState<boolean>(Boolean(ads?.enabled ?? true));
    const [adsAllowCustom, setAdsAllowCustom] = useState<boolean>(
        Boolean(ads?.allow_workspace_custom_credentials ?? true),
    );
    const [adsWindowDays, setAdsWindowDays] = useState<number>(
        ads?.default_attribution_window_days ?? 30,
    );
    const [metaAdsEnabled, setMetaAdsEnabled] = useState<boolean>(
        Boolean(ads?.meta_enabled ?? false),
    );
    const [metaAppId, setMetaAppId] = useState<string>(ads?.meta_app_id ?? '');
    const [metaAppSecret, setMetaAppSecret] = useState<string>('');
    const [metaClearAppSecret, setMetaClearAppSecret] = useState<boolean>(false);
    const [metaApiVersion, setMetaApiVersion] = useState<string>(
        ads?.meta_marketing_api_version || 'v21.0',
    );
    const [metaSystemToken, setMetaSystemToken] = useState<string>('');
    const [metaClearSystemToken, setMetaClearSystemToken] = useState<boolean>(false);
    const [metaVerifyToken, setMetaVerifyToken] = useState<string>('');
    const [metaClearVerifyToken, setMetaClearVerifyToken] = useState<boolean>(false);
    const [googleAdsEnabled, setGoogleAdsEnabled] = useState<boolean>(
        Boolean(ads?.google_enabled ?? false),
    );
    const [googleDevToken, setGoogleDevToken] = useState<string>('');
    const [googleClearDevToken, setGoogleClearDevToken] = useState<boolean>(false);
    const [googleAdsClientId, setGoogleAdsClientId] = useState<string>(
        ads?.google_client_id ?? '',
    );
    const [googleAdsClientSecret, setGoogleAdsClientSecret] = useState<string>('');
    const [googleClearClientSecret, setGoogleClearClientSecret] = useState<boolean>(false);
    const [googleManagerId, setGoogleManagerId] = useState<string>(
        ads?.google_manager_customer_id ?? '',
    );
    const [googleRefreshToken, setGoogleRefreshToken] = useState<string>('');
    const [googleClearRefreshToken, setGoogleClearRefreshToken] = useState<boolean>(false);
    const [adsSaving, setAdsSaving] = useState<boolean>(false);
    const [adsTestingPlatform, setAdsTestingPlatform] = useState<'meta' | 'google' | null>(null);
    const [adsTestResult, setAdsTestResult] = useState<SuperAdminAdsTestResult | null>(null);

    const handleSaveAds = (e: React.FormEvent) => {
        e.preventDefault();
        setAdsSaving(true);
        router.patch(
            '/superadmin/settings/ads',
            {
                enabled: adsEnabled,
                allow_workspace_custom_credentials: adsAllowCustom,
                default_attribution_window_days: Number(adsWindowDays) || 30,
                meta_enabled: metaAdsEnabled,
                meta_app_id: metaAppId,
                meta_app_secret: metaAppSecret,
                meta_clear_app_secret: metaClearAppSecret,
                meta_marketing_api_version: metaApiVersion,
                meta_system_user_token: metaSystemToken,
                meta_clear_system_user_token: metaClearSystemToken,
                meta_webhook_verify_token: metaVerifyToken,
                meta_clear_webhook_verify_token: metaClearVerifyToken,
                google_enabled: googleAdsEnabled,
                google_developer_token: googleDevToken,
                google_clear_developer_token: googleClearDevToken,
                google_client_id: googleAdsClientId,
                google_client_secret: googleAdsClientSecret,
                google_clear_client_secret: googleClearClientSecret,
                google_manager_customer_id: googleManagerId,
                google_refresh_token: googleRefreshToken,
                google_clear_refresh_token: googleClearRefreshToken,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setMetaAppSecret('');
                    setMetaSystemToken('');
                    setMetaVerifyToken('');
                    setGoogleDevToken('');
                    setGoogleAdsClientSecret('');
                    setGoogleRefreshToken('');
                    setMetaClearAppSecret(false);
                    setMetaClearSystemToken(false);
                    setMetaClearVerifyToken(false);
                    setGoogleClearDevToken(false);
                    setGoogleClearClientSecret(false);
                    setGoogleClearRefreshToken(false);
                },
                onFinish: () => setAdsSaving(false),
            },
        );
    };

    const handleTestAds = async (platform: 'meta' | 'google') => {
        setAdsTestingPlatform(platform);
        setAdsTestResult(null);
        try {
            const res = await axios.post<SuperAdminAdsTestResult>('/superadmin/settings/ads/test', {
                platform,
                meta_app_id: metaAppId,
                meta_app_secret: metaAppSecret,
                meta_marketing_api_version: metaApiVersion,
                meta_system_user_token: metaSystemToken,
                google_developer_token: googleDevToken,
                google_client_id: googleAdsClientId,
                google_client_secret: googleAdsClientSecret,
                google_refresh_token: googleRefreshToken,
            });
            setAdsTestResult(res.data);
        } catch (err: unknown) {
            const msg =
                axios.isAxiosError(err) && err.response?.data?.message
                    ? String(err.response.data.message)
                    : 'Unable to reach Ads API test endpoint.';
            setAdsTestResult({ ok: false, platform, error: msg });
        } finally {
            setAdsTestingPlatform(null);
        }
    };

    const handleSaveOauth = (e: React.FormEvent) => {
        e.preventDefault();
        oauthForm.patch('/superadmin/settings/oauth', {
            preserveScroll: true,
            onSuccess: () => {
                oauthForm.setData((prev) => ({
                    ...prev,
                    google_client_secret: '',
                    outlook_client_secret: '',
                    zoom_client_secret: '',
                }));
            },
        });
    };

    // 4. Payment Form
    const paymentForm = useForm({
        default_gateway: payment?.default_gateway ?? 'stripe',
        currency: payment?.currency ?? 'USD',
        stripe: {
            enabled: Boolean(payment?.stripe?.enabled),
            mode: payment?.stripe?.mode ?? 'test',
            publishable_key: payment?.stripe?.publishable_key ?? '',
            secret_key: '',
            webhook_secret: '',
        },
        paypal: {
            enabled: Boolean(payment?.paypal?.enabled),
            mode: payment?.paypal?.mode ?? 'sandbox',
            client_id: payment?.paypal?.client_id ?? '',
            client_secret: '',
        },
        razorpay: {
            enabled: Boolean(payment?.razorpay?.enabled),
            mode: payment?.razorpay?.mode ?? 'test',
            key_id: payment?.razorpay?.key_id ?? '',
            key_secret: '',
        },
        manual: {
            enabled: Boolean(payment?.manual?.enabled),
            instructions: payment?.manual?.instructions ?? '',
        },
        plans: {
            free: {
                price_monthly: String(payment?.plans?.free?.price_monthly ?? '0'),
                price_yearly: String(payment?.plans?.free?.price_yearly ?? '0'),
                seats_limit: String(payment?.plans?.free?.seats_limit ?? '5'),
                ai_credits_limit: String(
                    payment?.plans?.free?.ai_credits_limit ?? '500',
                ),
            },
            pro: {
                price_monthly: String(payment?.plans?.pro?.price_monthly ?? '49'),
                price_yearly: String(payment?.plans?.pro?.price_yearly ?? '490'),
                seats_limit: String(payment?.plans?.pro?.seats_limit ?? '25'),
                ai_credits_limit: String(
                    payment?.plans?.pro?.ai_credits_limit ?? '5000',
                ),
            },
            enterprise: {
                price_monthly: String(
                    payment?.plans?.enterprise?.price_monthly ?? '149',
                ),
                price_yearly: String(
                    payment?.plans?.enterprise?.price_yearly ?? '1490',
                ),
                seats_limit: String(
                    payment?.plans?.enterprise?.seats_limit ?? '100',
                ),
                ai_credits_limit: String(
                    payment?.plans?.enterprise?.ai_credits_limit ?? '25000',
                ),
            },
        },
    });

    const [copiedWebhook, setCopiedWebhook] = useState<string | null>(null);
    const copyText = (key: string, value: string) => {
        navigator.clipboard?.writeText(value);
        setCopiedWebhook(key);
        setTimeout(() => setCopiedWebhook(null), 1800);
    };

    const handleSavePayment = (e: React.FormEvent) => {
        e.preventDefault();
        paymentForm.patch('/superadmin/settings/payment', {
            preserveScroll: true,
            onSuccess: () => {
                paymentForm.setData((prev) => ({
                    ...prev,
                    stripe: { ...prev.stripe, secret_key: '', webhook_secret: '' },
                    paypal: { ...prev.paypal, client_secret: '' },
                    razorpay: { ...prev.razorpay, key_secret: '' },
                }));
            },
        });
    };

    // 5. Cloudflare Form
    const cfForm = useForm({
        enabled: Boolean(cloudflare?.enabled),
        mode: cloudflare?.mode ?? 'sandbox',
        api_token: '',
        zone_id: cloudflare?.zone_id ?? '',
        account_id: cloudflare?.account_id ?? '',
        base_domain: cloudflare?.base_domain ?? general?.base_domain ?? 'modrixcrm.io',
        cname_target: cloudflare?.cname_target ?? '',
        fallback_origin: cloudflare?.fallback_origin ?? '',
        subdomain_ip: cloudflare?.subdomain_ip ?? '',
        proxied: Boolean(cloudflare?.proxied ?? true),
        ssl_mode: cloudflare?.ssl_mode ?? 'full',
    });

    const [testingCf, setTestingCf] = useState(false);

    const handleSaveCloudflare = (e: React.FormEvent) => {
        e.preventDefault();
        cfForm.patch('/superadmin/settings/cloudflare', {
            preserveScroll: true,
            onSuccess: () => cfForm.setData('api_token', ''),
        });
    };

    const handleTestCloudflare = () => {
        setTestingCf(true);
        router.post(
            '/superadmin/settings/cloudflare/test',
            {},
            {
                preserveScroll: true,
                onFinish: () => setTestingCf(false),
            },
        );
    };

    // 6. Multi-Provider AI Form & Testing
    type ProviderDraftState = {
        enabled: boolean;
        api_key: string;
        clear_api_key: boolean;
        model: string;
        base_url: string;
    };

    const resolvedProviders =
        ai?.providers && ai.providers.length > 0
            ? ai.providers
            : FALLBACK_AI_PROVIDERS;

    const buildProviderDrafts = (
        providersList: PlatformAiProviderConfig[],
    ): Record<AiProviderId, ProviderDraftState> => {
        const map = {} as Record<AiProviderId, ProviderDraftState>;
        for (const p of providersList) {
            map[p.id] = {
                enabled: Boolean(p.enabled),
                api_key: '',
                clear_api_key: false,
                model: p.model || p.default_model,
                base_url: p.base_url || p.default_base_url,
            };
        }
        return map;
    };

    const [aiEnabled, setAiEnabled] = useState<boolean>(
        Boolean(ai?.enabled ?? true),
    );
    const [aiDefaultProvider, setAiDefaultProvider] = useState<AiProviderId>(
        ai?.default_provider ?? 'openai',
    );
    const [aiAllowOverride, setAiAllowOverride] = useState<boolean>(
        Boolean(ai?.allow_workspace_override ?? true),
    );
    const [aiTemperature, setAiTemperature] = useState<string>(
        String(ai?.temperature ?? 0.4),
    );
    const [aiMaxTokens, setAiMaxTokens] = useState<string>(
        String(ai?.max_tokens ?? 1200),
    );
    const [aiSystemPrefix, setAiSystemPrefix] = useState<string>(
        ai?.system_prompt_prefix ?? '',
    );
    const [aiProviderDrafts, setAiProviderDrafts] = useState<
        Record<AiProviderId, ProviderDraftState>
    >(() => buildProviderDrafts(resolvedProviders));
    const [aiShowKeys, setAiShowKeys] = useState<Record<string, boolean>>({});
    const [aiCustomModelMode, setAiCustomModelMode] = useState<
        Record<string, boolean>
    >(() => {
        const initial: Record<string, boolean> = {};
        for (const p of resolvedProviders) {
            initial[p.id] = Boolean(
                p.model && !p.suggested_models.includes(p.model),
            );
        }
        return initial;
    });
    const [savingAi, setSavingAi] = useState(false);
    const [testingAiProvider, setTestingAiProvider] = useState<string | null>(
        null,
    );
    const [aiTestResults, setAiTestResults] = useState<
        Record<string, SuperAdminAiTestResult>
    >({});

    useEffect(() => {
        if (!ai) return;
        setAiEnabled(Boolean(ai.enabled));
        setAiDefaultProvider(ai.default_provider);
        setAiAllowOverride(Boolean(ai.allow_workspace_override));
        setAiTemperature(String(ai.temperature ?? 0.4));
        setAiMaxTokens(String(ai.max_tokens ?? 1200));
        setAiSystemPrefix(ai.system_prompt_prefix ?? '');
        if (ai.providers?.length) {
            setAiProviderDrafts(buildProviderDrafts(ai.providers));
        }
    }, [ai]);

    const updateProviderDraft = (
        id: AiProviderId,
        patch: Partial<ProviderDraftState>,
    ) => {
        setAiProviderDrafts((prev) => ({
            ...prev,
            [id]: {
                ...prev[id],
                ...patch,
            },
        }));
    };

    const handleSaveAi = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingAi(true);
        const providersPayload: Record<
            string,
            {
                enabled: boolean;
                api_key?: string;
                clear_api_key?: boolean;
                model: string;
                base_url: string;
            }
        > = {};

        for (const p of resolvedProviders) {
            const draft = aiProviderDrafts[p.id];
            if (!draft) continue;
            providersPayload[p.id] = {
                enabled: draft.enabled,
                model: draft.model.trim() || p.default_model,
                base_url: draft.base_url.trim() || p.default_base_url,
                ...(draft.api_key.trim() !== ''
                    ? { api_key: draft.api_key.trim() }
                    : {}),
                ...(draft.clear_api_key ? { clear_api_key: true } : {}),
            };
        }

        router.patch(
            '/superadmin/settings/ai',
            {
                enabled: aiEnabled,
                default_provider: aiDefaultProvider,
                allow_workspace_override: aiAllowOverride,
                temperature: Number(aiTemperature) || 0.4,
                max_tokens: Number(aiMaxTokens) || 1200,
                system_prompt_prefix: aiSystemPrefix,
                providers: providersPayload,
            },
            {
                preserveScroll: true,
                onFinish: () => setSavingAi(false),
            },
        );
    };

    const handleTestAiProvider = async (p: PlatformAiProviderConfig) => {
        const draft = aiProviderDrafts[p.id];
        setTestingAiProvider(p.id);
        try {
            const res = await axios.post<SuperAdminAiTestResult>(
                '/superadmin/settings/ai/test',
                {
                    provider: p.id,
                    api_key: draft?.api_key?.trim() || undefined,
                    model: draft?.model?.trim() || p.default_model,
                    base_url: draft?.base_url?.trim() || p.default_base_url,
                },
            );
            setAiTestResults((prev) => ({ ...prev, [p.id]: res.data }));
        } catch (err: unknown) {
            const message =
                axios.isAxiosError(err) && err.response?.data?.error
                    ? String(err.response.data.error)
                    : axios.isAxiosError(err) && err.response?.data?.message
                      ? String(err.response.data.message)
                      : 'Failed to test provider connection.';
            setAiTestResults((prev) => ({
                ...prev,
                [p.id]: {
                    ok: false,
                    provider: p.id,
                    model: draft?.model || p.default_model,
                    error: message,
                },
            }));
        } finally {
            setTestingAiProvider(null);
        }
    };

    const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://app.modrixcrm.io';

    const tabs: Array<{
        id: SettingsTab;
        label: string;
        icon: React.ComponentType<{ className?: string }>;
    }> = [
        { id: 'general', label: 'General Settings', icon: SettingsIcon },
        { id: 'branding', label: 'Logo & Branding', icon: ImageIcon },
        { id: 'smtp', label: 'SMTP Mail', icon: Mail },
        { id: 'payment', label: 'Payment Gateways', icon: CreditCard },
        { id: 'plans', label: 'Plans & Pricing', icon: Layers },
        { id: 'cloudflare', label: 'Cloudflare & SSL', icon: Cloud },
        { id: 'ai', label: 'AI API & Providers', icon: Sparkles },
        { id: 'ads', label: 'Ads API (Meta & Google)', icon: Megaphone },
        { id: 'oauth', label: 'OAuth & Integrations', icon: KeyRound },
        { id: 'whatsapp', label: 'WhatsApp API & Echo', icon: Sparkles },
        { id: 'sms', label: 'SMS Gateway', icon: MessageSquare },
        { id: 'modules', label: 'Modules & Visibility', icon: EyeOff },
    ];

    return (
        <SuperAdminLayout
            title="Platform Settings"
            subtitle="Configure global branding, email delivery, billing gateways, plans, and Cloudflare routing."
            headerIcon={<SettingsIcon className="h-5 w-5" />}
            activeSettingsTab={activeTab}
        >
            {/* Horizontal Tab Navigation */}
            <div className="mb-5 flex flex-wrap gap-1.5 border-b border-[var(--crm-border)] pb-3">
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => switchTab(tab.id)}
                            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                                active
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                    : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* 1. GENERAL SETTINGS */}
            {activeTab === 'general' && (
                <form onSubmit={handleSaveGeneral} className="polaris-card p-6">
                    <div className="mb-5 flex items-center justify-between border-b border-[var(--crm-border)] pb-4">
                        <div>
                            <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                General Platform Configuration
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Core identity, tenant base domain, registration rules, and defaults.
                            </p>
                        </div>
                        <button
                            type="submit"
                            disabled={generalForm.processing}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {generalForm.processing ? 'Saving...' : 'Save General'}
                        </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                            <label className={labelClass}>Platform Name</label>
                            <input
                                type="text"
                                required
                                value={generalForm.data.platform_name}
                                onChange={(e) =>
                                    generalForm.setData('platform_name', e.target.value)
                                }
                                className={inputClass}
                            />
                            {generalForm.errors.platform_name && (
                                <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                    {generalForm.errors.platform_name}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className={labelClass}>Tagline</label>
                            <input
                                type="text"
                                value={generalForm.data.tagline}
                                onChange={(e) =>
                                    generalForm.setData('tagline', e.target.value)
                                }
                                placeholder="Multi-tenant CRM, project delivery & AI copilot"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Base Domain</label>
                            <input
                                type="text"
                                required
                                value={generalForm.data.base_domain}
                                onChange={(e) =>
                                    generalForm.setData('base_domain', e.target.value)
                                }
                                placeholder="modrixcrm.io"
                                className={inputClass}
                            />
                            <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                Workspace subdomains resolve under{' '}
                                <code>*.{generalForm.data.base_domain || 'modrixcrm.io'}</code>
                            </p>
                        </div>

                        <div>
                            <label className={labelClass}>Support Email</label>
                            <input
                                type="email"
                                value={generalForm.data.support_email}
                                onChange={(e) =>
                                    generalForm.setData('support_email', e.target.value)
                                }
                                placeholder="support@modrixcrm.io"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Default Plan for Signups</label>
                            <select
                                value={generalForm.data.default_plan}
                                onChange={(e) =>
                                    generalForm.setData(
                                        'default_plan',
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

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelClass}>Default Currency</label>
                                <select
                                    value={generalForm.data.default_currency}
                                    onChange={(e) =>
                                        generalForm.setData(
                                            'default_currency',
                                            e.target.value,
                                        )
                                    }
                                    className={inputClass}
                                >
                                    {CURRENCY_OPTIONS.map((c) => (
                                        <option key={c} value={c}>
                                            {c}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Default Timezone</label>
                                <select
                                    value={generalForm.data.default_timezone}
                                    onChange={(e) =>
                                        generalForm.setData(
                                            'default_timezone',
                                            e.target.value,
                                        )
                                    }
                                    className={inputClass}
                                >
                                    {TIMEZONE_OPTIONS.map((tz) => (
                                        <option key={tz} value={tz}>
                                            {tz}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--crm-border)] pt-5 md:grid-cols-3">
                        <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5">
                            <input
                                type="checkbox"
                                checked={generalForm.data.allow_registration}
                                onChange={(e) =>
                                    generalForm.setData(
                                        'allow_registration',
                                        e.target.checked,
                                    )
                                }
                                className="mt-0.5 h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                            />
                            <div>
                                <div className="text-xs font-semibold text-[var(--crm-text)]">
                                    Allow Public Self-Registration
                                </div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    Allow new visitors to create workspaces from /register.
                                </div>
                            </div>
                        </label>

                        <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5">
                            <input
                                type="checkbox"
                                checked={generalForm.data.require_email_verification}
                                onChange={(e) =>
                                    generalForm.setData(
                                        'require_email_verification',
                                        e.target.checked,
                                    )
                                }
                                className="mt-0.5 h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                            />
                            <div>
                                <div className="text-xs font-semibold text-[var(--crm-text)]">
                                    Require Email Verification
                                </div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    Require new users to verify their email via SMTP before accessing workspaces.
                                </div>
                            </div>
                        </label>

                        <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5">
                            <input
                                type="checkbox"
                                checked={generalForm.data.maintenance_mode}
                                onChange={(e) =>
                                    generalForm.setData(
                                        'maintenance_mode',
                                        e.target.checked,
                                    )
                                }
                                className="mt-0.5 h-4 w-4 rounded border-[var(--crm-border-strong)] text-amber-600"
                            />
                            <div>
                                <div className="text-xs font-semibold text-[var(--crm-text)]">
                                    Maintenance Mode Banner
                                </div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    Display maintenance notice across platform entry points.
                                </div>
                            </div>
                        </label>
                    </div>

                    {generalForm.data.maintenance_mode && (
                        <div className="mt-4">
                            <label className={labelClass}>Maintenance Message</label>
                            <input
                                type="text"
                                value={generalForm.data.maintenance_message}
                                onChange={(e) =>
                                    generalForm.setData(
                                        'maintenance_message',
                                        e.target.value,
                                    )
                                }
                                placeholder="We are performing scheduled maintenance and will be back shortly."
                                className={inputClass}
                            />
                        </div>
                    )}
                </form>
            )}

            {/* 2. CUSTOM LOGO & BRANDING */}
            {activeTab === 'branding' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    {(
                        [
                            {
                                type: 'logo_light' as const,
                                title: 'Light Mode Logo',
                                description:
                                    'Displayed on light surfaces, login & register screens.',
                                currentUrl: branding?.logo_light_url,
                                bgPreview: 'bg-white border-[var(--crm-border)]',
                            },
                            {
                                type: 'logo_dark' as const,
                                title: 'Dark Mode / Sidebar Logo',
                                description:
                                    'Displayed on dark navigation sidebars and dark headers.',
                                currentUrl: branding?.logo_dark_url,
                                bgPreview: 'bg-[#1A1A1A] border-[#303030]',
                            },
                            {
                                type: 'favicon' as const,
                                title: 'Platform Favicon',
                                description:
                                    'Square icon (PNG, SVG, ICO) up to 2MB for browser tabs.',
                                currentUrl: branding?.favicon_url,
                                bgPreview: 'bg-[var(--crm-surface-muted)] border-[var(--crm-border)]',
                            },
                        ] as const
                    ).map((item) => {
                        const liveUrl = previewUrls[item.type] || item.currentUrl;
                        const hasSelectedFile = Boolean(selectedFiles[item.type]);
                        const isUploading = uploadingType === item.type;
                        const isDeleting = deletingType === item.type;

                        return (
                            <div
                                key={item.type}
                                className="polaris-card flex flex-col justify-between p-5"
                            >
                                <div>
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            {item.title}
                                        </h3>
                                        {item.currentUrl && (
                                            <Badge variant="emerald">Active</Badge>
                                        )}
                                    </div>
                                    <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                        {item.description}
                                    </p>

                                    <div
                                        className={`mt-4 flex h-28 items-center justify-center rounded-xl border p-4 ${item.bgPreview}`}
                                    >
                                        {liveUrl ? (
                                            <img
                                                src={liveUrl}
                                                alt={item.title}
                                                className="max-h-20 max-w-full object-contain"
                                            />
                                        ) : (
                                            <div className="flex flex-col items-center gap-1 text-xs text-[var(--crm-text-muted)]">
                                                <ImageIcon className="h-6 w-6 opacity-50" />
                                                <span>No asset uploaded</span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="mt-4 space-y-2.5">
                                    <input
                                        type="file"
                                        accept=".png,.jpg,.jpeg,.webp,.svg,.ico"
                                        onChange={(e) =>
                                            handleFileSelect(
                                                item.type,
                                                e.target.files?.[0] ?? null,
                                            )
                                        }
                                        className="block w-full text-xs text-[var(--crm-text-muted)] file:mr-3 file:rounded-lg file:border file:border-[var(--crm-border-strong)] file:bg-[var(--crm-surface-muted)] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[var(--crm-text)] hover:file:bg-[var(--crm-border)]/40"
                                    />

                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={!hasSelectedFile || isUploading}
                                            onClick={() => handleUploadLogo(item.type)}
                                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-40"
                                        >
                                            <Upload className="h-3.5 w-3.5" />
                                            {isUploading ? 'Uploading...' : 'Upload'}
                                        </button>

                                        {item.currentUrl && (
                                            <button
                                                type="button"
                                                disabled={isDeleting}
                                                onClick={() => handleDeleteLogo(item.type)}
                                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 py-2 text-xs font-medium text-[#8E1F0B] hover:opacity-90 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                Remove
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* 3. SMTP SETTINGS */}
            {activeTab === 'smtp' && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                    <form
                        onSubmit={handleSaveSmtp}
                        className="polaris-card p-6 lg:col-span-2"
                    >
                        <div className="mb-5 flex items-center justify-between border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                    Outbound SMTP Configuration
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Configure transactional mail transport for workspace invites and alerts.
                                </p>
                            </div>
                            <button
                                type="submit"
                                disabled={smtpForm.processing}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {smtpForm.processing ? 'Saving...' : 'Save SMTP'}
                            </button>
                        </div>

                        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3">
                            <span className="mr-1 text-xs font-medium text-[var(--crm-text-muted)]">
                                Quick-Fill Preset:
                            </span>
                            {[
                                {
                                    id: 'outlook' as const,
                                    label: 'Microsoft Outlook / 365',
                                    active: smtpForm.data.host === 'smtp.office365.com',
                                },
                                {
                                    id: 'gmail' as const,
                                    label: 'Gmail SMTP',
                                    active: smtpForm.data.host === 'smtp.gmail.com',
                                },
                                {
                                    id: 'custom' as const,
                                    label: 'Custom SMTP',
                                    active:
                                        smtpForm.data.host !== 'smtp.office365.com' &&
                                        smtpForm.data.host !== 'smtp.gmail.com',
                                },
                            ].map((preset) => (
                                <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => applySmtpPreset(preset.id)}
                                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                                        preset.active
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:border-[var(--crm-accent)]'
                                    }`}
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Mail Driver</label>
                                <select
                                    value={smtpForm.data.mailer}
                                    onChange={(e) =>
                                        smtpForm.setData('mailer', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="smtp">SMTP</option>
                                    <option value="log">Log (Local Debug)</option>
                                    <option value="sendmail">Sendmail</option>
                                </select>
                            </div>

                            <div>
                                <label className={labelClass}>Encryption</label>
                                <select
                                    value={smtpForm.data.encryption}
                                    onChange={(e) =>
                                        smtpForm.setData('encryption', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="tls">TLS (STARTTLS)</option>
                                    <option value="ssl">SSL</option>
                                    <option value="">None</option>
                                </select>
                            </div>

                            <div>
                                <label className={labelClass}>SMTP Host</label>
                                <input
                                    type="text"
                                    value={smtpForm.data.host}
                                    onChange={(e) =>
                                        smtpForm.setData('host', e.target.value)
                                    }
                                    placeholder="smtp.postmarkapp.com"
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>SMTP Port</label>
                                <input
                                    type="number"
                                    value={smtpForm.data.port}
                                    onChange={(e) =>
                                        smtpForm.setData('port', e.target.value)
                                    }
                                    placeholder="587"
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>Username</label>
                                <input
                                    type="text"
                                    value={smtpForm.data.username}
                                    onChange={(e) =>
                                        smtpForm.setData('username', e.target.value)
                                    }
                                    placeholder="apikey / user@domain.com"
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <div className="mb-1.5 flex items-center justify-between">
                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Password
                                    </label>
                                    {smtp?.has_password && (
                                        <Badge variant="emerald">
                                            Configured ({smtp.password_preview || '••••'})
                                        </Badge>
                                    )}
                                </div>
                                <input
                                    type="password"
                                    value={smtpForm.data.password}
                                    onChange={(e) =>
                                        smtpForm.setData('password', e.target.value)
                                    }
                                    placeholder={
                                        smtp?.has_password
                                            ? 'Leave blank to keep existing password'
                                            : 'Enter SMTP password'
                                    }
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>From Address</label>
                                <input
                                    type="email"
                                    value={smtpForm.data.from_address}
                                    onChange={(e) =>
                                        smtpForm.setData('from_address', e.target.value)
                                    }
                                    placeholder="noreply@modrixcrm.io"
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>From Name</label>
                                <input
                                    type="text"
                                    value={smtpForm.data.from_name}
                                    onChange={(e) =>
                                        smtpForm.setData('from_name', e.target.value)
                                    }
                                    placeholder="ModrixCRM"
                                    className={inputClass}
                                />
                            </div>
                        </div>
                    </form>

                    {/* Send Test Email Card */}
                    <form onSubmit={handleSendTestEmail} className="polaris-card p-6">
                        <div className="flex items-center gap-2">
                            <Send className="h-4 w-4 text-[var(--crm-accent)]" />
                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                Send Test Email
                            </h3>
                        </div>
                        <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                            Verify your saved SMTP credentials by dispatching a live test message.
                        </p>

                        <div className="mt-4 space-y-3">
                            <div>
                                <label className={labelClass}>Recipient Email</label>
                                <input
                                    type="email"
                                    required
                                    value={testEmailForm.data.to}
                                    onChange={(e) =>
                                        testEmailForm.setData('to', e.target.value)
                                    }
                                    placeholder="admin@modrixcrm.io"
                                    className={inputClass}
                                />
                                {testEmailForm.errors.to && (
                                    <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                        {testEmailForm.errors.to}
                                    </p>
                                )}
                            </div>

                            <button
                                type="submit"
                                disabled={testEmailForm.processing}
                                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-4 text-xs font-semibold text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] disabled:opacity-50"
                            >
                                <Send className="h-3.5 w-3.5" />
                                {testEmailForm.processing
                                    ? 'Dispatching...'
                                    : 'Send Test Email'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* 4. PAYMENT GATEWAYS & PLANS */}
            {activeTab === 'payment' && (
                <form onSubmit={handleSavePayment} className="space-y-5">
                    <div className="polaris-card p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                    Payment Gateways &amp; Subscription Plans
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Secret keys are encrypted at rest and masked on read. Leave secret fields blank to preserve saved keys.
                                </p>
                            </div>
                            <button
                                type="submit"
                                disabled={paymentForm.processing}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {paymentForm.processing
                                    ? 'Saving...'
                                    : 'Save Payment Config'}
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Default Gateway</label>
                                <select
                                    value={paymentForm.data.default_gateway}
                                    onChange={(e) =>
                                        paymentForm.setData(
                                            'default_gateway',
                                            e.target.value as
                                                | 'stripe'
                                                | 'paypal'
                                                | 'razorpay'
                                                | 'manual',
                                        )
                                    }
                                    className={inputClass}
                                >
                                    <option value="stripe">Stripe</option>
                                    <option value="paypal">PayPal</option>
                                    <option value="razorpay">Razorpay</option>
                                    <option value="manual">Manual / Bank Transfer</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Billing Currency</label>
                                <select
                                    value={paymentForm.data.currency}
                                    onChange={(e) =>
                                        paymentForm.setData('currency', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    {CURRENCY_OPTIONS.map((c) => (
                                        <option key={c} value={c}>
                                            {c}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Gateway Cards */}
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {/* Stripe */}
                        <div className="polaris-card p-5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <CreditCard className="h-4 w-4 text-indigo-500" />
                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                        Stripe
                                    </h3>
                                </div>
                                <label className="flex items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={paymentForm.data.stripe.enabled}
                                        onChange={(e) =>
                                            paymentForm.setData('stripe', {
                                                ...paymentForm.data.stripe,
                                                enabled: e.target.checked,
                                            })
                                        }
                                        className="h-4 w-4 rounded text-[var(--crm-accent)]"
                                    />
                                    Enabled
                                </label>
                            </div>

                            <div className="mt-4 space-y-3">
                                <div>
                                    <label className={labelClass}>Mode</label>
                                    <select
                                        value={paymentForm.data.stripe.mode}
                                        onChange={(e) =>
                                            paymentForm.setData('stripe', {
                                                ...paymentForm.data.stripe,
                                                mode: e.target.value as 'test' | 'live',
                                            })
                                        }
                                        className={inputClass}
                                    >
                                        <option value="test">Test Mode</option>
                                        <option value="live">Live Mode</option>
                                    </select>
                                </div>

                                <div>
                                    <label className={labelClass}>Publishable Key</label>
                                    <input
                                        type="text"
                                        value={paymentForm.data.stripe.publishable_key}
                                        onChange={(e) =>
                                            paymentForm.setData('stripe', {
                                                ...paymentForm.data.stripe,
                                                publishable_key: e.target.value,
                                            })
                                        }
                                        placeholder="pk_test_..."
                                        className={inputClass}
                                    />
                                </div>

                                <div>
                                    <div className="mb-1.5 flex items-center justify-between">
                                        <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                            Secret Key
                                        </label>
                                        {payment?.stripe?.has_secret && (
                                            <Badge variant="emerald">
                                                Saved ({payment.stripe.secret_preview})
                                            </Badge>
                                        )}
                                    </div>
                                    <input
                                        type="password"
                                        value={paymentForm.data.stripe.secret_key}
                                        onChange={(e) =>
                                            paymentForm.setData('stripe', {
                                                ...paymentForm.data.stripe,
                                                secret_key: e.target.value,
                                            })
                                        }
                                        placeholder={
                                            payment?.stripe?.has_secret
                                                ? 'Leave blank to keep saved key'
                                                : 'sk_test_...'
                                        }
                                        className={inputClass}
                                    />
                                </div>

                                <div>
                                    <div className="mb-1.5 flex items-center justify-between">
                                        <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                            Webhook Signing Secret
                                        </label>
                                        {payment?.stripe?.has_webhook_secret && (
                                            <Badge variant="emerald">
                                                Saved (
                                                {payment.stripe.webhook_secret_preview})
                                            </Badge>
                                        )}
                                    </div>
                                    <input
                                        type="password"
                                        value={paymentForm.data.stripe.webhook_secret}
                                        onChange={(e) =>
                                            paymentForm.setData('stripe', {
                                                ...paymentForm.data.stripe,
                                                webhook_secret: e.target.value,
                                            })
                                        }
                                        placeholder="whsec_..."
                                        className={inputClass}
                                    />
                                </div>

                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-2.5 text-[11px]">
                                    <div className="mb-1 font-medium text-[var(--crm-text-muted)]">
                                        Webhook Endpoint URL
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <code className="truncate font-mono text-[var(--crm-text)]">
                                            {origin}/webhooks/stripe
                                        </code>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                copyText(
                                                    'stripe',
                                                    `${origin}/webhooks/stripe`,
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface)]"
                                        >
                                            {copiedWebhook === 'stripe' ? (
                                                <Check className="h-3 w-3" />
                                            ) : (
                                                <Copy className="h-3 w-3" />
                                            )}
                                            Copy
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* PayPal */}
                        <div className="polaris-card p-5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <CreditCard className="h-4 w-4 text-sky-600" />
                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                        PayPal
                                    </h3>
                                </div>
                                <label className="flex items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={paymentForm.data.paypal.enabled}
                                        onChange={(e) =>
                                            paymentForm.setData('paypal', {
                                                ...paymentForm.data.paypal,
                                                enabled: e.target.checked,
                                            })
                                        }
                                        className="h-4 w-4 rounded text-[var(--crm-accent)]"
                                    />
                                    Enabled
                                </label>
                            </div>

                            <div className="mt-4 space-y-3">
                                <div>
                                    <label className={labelClass}>Mode</label>
                                    <select
                                        value={paymentForm.data.paypal.mode}
                                        onChange={(e) =>
                                            paymentForm.setData('paypal', {
                                                ...paymentForm.data.paypal,
                                                mode: e.target.value as
                                                    | 'sandbox'
                                                    | 'live',
                                            })
                                        }
                                        className={inputClass}
                                    >
                                        <option value="sandbox">Sandbox</option>
                                        <option value="live">Live</option>
                                    </select>
                                </div>

                                <div>
                                    <label className={labelClass}>Client ID</label>
                                    <input
                                        type="text"
                                        value={paymentForm.data.paypal.client_id}
                                        onChange={(e) =>
                                            paymentForm.setData('paypal', {
                                                ...paymentForm.data.paypal,
                                                client_id: e.target.value,
                                            })
                                        }
                                        placeholder="PayPal Client ID"
                                        className={inputClass}
                                    />
                                </div>

                                <div>
                                    <div className="mb-1.5 flex items-center justify-between">
                                        <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                            Client Secret
                                        </label>
                                        {payment?.paypal?.has_secret && (
                                            <Badge variant="emerald">
                                                Saved ({payment.paypal.secret_preview})
                                            </Badge>
                                        )}
                                    </div>
                                    <input
                                        type="password"
                                        value={paymentForm.data.paypal.client_secret}
                                        onChange={(e) =>
                                            paymentForm.setData('paypal', {
                                                ...paymentForm.data.paypal,
                                                client_secret: e.target.value,
                                            })
                                        }
                                        placeholder={
                                            payment?.paypal?.has_secret
                                                ? 'Leave blank to keep saved secret'
                                                : 'Enter PayPal Client Secret'
                                        }
                                        className={inputClass}
                                    />
                                </div>

                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-2.5 text-[11px]">
                                    <div className="mb-1 font-medium text-[var(--crm-text-muted)]">
                                        Webhook Endpoint URL
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <code className="truncate font-mono text-[var(--crm-text)]">
                                            {origin}/webhooks/paypal
                                        </code>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                copyText(
                                                    'paypal',
                                                    `${origin}/webhooks/paypal`,
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface)]"
                                        >
                                            {copiedWebhook === 'paypal' ? (
                                                <Check className="h-3 w-3" />
                                            ) : (
                                                <Copy className="h-3 w-3" />
                                            )}
                                            Copy
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Razorpay */}
                        <div className="polaris-card p-5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <CreditCard className="h-4 w-4 text-emerald-600" />
                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                        Razorpay
                                    </h3>
                                </div>
                                <label className="flex items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={paymentForm.data.razorpay.enabled}
                                        onChange={(e) =>
                                            paymentForm.setData('razorpay', {
                                                ...paymentForm.data.razorpay,
                                                enabled: e.target.checked,
                                            })
                                        }
                                        className="h-4 w-4 rounded text-[var(--crm-accent)]"
                                    />
                                    Enabled
                                </label>
                            </div>

                            <div className="mt-4 space-y-3">
                                <div>
                                    <label className={labelClass}>Mode</label>
                                    <select
                                        value={paymentForm.data.razorpay.mode}
                                        onChange={(e) =>
                                            paymentForm.setData('razorpay', {
                                                ...paymentForm.data.razorpay,
                                                mode: e.target.value as 'test' | 'live',
                                            })
                                        }
                                        className={inputClass}
                                    >
                                        <option value="test">Test Mode</option>
                                        <option value="live">Live Mode</option>
                                    </select>
                                </div>

                                <div>
                                    <label className={labelClass}>Key ID</label>
                                    <input
                                        type="text"
                                        value={paymentForm.data.razorpay.key_id}
                                        onChange={(e) =>
                                            paymentForm.setData('razorpay', {
                                                ...paymentForm.data.razorpay,
                                                key_id: e.target.value,
                                            })
                                        }
                                        placeholder="rzp_test_..."
                                        className={inputClass}
                                    />
                                </div>

                                <div>
                                    <div className="mb-1.5 flex items-center justify-between">
                                        <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                            Key Secret
                                        </label>
                                        {payment?.razorpay?.has_secret && (
                                            <Badge variant="emerald">
                                                Saved ({payment.razorpay.secret_preview})
                                            </Badge>
                                        )}
                                    </div>
                                    <input
                                        type="password"
                                        value={paymentForm.data.razorpay.key_secret}
                                        onChange={(e) =>
                                            paymentForm.setData('razorpay', {
                                                ...paymentForm.data.razorpay,
                                                key_secret: e.target.value,
                                            })
                                        }
                                        placeholder={
                                            payment?.razorpay?.has_secret
                                                ? 'Leave blank to keep saved secret'
                                                : 'Enter Key Secret'
                                        }
                                        className={inputClass}
                                    />
                                </div>

                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-2.5 text-[11px]">
                                    <div className="mb-1 font-medium text-[var(--crm-text-muted)]">
                                        Webhook Endpoint URL
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <code className="truncate font-mono text-[var(--crm-text)]">
                                            {origin}/webhooks/razorpay
                                        </code>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                copyText(
                                                    'razorpay',
                                                    `${origin}/webhooks/razorpay`,
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface)]"
                                        >
                                            {copiedWebhook === 'razorpay' ? (
                                                <Check className="h-3 w-3" />
                                            ) : (
                                                <Copy className="h-3 w-3" />
                                            )}
                                            Copy
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Manual Bank */}
                        <div className="polaris-card p-5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <KeyRound className="h-4 w-4 text-amber-600" />
                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                        Manual / Bank Transfer
                                    </h3>
                                </div>
                                <label className="flex items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={paymentForm.data.manual.enabled}
                                        onChange={(e) =>
                                            paymentForm.setData('manual', {
                                                ...paymentForm.data.manual,
                                                enabled: e.target.checked,
                                            })
                                        }
                                        className="h-4 w-4 rounded text-[var(--crm-accent)]"
                                    />
                                    Enabled
                                </label>
                            </div>

                            <div className="mt-4">
                                <label className={labelClass}>
                                    Wire / Invoice Payment Instructions
                                </label>
                                <textarea
                                    rows={6}
                                    value={paymentForm.data.manual.instructions}
                                    onChange={(e) =>
                                        paymentForm.setData('manual', {
                                            ...paymentForm.data.manual,
                                            instructions: e.target.value,
                                        })
                                    }
                                    placeholder="Bank Name, IBAN / Routing Number, Reference format..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Plan Pricing & Quotas */}
                    <div className="polaris-card p-5">
                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                            SaaS Plan Pricing &amp; Default Quotas
                        </h3>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                Configure monthly/annual pricing and resource limits for Free, Pro, and Enterprise tiers.
                            </p>
                            <button
                                type="button"
                                onClick={() => switchTab('plans')}
                                className="text-xs font-semibold text-[var(--crm-accent)] hover:underline"
                            >
                                Edit names, features &amp; badges in Plans &amp; Pricing →
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                            {(['free', 'pro', 'enterprise'] as const).map((tier) => (
                                <div
                                    key={tier}
                                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4"
                                >
                                    <div className="mb-3 flex items-center justify-between">
                                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--crm-text)]">
                                            {tier} Plan
                                        </span>
                                        <Badge
                                            variant={
                                                tier === 'enterprise'
                                                    ? 'violet'
                                                    : tier === 'pro'
                                                      ? 'indigo'
                                                      : 'neutral'
                                            }
                                        >
                                            {tier}
                                        </Badge>
                                    </div>

                                    <div className="space-y-3">
                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <label className={labelClass}>
                                                    Monthly ({paymentForm.data.currency})
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    value={
                                                        paymentForm.data.plans[tier]
                                                            .price_monthly
                                                    }
                                                    onChange={(e) =>
                                                        paymentForm.setData('plans', {
                                                            ...paymentForm.data.plans,
                                                            [tier]: {
                                                                ...paymentForm.data.plans[
                                                                    tier
                                                                ],
                                                                price_monthly:
                                                                    e.target.value,
                                                            },
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Yearly ({paymentForm.data.currency})
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    value={
                                                        paymentForm.data.plans[tier]
                                                            .price_yearly
                                                    }
                                                    onChange={(e) =>
                                                        paymentForm.setData('plans', {
                                                            ...paymentForm.data.plans,
                                                            [tier]: {
                                                                ...paymentForm.data.plans[
                                                                    tier
                                                                ],
                                                                price_yearly:
                                                                    e.target.value,
                                                            },
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <label className={labelClass}>
                                                    Seats Limit
                                                </label>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    value={
                                                        paymentForm.data.plans[tier]
                                                            .seats_limit
                                                    }
                                                    onChange={(e) =>
                                                        paymentForm.setData('plans', {
                                                            ...paymentForm.data.plans,
                                                            [tier]: {
                                                                ...paymentForm.data.plans[
                                                                    tier
                                                                ],
                                                                seats_limit:
                                                                    e.target.value,
                                                            },
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    AI Credits
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={
                                                        paymentForm.data.plans[tier]
                                                            .ai_credits_limit
                                                    }
                                                    onChange={(e) =>
                                                        paymentForm.setData('plans', {
                                                            ...paymentForm.data.plans,
                                                            [tier]: {
                                                                ...paymentForm.data.plans[
                                                                    tier
                                                                ],
                                                                ai_credits_limit:
                                                                    e.target.value,
                                                            },
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </form>
            )}

            {/* 4b. PLANS & PRICING */}
            {activeTab === 'plans' && (
                <form onSubmit={handleSavePlans} className="space-y-5">
                    <div className="polaris-card p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                        Subscription Plans &amp; Quotas
                                    </h2>
                                    <Badge variant="emerald">
                                        Synced Live to CRM Dashboard
                                    </Badge>
                                </div>
                                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                    Configure plan names, pricing, seat limits, AI credits, and feature lists displayed in workspace dashboards and billing.
                                </p>
                            </div>
                            <button
                                type="submit"
                                disabled={savingPlans}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {savingPlans ? 'Saving Plans...' : 'Save Plans & Pricing'}
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div>
                                <label className={labelClass}>Billing Currency</label>
                                <select
                                    value={plansCurrency}
                                    onChange={(e) => setPlansCurrency(e.target.value)}
                                    className={inputClass}
                                >
                                    {CURRENCY_OPTIONS.map((c) => (
                                        <option key={c} value={c}>
                                            {c}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Default Plan for New Signups</label>
                                <select
                                    value={plansDefaultSignup}
                                    onChange={(e) =>
                                        setPlansDefaultSignup(e.target.value as OrganizationPlan)
                                    }
                                    className={inputClass}
                                >
                                    <option value="free">
                                        {plansDraft.free.name || 'Free'} (free)
                                    </option>
                                    <option value="pro">
                                        {plansDraft.pro.name || 'Pro'} (pro)
                                    </option>
                                    <option value="enterprise">
                                        {plansDraft.enterprise.name || 'Enterprise'} (enterprise)
                                    </option>
                                </select>
                            </div>
                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3.5 py-2.5">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Active Subscribers
                                </div>
                                <div className="mt-1 flex items-center gap-3 text-xs font-medium text-[var(--crm-text)]">
                                    <span className="inline-flex items-center gap-1">
                                        <Users className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                        {(planStats.free ?? 0) +
                                            (planStats.pro ?? 0) +
                                            (planStats.enterprise ?? 0)}{' '}
                                        workspaces
                                    </span>
                                    <span className="text-[var(--crm-text-muted)]">
                                        ({planStats.free ?? 0} Free · {planStats.pro ?? 0} Pro ·{' '}
                                        {planStats.enterprise ?? 0} Ent)
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                        {(['free', 'pro', 'enterprise'] as const).map((tier) => {
                            const draft = plansDraft[tier];
                            const monthly = Number(draft.price_monthly) || 0;
                            const yearly = Number(draft.price_yearly) || 0;
                            const yearlySavingsPct =
                                monthly > 0 && yearly < monthly * 12
                                    ? Math.round((1 - yearly / (monthly * 12)) * 100)
                                    : 0;
                            const updateTier = (patch: Partial<typeof draft>) =>
                                setPlansDraft((prev) => ({
                                    ...prev,
                                    [tier]: { ...prev[tier], ...patch },
                                }));

                            return (
                                <div
                                    key={tier}
                                    className={`polaris-card flex flex-col justify-between p-5 ${
                                        draft.highlighted
                                            ? 'ring-2 ring-[var(--crm-accent)]'
                                            : ''
                                    }`}
                                >
                                    <div className="space-y-3.5">
                                        <div className="flex items-center justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                            <div className="flex items-center gap-2">
                                                <Badge
                                                    variant={
                                                        tier === 'enterprise'
                                                            ? 'violet'
                                                            : tier === 'pro'
                                                              ? 'indigo'
                                                              : 'neutral'
                                                    }
                                                >
                                                    {tier.toUpperCase()}
                                                </Badge>
                                                <span className="text-xs text-[var(--crm-text-muted)]">
                                                    {planStats[tier] ?? 0} workspace
                                                    {(planStats[tier] ?? 0) === 1 ? '' : 's'}
                                                </span>
                                            </div>
                                            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--crm-text)]">
                                                <input
                                                    type="checkbox"
                                                    checked={draft.is_active}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            is_active: e.target.checked,
                                                        })
                                                    }
                                                    className="h-4 w-4 rounded text-[var(--crm-accent)]"
                                                />
                                                Active
                                            </label>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5">
                                            <div>
                                                <label className={labelClass}>Display Name</label>
                                                <input
                                                    type="text"
                                                    value={draft.name}
                                                    onChange={(e) =>
                                                        updateTier({ name: e.target.value })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Badge Label</label>
                                                <input
                                                    type="text"
                                                    value={draft.badge}
                                                    onChange={(e) =>
                                                        updateTier({ badge: e.target.value })
                                                    }
                                                    placeholder="e.g. Most Popular"
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className={labelClass}>Tagline</label>
                                            <input
                                                type="text"
                                                value={draft.tagline}
                                                onChange={(e) =>
                                                    updateTier({ tagline: e.target.value })
                                                }
                                                placeholder="Short summary for billing cards"
                                                className={inputClass}
                                            />
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5">
                                            <div>
                                                <label className={labelClass}>
                                                    Monthly ({plansCurrency})
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    value={draft.price_monthly}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            price_monthly: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <div className="flex items-center justify-between">
                                                    <label className={labelClass}>
                                                        Yearly ({plansCurrency})
                                                    </label>
                                                    {yearlySavingsPct > 0 && (
                                                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                                            Save {yearlySavingsPct}%
                                                        </span>
                                                    )}
                                                </div>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    value={draft.price_yearly}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            price_yearly: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5">
                                            <div>
                                                <label className={labelClass}>Seats Limit</label>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    value={draft.seats_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            seats_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>AI Credits / mo</label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.ai_credits_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            ai_credits_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Contacts Quota (0 = ∞)
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.contacts_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            contacts_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Companies Quota (0 = ∞)
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.companies_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            companies_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Deals Quota (0 = ∞)
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.deals_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            deals_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Quotations Quota (0 = ∞)
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.quotes_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            quotes_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Projects Quota (0 = ∞)
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.projects_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            projects_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Tasks Quota (0 = ∞)
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.tasks_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            tasks_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div className="col-span-2">
                                                <label className={labelClass}>
                                                    Properties Quota (0 = ∞)
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.properties_limit}
                                                    onChange={(e) =>
                                                        updateTier({
                                                            properties_limit: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className={labelClass}>
                                                Plan-Gated Modules &amp; Features
                                            </label>
                                            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-2.5">
                                                {(
                                                    [
                                                        ['contacts', 'Contacts'],
                                                        ['companies', 'Companies'],
                                                        ['deals', 'Deals'],
                                                        ['quotes', 'Quotations'],
                                                        ['projects', 'Projects'],
                                                        ['tasks', 'Tasks'],
                                                        ['properties', 'Properties'],
                                                        ['invoices', 'Invoices'],
                                                        ['contracts', 'Contracts'],
                                                        ['subscriptions', 'Subscriptions'],
                                                        ['automations', 'Automations'],
                                                        ['landing_pages', 'Landing Pages'],
                                                        ['page_builder', 'Page Builder'],
                                                        ['client_portal', 'Client Portal'],
                                                        ['custom_fields', 'Custom Fields'],
                                                        ['custom_domains', 'Custom Domains'],
                                                        ['api_keys', 'API Keys'],
                                                        ['webhooks', 'Webhooks'],
                                                        ['payment_gateways', 'Payment Gateways'],
                                                        ['whatsapp', 'WhatsApp API'],
                                                        ['sms_marketing', 'SMS Marketing'],
                                                        ['ads_management', 'Ads Management'],
                                                    ] as const
                                                ).map(([gateKey, gateLabel]) => (
                                                    <label
                                                        key={gateKey}
                                                        className="flex cursor-pointer items-center gap-1.5 text-[11.5px] text-[var(--crm-text)]"
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={Boolean(
                                                                draft.gates?.[gateKey],
                                                            )}
                                                            onChange={(e) =>
                                                                updateTier({
                                                                    gates: {
                                                                        ...draft.gates,
                                                                        [gateKey]: e.target.checked,
                                                                    },
                                                                })
                                                            }
                                                            className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] text-[var(--crm-primary)]"
                                                        />
                                                        <span>{gateLabel}</span>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>

                                        <div>
                                            <div className="mb-1 flex items-center justify-between">
                                                <label className={labelClass}>
                                                    Included Features (one per line)
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        updateTier({
                                                            highlighted: !draft.highlighted,
                                                        })
                                                    }
                                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                                                        draft.highlighted
                                                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]'
                                                    }`}
                                                >
                                                    <Star className="h-3 w-3" />
                                                    {draft.highlighted ? 'Highlighted' : 'Highlight'}
                                                </button>
                                            </div>
                                            <textarea
                                                rows={4}
                                                value={draft.featuresText}
                                                onChange={(e) =>
                                                    updateTier({ featuresText: e.target.value })
                                                }
                                                placeholder="One feature highlight per line..."
                                                className={inputClass}
                                            />
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </form>
            )}

            {/* 5. CLOUDFLARE INTEGRATION */}
            {activeTab === 'cloudflare' && (
                <form onSubmit={handleSaveCloudflare} className="polaris-card p-6">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                    Cloudflare DNS &amp; Custom Hostnames
                                </h2>
                                <Badge
                                    variant={
                                        cfForm.data.mode === 'live' ? 'emerald' : 'amber'
                                    }
                                    dot
                                >
                                    {cfForm.data.mode === 'live'
                                        ? 'Live API Mode'
                                        : 'Sandbox Mode'}
                                </Badge>
                            </div>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Automate tenant subdomains and Cloudflare for SaaS custom domain SSL provisioning.
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={testingCf}
                                onClick={handleTestCloudflare}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                            >
                                <Wifi className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                {testingCf
                                    ? 'Testing...'
                                    : 'Test Cloudflare Connection'}
                            </button>
                            <button
                                type="submit"
                                disabled={cfForm.processing}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {cfForm.processing ? 'Saving...' : 'Save Cloudflare'}
                            </button>
                        </div>
                    </div>

                    <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5">
                            <input
                                type="checkbox"
                                checked={cfForm.data.enabled}
                                onChange={(e) =>
                                    cfForm.setData('enabled', e.target.checked)
                                }
                                className="mt-0.5 h-4 w-4 rounded text-[var(--crm-accent)]"
                            />
                            <div>
                                <div className="text-xs font-semibold text-[var(--crm-text)]">
                                    Enable Cloudflare Domain Provisioning
                                </div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    Allows workspace admins to register subdomains and custom domains.
                                </div>
                            </div>
                        </label>

                        <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5">
                            <input
                                type="checkbox"
                                checked={cfForm.data.proxied}
                                onChange={(e) =>
                                    cfForm.setData('proxied', e.target.checked)
                                }
                                className="mt-0.5 h-4 w-4 rounded text-[var(--crm-accent)]"
                            />
                            <div>
                                <div className="text-xs font-semibold text-[var(--crm-text)]">
                                    Proxy Traffic via Cloudflare (Orange Cloud)
                                </div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    Enable DDoS protection, edge SSL, and CDN caching on tenant DNS records.
                                </div>
                            </div>
                        </label>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                            <label className={labelClass}>Execution Mode</label>
                            <select
                                value={cfForm.data.mode}
                                onChange={(e) =>
                                    cfForm.setData(
                                        'mode',
                                        e.target.value as 'sandbox' | 'live',
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="sandbox">
                                    Sandbox (Local Simulation / No API calls)
                                </option>
                                <option value="live">
                                    Live (Real Cloudflare v4 API calls)
                                </option>
                            </select>
                        </div>

                        <div>
                            <label className={labelClass}>SSL Mode</label>
                            <select
                                value={cfForm.data.ssl_mode}
                                onChange={(e) =>
                                    cfForm.setData(
                                        'ssl_mode',
                                        e.target.value as
                                            | 'flexible'
                                            | 'full'
                                            | 'strict'
                                            | 'off',
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="strict">Full (Strict)</option>
                                <option value="full">Full</option>
                                <option value="flexible">Flexible</option>
                                <option value="off">Off</option>
                            </select>
                        </div>

                        <div className="md:col-span-2">
                            <div className="mb-1.5 flex items-center justify-between">
                                <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Cloudflare API Token (Zone:DNS:Edit + SSL &amp; Custom Hostnames)
                                </label>
                                {cloudflare?.has_api_token && (
                                    <Badge variant="emerald">
                                        Saved ({cloudflare.api_token_preview})
                                    </Badge>
                                )}
                            </div>
                            <input
                                type="password"
                                value={cfForm.data.api_token}
                                onChange={(e) =>
                                    cfForm.setData('api_token', e.target.value)
                                }
                                placeholder={
                                    cloudflare?.has_api_token
                                        ? 'Leave blank to keep existing API token'
                                        : 'Enter Cloudflare API Bearer Token'
                                }
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Zone ID</label>
                            <input
                                type="text"
                                value={cfForm.data.zone_id}
                                onChange={(e) =>
                                    cfForm.setData('zone_id', e.target.value)
                                }
                                placeholder="e.g. 023e105f4ecef8ad9ca31a8372d0c353"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Account ID</label>
                            <input
                                type="text"
                                value={cfForm.data.account_id}
                                onChange={(e) =>
                                    cfForm.setData('account_id', e.target.value)
                                }
                                placeholder="e.g. 9a7806061c88ada191ed06f989cc3dac"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Platform Base Domain</label>
                            <input
                                type="text"
                                value={cfForm.data.base_domain}
                                onChange={(e) =>
                                    cfForm.setData('base_domain', e.target.value)
                                }
                                placeholder="modrixcrm.io"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>CNAME Target</label>
                            <input
                                type="text"
                                value={cfForm.data.cname_target}
                                onChange={(e) =>
                                    cfForm.setData('cname_target', e.target.value)
                                }
                                placeholder="customers.modrixcrm.io"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>
                                Fallback Origin (Custom Hostnames)
                            </label>
                            <input
                                type="text"
                                value={cfForm.data.fallback_origin}
                                onChange={(e) =>
                                    cfForm.setData('fallback_origin', e.target.value)
                                }
                                placeholder="app.modrixcrm.io"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Subdomain A-Record IP</label>
                            <input
                                type="text"
                                value={cfForm.data.subdomain_ip}
                                onChange={(e) =>
                                    cfForm.setData('subdomain_ip', e.target.value)
                                }
                                placeholder="203.0.113.10"
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="mt-5 flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-3.5 py-2.5 text-xs text-[var(--crm-text-muted)]">
                        <Globe className="h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                        <span>
                            Workspace custom domains will point CNAME to{' '}
                            <code className="font-mono text-[var(--crm-text)]">
                                {cfForm.data.cname_target || 'customers.modrixcrm.io'}
                            </code>{' '}
                            and subdomains will provision under{' '}
                            <code className="font-mono text-[var(--crm-text)]">
                                *.{cfForm.data.base_domain || 'modrixcrm.io'}
                            </code>
                            .
                        </span>
                    </div>
                </form>
            )}

            {/* 6. AI API & MULTI-PROVIDER LLMS */}
            {activeTab === 'ai' && (
                <form onSubmit={handleSaveAi} className="space-y-5">
                    {/* Top Platform AI Controls Card */}
                    <div className="polaris-card p-6">
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                        Multi-Provider AI Platform API
                                    </h2>
                                    <Badge
                                        variant={aiEnabled ? 'emerald' : 'neutral'}
                                        dot
                                    >
                                        {aiEnabled ? 'AI Enabled' : 'AI Disabled'}
                                    </Badge>
                                </div>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Configure Anthropic Claude, OpenAI, DeepSeek, Kimi K3, and Google Gemini keys for all connected workspaces.
                                </p>
                            </div>
                            <button
                                type="submit"
                                disabled={savingAi}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {savingAi ? 'Saving...' : 'Save AI Settings'}
                            </button>
                        </div>

                        <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                            <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5">
                                <input
                                    type="checkbox"
                                    checked={aiEnabled}
                                    onChange={(e) => setAiEnabled(e.target.checked)}
                                    className="mt-0.5 h-4 w-4 rounded text-[var(--crm-accent)]"
                                />
                                <div>
                                    <div className="text-xs font-semibold text-[var(--crm-text)]">
                                        Enable Platform AI API
                                    </div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Master switch enabling AI Copilot, Deal Scoring, and Project Task Generation across workspaces.
                                    </div>
                                </div>
                            </label>

                            <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5">
                                <input
                                    type="checkbox"
                                    checked={aiAllowOverride}
                                    onChange={(e) =>
                                        setAiAllowOverride(e.target.checked)
                                    }
                                    className="mt-0.5 h-4 w-4 rounded text-[var(--crm-accent)]"
                                />
                                <div>
                                    <div className="text-xs font-semibold text-[var(--crm-text)]">
                                        Allow Workspace Custom API Keys (BYOK)
                                    </div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Let workspace admins supply their own provider key instead of using SuperAdmin credentials.
                                    </div>
                                </div>
                            </label>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div>
                                <label className={labelClass}>
                                    Default Active Provider
                                </label>
                                <select
                                    value={aiDefaultProvider}
                                    onChange={(e) =>
                                        setAiDefaultProvider(
                                            e.target.value as AiProviderId,
                                        )
                                    }
                                    className={inputClass}
                                >
                                    {resolvedProviders.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className={labelClass}>
                                    Temperature (0.0 – 2.0)
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    max={2}
                                    step="0.1"
                                    value={aiTemperature}
                                    onChange={(e) =>
                                        setAiTemperature(e.target.value)
                                    }
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>Max Tokens</label>
                                <input
                                    type="number"
                                    min={64}
                                    max={32000}
                                    step={50}
                                    value={aiMaxTokens}
                                    onChange={(e) => setAiMaxTokens(e.target.value)}
                                    className={inputClass}
                                />
                            </div>

                            <div className="md:col-span-3">
                                <label className={labelClass}>
                                    Global System Prompt Prefix (optional)
                                </label>
                                <textarea
                                    rows={2}
                                    value={aiSystemPrefix}
                                    onChange={(e) =>
                                        setAiSystemPrefix(e.target.value)
                                    }
                                    placeholder="Optional platform-wide guidance prepended to AI Copilot and scoring prompts..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Per-Provider Cards */}
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                        {resolvedProviders.map((provider) => {
                            const draft = aiProviderDrafts[provider.id] ?? {
                                enabled: provider.enabled,
                                api_key: '',
                                clear_api_key: false,
                                model: provider.model || provider.default_model,
                                base_url:
                                    provider.base_url || provider.default_base_url,
                            };
                            const isDefault = aiDefaultProvider === provider.id;
                            const isConfigured =
                                (provider.has_key && !draft.clear_api_key) ||
                                draft.api_key.trim() !== '';
                            const showKey = Boolean(aiShowKeys[provider.id]);
                            const customMode = Boolean(
                                aiCustomModelMode[provider.id],
                            );
                            const testResult = aiTestResults[provider.id];
                            const isTesting = testingAiProvider === provider.id;

                            return (
                                <div
                                    key={provider.id}
                                    className={`polaris-card flex flex-col justify-between p-5 ${
                                        isDefault
                                            ? 'ring-1 ring-[var(--crm-accent)]'
                                            : ''
                                    }`}
                                >
                                    <div>
                                        {/* Header */}
                                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--crm-border)] pb-3.5">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                                        {provider.name}
                                                    </h3>
                                                    {isDefault && (
                                                        <Badge variant="violet">
                                                            Default
                                                        </Badge>
                                                    )}
                                                    {isConfigured ? (
                                                        <Badge
                                                            variant="emerald"
                                                            dot
                                                        >
                                                            Configured
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="neutral">
                                                            No Key
                                                        </Badge>
                                                    )}
                                                    {draft.enabled && (
                                                        <Badge variant="sky">
                                                            Enabled
                                                        </Badge>
                                                    )}
                                                </div>
                                                <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                                    {provider.description}
                                                </p>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                {!isDefault && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setAiDefaultProvider(
                                                                provider.id,
                                                            );
                                                            updateProviderDraft(
                                                                provider.id,
                                                                {
                                                                    enabled: true,
                                                                },
                                                            );
                                                        }}
                                                        className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        Set as Default
                                                    </button>
                                                )}
                                                <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--crm-text)]">
                                                    <input
                                                        type="checkbox"
                                                        checked={draft.enabled}
                                                        onChange={(e) =>
                                                            updateProviderDraft(
                                                                provider.id,
                                                                {
                                                                    enabled:
                                                                        e.target
                                                                            .checked,
                                                                },
                                                            )
                                                        }
                                                        className="h-4 w-4 rounded text-[var(--crm-accent)]"
                                                    />
                                                    Enable
                                                </label>
                                            </div>
                                        </div>

                                        {/* Fields */}
                                        <div className="mt-4 space-y-3.5">
                                            {/* Secret API Key */}
                                            <div>
                                                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                                        API Key
                                                    </label>
                                                    <div className="flex items-center gap-2">
                                                        {provider.has_key &&
                                                            !draft.clear_api_key && (
                                                                <>
                                                                    <Badge variant="emerald">
                                                                        Saved (
                                                                        {
                                                                            provider.key_preview
                                                                        }
                                                                        )
                                                                    </Badge>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            updateProviderDraft(
                                                                                provider.id,
                                                                                {
                                                                                    clear_api_key: true,
                                                                                    api_key:
                                                                                        '',
                                                                                },
                                                                            )
                                                                        }
                                                                        className="text-[11px] font-medium text-[#8E1F0B] hover:underline dark:text-rose-400"
                                                                    >
                                                                        Clear Key
                                                                    </button>
                                                                </>
                                                            )}
                                                        {draft.clear_api_key && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    updateProviderDraft(
                                                                        provider.id,
                                                                        {
                                                                            clear_api_key: false,
                                                                        },
                                                                    )
                                                                }
                                                                className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                Undo Clear
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="relative">
                                                    <input
                                                        type={
                                                            showKey
                                                                ? 'text'
                                                                : 'password'
                                                        }
                                                        value={draft.api_key}
                                                        onChange={(e) =>
                                                            updateProviderDraft(
                                                                provider.id,
                                                                {
                                                                    api_key:
                                                                        e.target
                                                                            .value,
                                                                    clear_api_key: false,
                                                                },
                                                            )
                                                        }
                                                        placeholder={
                                                            draft.clear_api_key
                                                                ? 'Key will be removed on save'
                                                                : provider.has_key
                                                                  ? 'Leave blank to keep saved key'
                                                                  : `Enter ${provider.name} API key`
                                                        }
                                                        className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-3 pr-10 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setAiShowKeys(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    [provider.id]:
                                                                        !showKey,
                                                                }),
                                                            )
                                                        }
                                                        aria-label={
                                                            showKey
                                                                ? 'Hide API key'
                                                                : 'Show API key'
                                                        }
                                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        {showKey ? (
                                                            <EyeOff className="h-4 w-4" />
                                                        ) : (
                                                            <Eye className="h-4 w-4" />
                                                        )}
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Model Selector + Custom Model Option */}
                                            <div>
                                                <div className="mb-1.5 flex items-center justify-between">
                                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                                        Model
                                                    </label>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setAiCustomModelMode(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    [provider.id]:
                                                                        !customMode,
                                                                }),
                                                            )
                                                        }
                                                        className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                                                    >
                                                        {customMode
                                                            ? 'Choose suggested model'
                                                            : 'Enter custom model ID'}
                                                    </button>
                                                </div>

                                                {customMode ? (
                                                    <input
                                                        type="text"
                                                        value={draft.model}
                                                        onChange={(e) =>
                                                            updateProviderDraft(
                                                                provider.id,
                                                                {
                                                                    model: e
                                                                        .target
                                                                        .value,
                                                                },
                                                            )
                                                        }
                                                        placeholder={
                                                            provider.default_model
                                                        }
                                                        className={inputClass}
                                                    />
                                                ) : (
                                                    <select
                                                        value={
                                                            provider.suggested_models.includes(
                                                                draft.model,
                                                            )
                                                                ? draft.model
                                                                : '__custom__'
                                                        }
                                                        onChange={(e) => {
                                                            const val =
                                                                e.target.value;
                                                            if (
                                                                val ===
                                                                '__custom__'
                                                            ) {
                                                                setAiCustomModelMode(
                                                                    (prev) => ({
                                                                        ...prev,
                                                                        [provider.id]: true,
                                                                    }),
                                                                );
                                                            } else {
                                                                updateProviderDraft(
                                                                    provider.id,
                                                                    {
                                                                        model: val,
                                                                    },
                                                                );
                                                            }
                                                        }}
                                                        className={inputClass}
                                                    >
                                                        {provider.suggested_models.map(
                                                            (m) => (
                                                                <option
                                                                    key={m}
                                                                    value={m}
                                                                >
                                                                    {m}
                                                                </option>
                                                            ),
                                                        )}
                                                        <option value="__custom__">
                                                            Custom model...
                                                        </option>
                                                    </select>
                                                )}
                                            </div>

                                            {/* Base URL */}
                                            <div>
                                                <div className="mb-1.5 flex items-center justify-between">
                                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                                        API Base URL
                                                    </label>
                                                    {draft.base_url !==
                                                        provider.default_base_url && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                updateProviderDraft(
                                                                    provider.id,
                                                                    {
                                                                        base_url:
                                                                            provider.default_base_url,
                                                                    },
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            <RotateCcw className="h-3 w-3" />
                                                            Reset default
                                                        </button>
                                                    )}
                                                </div>
                                                <input
                                                    type="url"
                                                    value={draft.base_url}
                                                    onChange={(e) =>
                                                        updateProviderDraft(
                                                            provider.id,
                                                            {
                                                                base_url:
                                                                    e.target
                                                                        .value,
                                                            },
                                                        )
                                                    }
                                                    placeholder={
                                                        provider.default_base_url
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Test Connection & Inline Status */}
                                    <div className="mt-4 space-y-2.5 border-t border-[var(--crm-border)] pt-3.5">
                                        <button
                                            type="button"
                                            disabled={isTesting}
                                            onClick={() =>
                                                handleTestAiProvider(provider)
                                            }
                                            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-3 text-xs font-semibold text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] disabled:opacity-50"
                                        >
                                            <Wifi className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                            {isTesting
                                                ? `Testing ${provider.name}...`
                                                : `Test ${provider.name} Connection`}
                                        </button>

                                        {testResult && (
                                            <div
                                                className={`rounded-lg border px-3 py-2 text-xs ${
                                                    testResult.ok
                                                        ? 'border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                                                        : 'border-[#FBC7CE] bg-[#FEE8EB] text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2 font-semibold">
                                                    <span className="flex items-center gap-1.5">
                                                        {testResult.ok ? (
                                                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                                        ) : (
                                                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                                        )}
                                                        {testResult.ok
                                                            ? `Connected (${testResult.model})`
                                                            : 'Connection Failed'}
                                                    </span>
                                                    {typeof testResult.latency_ms ===
                                                        'number' && (
                                                        <span className="tabular-nums text-[11px] opacity-80">
                                                            {testResult.latency_ms}ms
                                                        </span>
                                                    )}
                                                </div>
                                                {(testResult.reply ||
                                                    testResult.error) && (
                                                    <p className="mt-1 break-words text-[11px] opacity-90">
                                                        {testResult.ok
                                                            ? testResult.reply
                                                            : testResult.error}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Sticky Save Footer */}
                    <div className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)]/95 px-5 py-3 shadow-md backdrop-blur-sm">
                        <div className="text-xs text-[var(--crm-text-muted)]">
                            Active default provider:{' '}
                            <strong className="text-[var(--crm-text)]">
                                {resolvedProviders.find(
                                    (p) => p.id === aiDefaultProvider,
                                )?.name ?? aiDefaultProvider}
                            </strong>
                        </div>
                        <button
                            type="submit"
                            disabled={savingAi}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {savingAi ? 'Saving AI Settings...' : 'Save AI Settings'}
                        </button>
                    </div>
                </form>
            )}

            {/* 7. OAUTH & INTEGRATIONS */}
            {activeTab === 'oauth' && (
                <form onSubmit={handleSaveOauth} className="space-y-5">
                    <div className="polaris-card p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                    Platform OAuth & Integrations
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Configure global Microsoft Outlook / Entra ID and Google / Gmail OAuth credentials for SSO login and workspace Calendar & Email sync.
                                </p>
                            </div>
                            <button
                                type="submit"
                                disabled={oauthForm.processing}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {oauthForm.processing ? 'Saving...' : 'Save OAuth Settings'}
                            </button>
                        </div>

                        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
                            {/* Microsoft Outlook / Entra ID OAuth Card */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-5">
                                <div className="flex items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                                Microsoft Outlook / Entra ID
                                            </h3>
                                            {oauth?.has_outlook_secret && (
                                                <Badge variant="emerald">Configured</Badge>
                                            )}
                                        </div>
                                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                            Azure AD / Microsoft 365 OAuth 2.0 application credentials.
                                        </p>
                                    </div>
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            checked={oauthForm.data.outlook_enabled}
                                            onChange={(e) =>
                                                oauthForm.setData('outlook_enabled', e.target.checked)
                                            }
                                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                        />
                                        Enable
                                    </label>
                                </div>

                                <div className="mt-4 space-y-3.5">
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-xs font-medium text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={oauthForm.data.outlook_login_enabled}
                                                onChange={(e) =>
                                                    oauthForm.setData(
                                                        'outlook_login_enabled',
                                                        e.target.checked,
                                                    )
                                                }
                                                className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                            />
                                            Allow Login on /login
                                        </label>
                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-xs font-medium text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={oauthForm.data.outlook_sync_enabled}
                                                onChange={(e) =>
                                                    oauthForm.setData(
                                                        'outlook_sync_enabled',
                                                        e.target.checked,
                                                    )
                                                }
                                                className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                            />
                                            Allow Calendar & Email Sync
                                        </label>
                                    </div>

                                    <div>
                                        <label className={labelClass}>Application (Client) ID</label>
                                        <input
                                            type="text"
                                            value={oauthForm.data.outlook_client_id}
                                            onChange={(e) =>
                                                oauthForm.setData('outlook_client_id', e.target.value)
                                            }
                                            placeholder="00000000-0000-0000-0000-000000000000"
                                            className={inputClass}
                                        />
                                    </div>

                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between">
                                            <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                                Client Secret
                                            </label>
                                            {oauth?.has_outlook_secret && (
                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                    Saved ({oauth.outlook_secret_preview || '••••'})
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <input
                                                type={showOutlookSecret ? 'text' : 'password'}
                                                value={oauthForm.data.outlook_client_secret}
                                                onChange={(e) =>
                                                    oauthForm.setData(
                                                        'outlook_client_secret',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder={
                                                    oauth?.has_outlook_secret
                                                        ? 'Leave blank to keep existing secret'
                                                        : 'Enter Microsoft Client Secret'
                                                }
                                                className={`${inputClass} pr-10`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowOutlookSecret((v) => !v)}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                aria-label="Toggle Outlook client secret visibility"
                                            >
                                                {showOutlookSecret ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    <div>
                                        <label className={labelClass}>Directory (Tenant) ID</label>
                                        <input
                                            type="text"
                                            value={oauthForm.data.outlook_tenant_id}
                                            onChange={(e) =>
                                                oauthForm.setData('outlook_tenant_id', e.target.value)
                                            }
                                            placeholder="common"
                                            className={inputClass}
                                        />
                                        <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                            Use <code className="font-mono">common</code> for multi-tenant & personal accounts, or your specific Entra ID Tenant GUID.
                                        </p>
                                    </div>

                                    <div className="space-y-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3">
                                        <div className="text-[11.5px] font-semibold text-[var(--crm-text)]">
                                            Redirect URIs (add both to Azure App Registration)
                                        </div>
                                        {[
                                            {
                                                key: 'outlook_login',
                                                label: 'Login Redirect URI',
                                                uri:
                                                    oauthCallbacks?.outlook_login ||
                                                    `${origin}/auth/oauth/outlook/callback`,
                                            },
                                            {
                                                key: 'outlook_sync',
                                                label: 'Calendar & Email Sync URI',
                                                uri:
                                                    oauthCallbacks?.outlook_sync ||
                                                    `${origin}/integrations/oauth/outlook/callback`,
                                            },
                                        ].map((item) => (
                                            <div key={item.key} className="space-y-1">
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {item.label}
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <code className="flex-1 truncate rounded bg-[var(--crm-surface-muted)] px-2 py-1 font-mono text-[11px] text-[var(--crm-text)]">
                                                        {item.uri}
                                                    </code>
                                                    <button
                                                        type="button"
                                                        onClick={() => copyOauthUri(item.key, item.uri)}
                                                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                                    >
                                                        {copiedOauthUri === item.key ? (
                                                            <>
                                                                <Check className="h-3 w-3 text-emerald-600" />
                                                                Copied
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Copy className="h-3 w-3" />
                                                                Copy
                                                            </>
                                                        )}
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Google / Gmail OAuth Card */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-5">
                                <div className="flex items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                                Google / Gmail OAuth
                                            </h3>
                                            {oauth?.has_google_secret && (
                                                <Badge variant="emerald">Configured</Badge>
                                            )}
                                        </div>
                                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                            Google Cloud OAuth 2.0 credentials for Sign-In, Calendar, and Gmail sync.
                                        </p>
                                    </div>
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            checked={oauthForm.data.google_enabled}
                                            onChange={(e) =>
                                                oauthForm.setData('google_enabled', e.target.checked)
                                            }
                                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                        />
                                        Enable
                                    </label>
                                </div>

                                <div className="mt-4 space-y-3.5">
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-xs font-medium text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={oauthForm.data.google_login_enabled}
                                                onChange={(e) =>
                                                    oauthForm.setData(
                                                        'google_login_enabled',
                                                        e.target.checked,
                                                    )
                                                }
                                                className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                            />
                                            Allow Login on /login
                                        </label>
                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-xs font-medium text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={oauthForm.data.google_sync_enabled}
                                                onChange={(e) =>
                                                    oauthForm.setData(
                                                        'google_sync_enabled',
                                                        e.target.checked,
                                                    )
                                                }
                                                className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                            />
                                            Allow Calendar & Email Sync
                                        </label>
                                    </div>

                                    <div>
                                        <label className={labelClass}>Google Client ID</label>
                                        <input
                                            type="text"
                                            value={oauthForm.data.google_client_id}
                                            onChange={(e) =>
                                                oauthForm.setData('google_client_id', e.target.value)
                                            }
                                            placeholder="1234567890-abcdef.apps.googleusercontent.com"
                                            className={inputClass}
                                        />
                                    </div>

                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between">
                                            <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                                Google Client Secret
                                            </label>
                                            {oauth?.has_google_secret && (
                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                    Saved ({oauth.google_secret_preview || '••••'})
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <input
                                                type={showGoogleSecret ? 'text' : 'password'}
                                                value={oauthForm.data.google_client_secret}
                                                onChange={(e) =>
                                                    oauthForm.setData(
                                                        'google_client_secret',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder={
                                                    oauth?.has_google_secret
                                                        ? 'Leave blank to keep existing secret'
                                                        : 'Enter Google Client Secret'
                                                }
                                                className={`${inputClass} pr-10`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowGoogleSecret((v) => !v)}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                aria-label="Toggle Google client secret visibility"
                                            >
                                                {showGoogleSecret ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="space-y-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3">
                                        <div className="text-[11.5px] font-semibold text-[var(--crm-text)]">
                                            Authorized Redirect URIs (add both to Google Cloud Console)
                                        </div>
                                        {[
                                            {
                                                key: 'google_login',
                                                label: 'Login Redirect URI',
                                                uri:
                                                    oauthCallbacks?.google_login ||
                                                    `${origin}/auth/oauth/google/callback`,
                                            },
                                            {
                                                key: 'google_sync',
                                                label: 'Calendar & Email Sync URI',
                                                uri:
                                                    oauthCallbacks?.google_sync ||
                                                    `${origin}/integrations/oauth/google/callback`,
                                            },
                                        ].map((item) => (
                                            <div key={item.key} className="space-y-1">
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {item.label}
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <code className="flex-1 truncate rounded bg-[var(--crm-surface-muted)] px-2 py-1 font-mono text-[11px] text-[var(--crm-text)]">
                                                        {item.uri}
                                                    </code>
                                                    <button
                                                        type="button"
                                                        onClick={() => copyOauthUri(item.key, item.uri)}
                                                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                                    >
                                                        {copiedOauthUri === item.key ? (
                                                            <>
                                                                <Check className="h-3 w-3 text-emerald-600" />
                                                                Copied
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Copy className="h-3 w-3" />
                                                                Copy
                                                            </>
                                                        )}
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Zoom Video Meetings OAuth Card */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-5 lg:col-span-2">
                                <div className="flex items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                                Zoom Meetings OAuth (Platform App)
                                            </h3>
                                            {oauth?.zoom_has_secret && (
                                                <Badge variant="emerald">Configured</Badge>
                                            )}
                                        </div>
                                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                            Zoom Marketplace OAuth 2.0 app credentials so tenant workspaces can connect Zoom in one click for online meetings.
                                        </p>
                                    </div>
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            checked={oauthForm.data.zoom_enabled}
                                            onChange={(e) =>
                                                oauthForm.setData('zoom_enabled', e.target.checked)
                                            }
                                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                        />
                                        Enable
                                    </label>
                                </div>

                                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                                    <div className="space-y-3.5">
                                        <div>
                                            <label className={labelClass}>Zoom Client ID</label>
                                            <input
                                                type="text"
                                                value={oauthForm.data.zoom_client_id}
                                                onChange={(e) =>
                                                    oauthForm.setData('zoom_client_id', e.target.value)
                                                }
                                                placeholder="Zoom OAuth App Client ID"
                                                className={inputClass}
                                            />
                                        </div>

                                        <div>
                                            <div className="mb-1.5 flex items-center justify-between">
                                                <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                                    Zoom Client Secret
                                                </label>
                                                {oauth?.zoom_has_secret && (
                                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                        Saved ({oauth.zoom_client_secret_preview || '••••'})
                                                    </span>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <input
                                                    type={showZoomSecret ? 'text' : 'password'}
                                                    value={oauthForm.data.zoom_client_secret}
                                                    onChange={(e) =>
                                                        oauthForm.setData(
                                                            'zoom_client_secret',
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder={
                                                        oauth?.zoom_has_secret
                                                            ? 'Leave blank to keep existing secret'
                                                            : 'Enter Zoom Client Secret'
                                                    }
                                                    className={`${inputClass} pr-10`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowZoomSecret((v) => !v)}
                                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    aria-label="Toggle Zoom client secret visibility"
                                                >
                                                    {showZoomSecret ? (
                                                        <EyeOff className="h-4 w-4" />
                                                    ) : (
                                                        <Eye className="h-4 w-4" />
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3">
                                        <div className="text-[11.5px] font-semibold text-[var(--crm-text)]">
                                            Redirect URI (add to Zoom Marketplace OAuth App)
                                        </div>
                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                            Online Meetings OAuth Callback URI
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <code className="flex-1 truncate rounded bg-[var(--crm-surface-muted)] px-2 py-1 font-mono text-[11px] text-[var(--crm-text)]">
                                                {oauthCallbacks?.zoom_sync ||
                                                    `${origin}/integrations/oauth/zoom/callback`}
                                            </code>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    copyOauthUri(
                                                        'zoom_sync',
                                                        oauthCallbacks?.zoom_sync ||
                                                            `${origin}/integrations/oauth/zoom/callback`,
                                                    )
                                                }
                                                className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                            >
                                                {copiedOauthUri === 'zoom_sync' ? (
                                                    <>
                                                        <Check className="h-3 w-3 text-emerald-600" />
                                                        Copied
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-3 w-3" />
                                                        Copy
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </form>
            )}

            {/* TAB 6B: ADS API (META & GOOGLE) */}
            {activeTab === 'ads' && (
                <form onSubmit={handleSaveAds} className="space-y-4">
                    <div className="polaris-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Platform Ads Management &amp; Tracking Controls
                                </h2>
                                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                    Configure Meta (Facebook) Marketing API and Google Ads API credentials used by tenant workspaces to connect websites, capture leads, and run campaigns.
                                </p>
                            </div>
                            <button
                                type="submit"
                                disabled={adsSaving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {adsSaving ? 'Saving...' : 'Save Ads API Settings'}
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                            <label className="flex items-start gap-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3 text-xs">
                                <input
                                    type="checkbox"
                                    checked={adsEnabled}
                                    onChange={(e) => setAdsEnabled(e.target.checked)}
                                    className="mt-0.5 h-4 w-4 rounded accent-[var(--crm-accent)]"
                                />
                                <div>
                                    <div className="font-semibold text-[var(--crm-text)]">
                                        Enable Platform Ads Module
                                    </div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Allow workspaces to connect ad accounts, websites, and pixels.
                                    </div>
                                </div>
                            </label>

                            <label className="flex items-start gap-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3 text-xs">
                                <input
                                    type="checkbox"
                                    checked={adsAllowCustom}
                                    onChange={(e) => setAdsAllowCustom(e.target.checked)}
                                    className="mt-0.5 h-4 w-4 rounded accent-[var(--crm-accent)]"
                                />
                                <div>
                                    <div className="font-semibold text-[var(--crm-text)]">
                                        Allow Workspace Custom Tokens
                                    </div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Workspaces can bring their own Meta/Google ad tokens in addition to platform credentials.
                                    </div>
                                </div>
                            </label>

                            <div>
                                <label className={labelClass}>Default Attribution Window (Days)</label>
                                <input
                                    type="number"
                                    min={1}
                                    max={90}
                                    value={adsWindowDays}
                                    onChange={(e) => setAdsWindowDays(Number(e.target.value))}
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        {adsTestResult && (
                            <div
                                className={`mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                                    adsTestResult.ok
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                                        : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300'
                                }`}
                            >
                                {adsTestResult.ok ? (
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                ) : (
                                    <AlertCircle className="h-4 w-4 shrink-0" />
                                )}
                                <span>
                                    <strong className="uppercase">{adsTestResult.platform}:</strong>{' '}
                                    {adsTestResult.ok
                                        ? `${adsTestResult.details} (${adsTestResult.latency_ms ?? 0}ms)`
                                        : adsTestResult.error}
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {/* Meta / Facebook Ads API */}
                        <div className="polaris-card space-y-4 p-5">
                            <div className="flex items-start justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            Facebook / Meta Marketing API
                                        </h3>
                                        <Badge variant={ads?.meta_configured ? 'emerald' : 'neutral'}>
                                            {ads?.meta_configured ? 'Configured' : 'Not Configured'}
                                        </Badge>
                                    </div>
                                    <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                        Powers Meta Lead Ads, Campaign Insights sync, and server-side Conversions API (CAPI).
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleTestAds('meta')}
                                    disabled={adsTestingPlatform === 'meta'}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                >
                                    <Wifi className="h-3.5 w-3.5" />
                                    {adsTestingPlatform === 'meta' ? 'Testing...' : 'Test Meta API'}
                                </button>
                            </div>

                            <label className="flex items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={metaAdsEnabled}
                                    onChange={(e) => setMetaAdsEnabled(e.target.checked)}
                                    className="h-4 w-4 rounded accent-[var(--crm-accent)]"
                                />
                                Enable Facebook / Meta Ads Integration
                            </label>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>Meta App ID</label>
                                    <input
                                        type="text"
                                        value={metaAppId}
                                        onChange={(e) => setMetaAppId(e.target.value)}
                                        placeholder="123456789012345"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Marketing API Version</label>
                                    <select
                                        value={metaApiVersion}
                                        onChange={(e) => setMetaApiVersion(e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="v21.0">v21.0 (Latest)</option>
                                        <option value="v20.0">v20.0</option>
                                        <option value="v19.0">v19.0</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Meta App Secret (Encrypted)
                                    </label>
                                    {ads?.meta_has_app_secret && (
                                        <label className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                            <input
                                                type="checkbox"
                                                checked={metaClearAppSecret}
                                                onChange={(e) => setMetaClearAppSecret(e.target.checked)}
                                            />
                                            Clear stored ({ads.meta_app_secret_preview})
                                        </label>
                                    )}
                                </div>
                                <input
                                    type="password"
                                    value={metaAppSecret}
                                    onChange={(e) => setMetaAppSecret(e.target.value)}
                                    placeholder={ads?.meta_has_app_secret ? 'Leave blank to keep stored secret' : 'Enter Meta App Secret'}
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Platform System User Access Token (Encrypted)
                                    </label>
                                    {ads?.meta_has_system_user_token && (
                                        <label className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                            <input
                                                type="checkbox"
                                                checked={metaClearSystemToken}
                                                onChange={(e) => setMetaClearSystemToken(e.target.checked)}
                                            />
                                            Clear ({ads.meta_system_user_token_preview})
                                        </label>
                                    )}
                                </div>
                                <input
                                    type="password"
                                    value={metaSystemToken}
                                    onChange={(e) => setMetaSystemToken(e.target.value)}
                                    placeholder={ads?.meta_has_system_user_token ? 'Leave blank to keep stored token' : 'EAABsbCS...'}
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Lead Ads Webhook Verify Token
                                    </label>
                                    {ads?.meta_has_webhook_verify_token && (
                                        <label className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                            <input
                                                type="checkbox"
                                                checked={metaClearVerifyToken}
                                                onChange={(e) => setMetaClearVerifyToken(e.target.checked)}
                                            />
                                            Clear ({ads.meta_webhook_verify_token_preview})
                                        </label>
                                    )}
                                </div>
                                <input
                                    type="text"
                                    value={metaVerifyToken}
                                    onChange={(e) => setMetaVerifyToken(e.target.value)}
                                    placeholder="modrix_meta_verify_token"
                                    className={inputClass}
                                />
                            </div>

                            <div className="space-y-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3">
                                <div>
                                    <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        Meta OAuth Redirect URI (Add in Meta App Dashboard → Facebook Login)
                                    </div>
                                    <div className="mt-1 flex items-center gap-1.5">
                                        <code className="flex-1 truncate rounded bg-[var(--crm-surface)] px-2 py-1 font-mono text-[11px]">
                                            {adsWebhooks?.meta_oauth_callback || `${origin}/ads/oauth/meta/callback`}
                                        </code>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                copyOauthUri(
                                                    'meta_oauth_callback',
                                                    adsWebhooks?.meta_oauth_callback || `${origin}/ads/oauth/meta/callback`,
                                                )
                                            }
                                            className="rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium"
                                        >
                                            {copiedOauthUri === 'meta_oauth_callback' ? 'Copied' : 'Copy'}
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        Meta Lead Ads Webhook Callback URL
                                    </div>
                                    <div className="mt-1 flex items-center gap-1.5">
                                        <code className="flex-1 truncate rounded bg-[var(--crm-surface)] px-2 py-1 font-mono text-[11px]">
                                            {adsWebhooks?.meta_lead_webhook || `${origin}/ads/webhooks/meta`}
                                        </code>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                copyOauthUri(
                                                    'meta_lead_webhook',
                                                    adsWebhooks?.meta_lead_webhook || `${origin}/ads/webhooks/meta`,
                                                )
                                            }
                                            className="rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium"
                                        >
                                            {copiedOauthUri === 'meta_lead_webhook' ? 'Copied' : 'Copy'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Google Ads API */}
                        <div className="polaris-card space-y-4 p-5">
                            <div className="flex items-start justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            Google Ads API &amp; MCC Manager
                                        </h3>
                                        <Badge variant={ads?.google_configured ? 'emerald' : 'neutral'}>
                                            {ads?.google_configured ? 'Configured' : 'Not Configured'}
                                        </Badge>
                                    </div>
                                    <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                        Powers Google Search/Performance Max campaign sync, gclid attribution, and lead form extensions.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleTestAds('google')}
                                    disabled={adsTestingPlatform === 'google'}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                >
                                    <Wifi className="h-3.5 w-3.5" />
                                    {adsTestingPlatform === 'google' ? 'Testing...' : 'Test Google API'}
                                </button>
                            </div>

                            <label className="flex items-center gap-2 text-xs font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={googleAdsEnabled}
                                    onChange={(e) => setGoogleAdsEnabled(e.target.checked)}
                                    className="h-4 w-4 rounded accent-[var(--crm-accent)]"
                                />
                                Enable Google Ads API Integration
                            </label>

                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Google Ads Developer Token (Encrypted)
                                    </label>
                                    {ads?.google_has_developer_token && (
                                        <label className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                            <input
                                                type="checkbox"
                                                checked={googleClearDevToken}
                                                onChange={(e) => setGoogleClearDevToken(e.target.checked)}
                                            />
                                            Clear ({ads.google_developer_token_preview})
                                        </label>
                                    )}
                                </div>
                                <input
                                    type="password"
                                    value={googleDevToken}
                                    onChange={(e) => setGoogleDevToken(e.target.value)}
                                    placeholder={ads?.google_has_developer_token ? 'Leave blank to keep stored token' : 'Enter Developer Token'}
                                    className={inputClass}
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>OAuth Client ID</label>
                                    <input
                                        type="text"
                                        value={googleAdsClientId}
                                        onChange={(e) => setGoogleAdsClientId(e.target.value)}
                                        placeholder="xxx.apps.googleusercontent.com"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>MCC Manager Customer ID</label>
                                    <input
                                        type="text"
                                        value={googleManagerId}
                                        onChange={(e) => setGoogleManagerId(e.target.value)}
                                        placeholder="123-456-7890"
                                        className={inputClass}
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                        OAuth Client Secret (Encrypted)
                                    </label>
                                    {ads?.google_has_client_secret && (
                                        <label className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                            <input
                                                type="checkbox"
                                                checked={googleClearClientSecret}
                                                onChange={(e) => setGoogleClearClientSecret(e.target.checked)}
                                            />
                                            Clear ({ads.google_client_secret_preview})
                                        </label>
                                    )}
                                </div>
                                <input
                                    type="password"
                                    value={googleAdsClientSecret}
                                    onChange={(e) => setGoogleAdsClientSecret(e.target.value)}
                                    placeholder={ads?.google_has_client_secret ? 'Leave blank to keep stored secret' : 'GOCSPX-...'}
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                        MCC OAuth Refresh Token (Encrypted)
                                    </label>
                                    {ads?.google_has_refresh_token && (
                                        <label className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                            <input
                                                type="checkbox"
                                                checked={googleClearRefreshToken}
                                                onChange={(e) => setGoogleClearRefreshToken(e.target.checked)}
                                            />
                                            Clear ({ads.google_refresh_token_preview})
                                        </label>
                                    )}
                                </div>
                                <input
                                    type="password"
                                    value={googleRefreshToken}
                                    onChange={(e) => setGoogleRefreshToken(e.target.value)}
                                    placeholder={ads?.google_has_refresh_token ? 'Leave blank to keep stored refresh token' : '1//0g...'}
                                    className={inputClass}
                                />
                            </div>

                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3">
                                <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                    Google Ads OAuth Redirect URI (Add in Google Cloud Console)
                                </div>
                                <div className="mt-1 flex items-center gap-1.5">
                                    <code className="flex-1 truncate rounded bg-[var(--crm-surface)] px-2 py-1 font-mono text-[11px]">
                                        {adsWebhooks?.google_oauth_callback || `${origin}/ads/oauth/google/callback`}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            copyOauthUri(
                                                'google_oauth_callback',
                                                adsWebhooks?.google_oauth_callback || `${origin}/ads/oauth/google/callback`,
                                            )
                                        }
                                        className="rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium"
                                    >
                                        {copiedOauthUri === 'google_oauth_callback' ? 'Copied' : 'Copy'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </form>
            )}

            {activeTab === 'whatsapp' && (
                <div className="space-y-6">
                    {/* Meta WhatsApp Cloud API Config */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            waForm.patch('/superadmin/settings/whatsapp', {
                                preserveScroll: true,
                            });
                        }}
                        className="polaris-card space-y-5 p-6"
                    >
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                    WhatsApp Cloud API (Platform Connection)
                                </h2>
                                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                    Configure Meta Graph API credentials here. Each workspace connects its own WhatsApp Business Phone Number ID inside Team Chat.
                                </p>
                            </div>
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={waForm.data.enabled}
                                    onChange={(e) => waForm.setData('enabled', e.target.checked)}
                                    className="h-4 w-4 rounded accent-[var(--crm-accent)]"
                                />
                                Enable WhatsApp Cloud API
                            </label>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Graph API Base URL
                                </label>
                                <input
                                    type="url"
                                    value={waForm.data.graph_base_url}
                                    onChange={(e) => waForm.setData('graph_base_url', e.target.value)}
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Graph API Version
                                </label>
                                <input
                                    type="text"
                                    value={waForm.data.api_version}
                                    onChange={(e) => waForm.setData('api_version', e.target.value)}
                                    placeholder="v21.0"
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Meta App ID
                                </label>
                                <input
                                    type="text"
                                    value={waForm.data.app_id}
                                    onChange={(e) => waForm.setData('app_id', e.target.value)}
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Meta App Secret {whatsappCfg.has_app_secret ? `(Saved: ${whatsappCfg.app_secret_preview})` : ''}
                                </label>
                                <input
                                    type="password"
                                    value={waForm.data.app_secret}
                                    onChange={(e) => waForm.setData('app_secret', e.target.value)}
                                    placeholder="Leave blank to keep existing"
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Default System User Access Token {whatsappCfg.has_system_access_token ? `(Saved: ${whatsappCfg.system_access_token_preview})` : ''}
                                </label>
                                <input
                                    type="password"
                                    value={waForm.data.system_access_token}
                                    onChange={(e) => waForm.setData('system_access_token', e.target.value)}
                                    placeholder="Optional fallback token if workspace does not supply one"
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Global Webhook Verify Token {whatsappCfg.has_webhook_verify_token ? `(Saved: ${whatsappCfg.webhook_verify_token})` : ''}
                                </label>
                                <input
                                    type="text"
                                    value={waForm.data.webhook_verify_token}
                                    onChange={(e) => waForm.setData('webhook_verify_token', e.target.value)}
                                    placeholder="modrix-wa-verify"
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                        </div>

                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3 text-xs text-[var(--crm-text-muted)]">
                            Workspace Webhook Callback Pattern:{' '}
                            <code className="rounded bg-[var(--crm-surface)] px-1.5 py-0.5 font-mono text-[var(--crm-text)]">
                                {whatsappWebhookBase || `${origin}/webhooks/whatsapp`}/&#123;org_id&#125;
                            </code>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={waForm.processing}
                                className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                {waForm.processing ? 'Saving...' : 'Save WhatsApp API Settings'}
                            </button>
                        </div>
                    </form>

                    {/* Real-Time Broadcast / Laravel Echo Config */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            broadcastForm.patch('/superadmin/settings/broadcast', {
                                preserveScroll: true,
                            });
                        }}
                        className="polaris-card space-y-5 p-6"
                    >
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                    Real-Time Broadcast (Laravel Echo · Reverb / Pusher)
                                </h2>
                                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                    Power instant WebSocket delivery in Team Chat &amp; WhatsApp Client Chat. Polling automatically backs up connections when disabled.
                                </p>
                            </div>
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={broadcastForm.data.enabled}
                                    onChange={(e) => broadcastForm.setData('enabled', e.target.checked)}
                                    className="h-4 w-4 rounded accent-[var(--crm-accent)]"
                                />
                                Enable Echo Broadcasting
                            </label>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Broadcast Driver
                                </label>
                                <select
                                    value={broadcastForm.data.driver}
                                    onChange={(e) => broadcastForm.setData('driver', e.target.value)}
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                >
                                    <option value="reverb">Laravel Reverb (WebSocket)</option>
                                    <option value="pusher">Pusher Channels</option>
                                </select>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    App ID
                                </label>
                                <input
                                    type="text"
                                    value={broadcastForm.data.app_id}
                                    onChange={(e) => broadcastForm.setData('app_id', e.target.value)}
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    App Key (Public)
                                </label>
                                <input
                                    type="text"
                                    value={broadcastForm.data.app_key}
                                    onChange={(e) => broadcastForm.setData('app_key', e.target.value)}
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    App Secret {broadcastCfg.has_app_secret ? `(Saved: ${broadcastCfg.app_secret_preview})` : ''}
                                </label>
                                <input
                                    type="password"
                                    value={broadcastForm.data.app_secret}
                                    onChange={(e) => broadcastForm.setData('app_secret', e.target.value)}
                                    placeholder="Leave blank to keep existing"
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Host (Reverb) / Cluster (Pusher)
                                </label>
                                <input
                                    type="text"
                                    value={broadcastForm.data.driver === 'pusher' ? broadcastForm.data.cluster : broadcastForm.data.host}
                                    onChange={(e) =>
                                        broadcastForm.data.driver === 'pusher'
                                            ? broadcastForm.setData('cluster', e.target.value)
                                            : broadcastForm.setData('host', e.target.value)
                                    }
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[var(--crm-text-muted)]">
                                    Port &amp; TLS
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="number"
                                        value={broadcastForm.data.port}
                                        onChange={(e) => broadcastForm.setData('port', e.target.value)}
                                        className="w-24 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-2 text-sm text-[var(--crm-text)]"
                                    />
                                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            checked={broadcastForm.data.force_tls}
                                            onChange={(e) => broadcastForm.setData('force_tls', e.target.checked)}
                                            className="h-4 w-4 rounded accent-[var(--crm-accent)]"
                                        />
                                        TLS (wss)
                                    </label>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={broadcastForm.processing}
                                className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                {broadcastForm.processing ? 'Saving...' : 'Save Broadcast Settings'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* 10. MODULES & VISIBILITY (DEV / MAINTENANCE HIDE) */}
            {activeTab === 'sms' && (
                <div className="space-y-6">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            smsForm.patch('/superadmin/settings/sms', {
                                preserveScroll: true,
                                onSuccess: () => {
                                    smsForm.setData('auth_token', '');
                                    smsForm.setData('custom_api_key', '');
                                },
                            });
                        }}
                        className="polaris-card space-y-5 p-6"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                    Platform SMS Gateway Configuration
                                </h2>
                                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                    Configure the SMS provider used for SMS Marketing campaigns and direct Lead / Contact messaging.
                                </p>
                            </div>
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={smsForm.data.enabled}
                                    onChange={(e) =>
                                        smsForm.setData('enabled', e.target.checked)
                                    }
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                                />
                                Enable SMS Gateway
                            </label>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label className={labelClass}>SMS Provider Driver</label>
                                <select
                                    value={smsForm.data.driver}
                                    onChange={(e) =>
                                        smsForm.setData('driver', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="log">Log Driver (Local Testing)</option>
                                    <option value="twilio">Twilio</option>
                                    <option value="vonage">Vonage (Nexmo)</option>
                                    <option value="custom_http">Custom HTTP Gateway</option>
                                </select>
                            </div>

                            <div>
                                <label className={labelClass}>
                                    From Number / Sender ID
                                </label>
                                <input
                                    type="text"
                                    value={smsForm.data.from_number}
                                    onChange={(e) =>
                                        smsForm.setData('from_number', e.target.value)
                                    }
                                    placeholder="+14155550199 or ModrixCRM"
                                    className={inputClass}
                                />
                            </div>

                            {(smsForm.data.driver === 'twilio' ||
                                smsForm.data.driver === 'vonage') && (
                                <>
                                    <div>
                                        <label className={labelClass}>
                                            {smsForm.data.driver === 'twilio'
                                                ? 'Twilio Account SID'
                                                : 'Vonage API Key'}
                                        </label>
                                        <input
                                            type="text"
                                            value={smsForm.data.account_sid}
                                            onChange={(e) =>
                                                smsForm.setData('account_sid', e.target.value)
                                            }
                                            placeholder={
                                                smsForm.data.driver === 'twilio'
                                                    ? 'ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
                                                    : 'Vonage API Key'
                                            }
                                            className={inputClass}
                                        />
                                    </div>

                                    <div>
                                        <label className={labelClass}>
                                            {smsForm.data.driver === 'twilio'
                                                ? 'Twilio Auth Token'
                                                : 'Vonage API Secret'}{' '}
                                            {smsCfg.has_auth_token
                                                ? `(Saved: ${smsCfg.auth_token_preview})`
                                                : ''}
                                        </label>
                                        <input
                                            type="password"
                                            value={smsForm.data.auth_token}
                                            onChange={(e) =>
                                                smsForm.setData('auth_token', e.target.value)
                                            }
                                            placeholder={
                                                smsCfg.has_auth_token
                                                    ? 'Leave blank to keep existing'
                                                    : 'Enter secret token'
                                            }
                                            className={inputClass}
                                        />
                                    </div>
                                </>
                            )}

                            {smsForm.data.driver === 'custom_http' && (
                                <>
                                    <div>
                                        <label className={labelClass}>
                                            HTTP Gateway Endpoint URL
                                        </label>
                                        <input
                                            type="url"
                                            value={smsForm.data.custom_endpoint}
                                            onChange={(e) =>
                                                smsForm.setData(
                                                    'custom_endpoint',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="https://sms-gateway.example.com/send"
                                            className={inputClass}
                                        />
                                    </div>

                                    <div>
                                        <label className={labelClass}>
                                            Bearer API Key{' '}
                                            {smsCfg.has_custom_api_key
                                                ? `(Saved: ${smsCfg.custom_api_key_preview})`
                                                : ''}
                                        </label>
                                        <input
                                            type="password"
                                            value={smsForm.data.custom_api_key}
                                            onChange={(e) =>
                                                smsForm.setData(
                                                    'custom_api_key',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Optional bearer token"
                                            className={inputClass}
                                        />
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={smsForm.processing}
                                className="inline-flex items-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {smsForm.processing ? 'Saving...' : 'Save SMS Settings'}
                            </button>
                        </div>
                    </form>

                    {/* Send Test SMS Card */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            testSmsForm.post('/superadmin/settings/sms/test', {
                                preserveScroll: true,
                            });
                        }}
                        className="polaris-card space-y-4 p-6"
                    >
                        <div>
                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Send Test SMS
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                Verify your active SMS gateway configuration by sending a test text message.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label className={labelClass}>
                                    Recipient Phone Number *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={testSmsForm.data.to}
                                    onChange={(e) =>
                                        testSmsForm.setData('to', e.target.value)
                                    }
                                    placeholder="+14155550123"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>
                                    Test Message (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={testSmsForm.data.message}
                                    onChange={(e) =>
                                        testSmsForm.setData('message', e.target.value)
                                    }
                                    placeholder="Leave blank for default test message"
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={testSmsForm.processing}
                                className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                            >
                                <Send className="h-3.5 w-3.5" />
                                {testSmsForm.processing ? 'Sending...' : 'Send Test SMS'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {activeTab === 'modules' && (
                <form onSubmit={handleSaveModules} className="space-y-5">
                    <div className="polaris-card p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                        Workspace Module Visibility
                                    </h2>
                                    <Badge variant={hiddenModules.length > 0 ? 'amber' : 'emerald'}>
                                        {hiddenModules.length} Hidden
                                    </Badge>
                                </div>
                                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                    Hide modules from all workspaces during development or bug fixes, and unhide them once ready for production.
                                </p>
                            </div>
                            <button
                                type="submit"
                                disabled={savingModules}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {savingModules ? 'Saving...' : 'Save Module Visibility'}
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {(
                                [
                                    ['client_chat_whatsapp', 'Client Chat (WhatsApp)', 'WhatsApp client chat tab & workspace chooser option'],
                                    ['contacts', 'Contacts', 'CRM contacts directory & profiles'],
                                    ['companies', 'Companies', 'Accounts & company records'],
                                    ['deals', 'Deals & Pipeline', 'Sales deals & pipeline stages'],
                                    ['properties', 'Properties', 'Real estate & property management'],
                                    ['products', 'Products & Catalog', 'Product & service catalog'],
                                    ['quotes', 'Quotations', 'Sales quotes & proposals'],
                                    ['invoices', 'Invoices', 'Billing & invoice management'],
                                    ['credit_notes', 'Credit Notes', 'Credit notes & refunds'],
                                    ['expenses', 'Expenses', 'Expense tracking'],
                                    ['subscriptions', 'Subscriptions', 'Recurring billing & subscriptions'],
                                    ['contracts', 'Contracts', 'Contract management & e-signing'],
                                    ['goals', 'Goals & Quotas', 'Sales goals & targets'],
                                    ['projects', 'Projects', 'Project delivery & milestones'],
                                    ['tasks', 'Tasks', 'Task boards & assignments'],
                                    ['media', 'Media Library', 'Workspace media & asset library'],
                                    ['calendar', 'Calendar', 'Team schedule & deadlines'],
                                    ['tickets', 'Support Tickets', 'Helpdesk & client tickets'],
                                    ['client_portals', 'Client Portals', 'External client self-service portals'],
                                    ['collaboration', 'Team Chat', 'Internal team channels & DMs'],
                                    ['automations', 'Automations', 'Workflow automation rules'],
                                    ['lead_forms', 'Lead Forms', 'Public lead capture forms'],
                                    ['landing_pages', 'Website Landing Pages', 'Campaign landing pages, /p/slug URLs & lead capture'],
                                    ['page_builder', 'Website Page Builder', 'Visual drag-and-drop block studio & ready design templates'],
                                    ['sms_marketing', 'SMS Marketing', 'SMS campaigns & direct lead/contact SMS'],
                                    ['custom_fields', 'Custom Fields', 'Custom entity fields'],
                                ] as const
                            ).map(([modKey, modLabel, modDesc]) => {
                                const isHidden = hiddenModules.includes(modKey);
                                return (
                                    <div
                                        key={modKey}
                                        className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition ${
                                            isHidden
                                                ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10'
                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30'
                                        }`}
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                    {modLabel}
                                                </span>
                                                <Badge variant={isHidden ? 'amber' : 'emerald'}>
                                                    {isHidden ? 'Hidden' : 'Visible'}
                                                </Badge>
                                            </div>
                                            <p className="mt-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                                {modDesc}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => toggleHiddenModule(modKey)}
                                            className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                                                isHidden
                                                    ? 'border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:bg-[var(--crm-surface)] dark:text-emerald-300'
                                                    : 'border-amber-300 bg-white text-amber-800 hover:bg-amber-50 dark:border-amber-500/40 dark:bg-[var(--crm-surface)] dark:text-amber-300'
                                            }`}
                                        >
                                            {isHidden ? 'Show' : 'Hide'}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </form>
            )}
        </SuperAdminLayout>
    );
}
