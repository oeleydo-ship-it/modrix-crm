import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity,
    AlertTriangle,
    Bell,
    Building2,
    Check,
    CheckCircle2,
    Copy,
    Cpu,
    CreditCard,
    Download,
    Eye,
    EyeOff,
    Globe,
    Image as ImageIcon,
    Key,
    Loader2,
    Lock,
    Mail,
    Monitor,
    Moon,
    Palette,
    Plus,
    Power,
    RefreshCw,
    RotateCcw,
    Save,
    Search,
    Send,
    Settings as SettingsIcon,
    Shield,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Sun,
    Trash2,
    Upload,
    User as UserIcon,
    UserPlus,
    Users,
    Wallet,
    Webhook as WebhookIcon,
    XCircle,
    Zap,
} from 'lucide-react';
import { AdminOnlyNotice } from '@/Components/AdminOnly';
import AppLayout from '@/Layouts/AppLayout';
import Badge, { PlanBadge, RoleBadge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import DomainSettingsTab from '@/Components/Settings/DomainSettingsTab';
import PaymentGatewaysTab from '@/Components/Settings/PaymentGatewaysTab';
import { CURRENCY_OPTIONS } from '@/lib/currencies';
import {
    DEFAULT_ADMIN_THEME,
    THEME_PRESETS,
    applyAdminTheme,
    getLocalPreviewTheme,
    normalizeTheme,
    setLocalPreviewTheme,
} from '@/lib/themes';
import type {
    AdminTheme,
    AdminThemeDensity,
    AdminThemeMode,
    AdminThemeRadius,
    ApiKey,
    AuditLog,
    NotificationPrefs,
    OrgRole,
    OrgSettings,
    Organization,
    OrganizationPlan,
    PageProps,
    User,
    Webhook,
} from '@/types';
import type { DomainConfig, WorkspaceDomain } from '@/types/domains';
import type {
    PaymentProviderCatalogItem,
    WorkspacePaymentGateway,
} from '@/types/paymentGateways';

interface PlanCatalogItem {
    id?: OrganizationPlan;
    key?: OrganizationPlan;
    name?: string;
    tagline?: string;
    seats_limit?: number;
    seats?: number;
    ai_credits_limit?: number;
    ai_credits?: number;
    price?: number | string;
    price_monthly?: number;
    price_yearly?: number;
    badge?: string;
    highlighted?: boolean;
    is_active?: boolean;
    description?: string;
    features?: string[];
}

interface WorkspaceUsage {
    membersCount: number;
    contactsCount: number;
    dealsCount: number;
    projectsCount: number;
    ticketsCount: number;
    automationsCount: number;
}

type AiProviderId = 'claude' | 'openai' | 'deepseek' | 'kimi' | 'gemini';

type AiConnectionMode = 'superadmin' | 'custom' | 'disabled';

interface SuperadminAiProviderSummary {
    id: AiProviderId;
    name: string;
    enabled: boolean;
    configured: boolean;
    model: string;
    suggested_models: string[];
}

interface WorkspaceAiConnectionProps {
    platform_enabled: boolean;
    allow_workspace_override: boolean;
    default_provider: string;
    superadmin_providers: SuperadminAiProviderSummary[];
    workspace: {
        mode: AiConnectionMode;
        connected: boolean;
        provider: string;
        model: string;
        has_custom_key: boolean;
        custom_key_preview: string;
        connected_at: string | null;
    };
}

interface AiConnectionTestResult {
    ok: boolean;
    source?: string;
    provider: string;
    model: string;
    reply?: string | null;
    latency_ms?: number | null;
    error?: string | null;
}

const DEFAULT_AI_PROVIDERS: SuperadminAiProviderSummary[] = [
    {
        id: 'claude',
        name: 'Anthropic Claude',
        enabled: false,
        configured: false,
        model: 'claude-sonnet-4-20250514',
        suggested_models: [
            'claude-sonnet-4-20250514',
            'claude-3-7-sonnet-latest',
            'claude-3-5-haiku-latest',
        ],
    },
    {
        id: 'openai',
        name: 'OpenAI',
        enabled: false,
        configured: false,
        model: 'gpt-4o-mini',
        suggested_models: [
            'gpt-4o-mini',
            'gpt-4o',
            'gpt-4.1-mini',
            'gpt-4.1',
            'o3-mini',
        ],
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        enabled: false,
        configured: false,
        model: 'deepseek-chat',
        suggested_models: ['deepseek-chat', 'deepseek-reasoner'],
    },
    {
        id: 'kimi',
        name: 'Kimi K3 (Moonshot AI)',
        enabled: false,
        configured: false,
        model: 'kimi-k3',
        suggested_models: [
            'kimi-k3',
            'kimi-k2-0711-preview',
            'moonshot-v1-128k',
        ],
    },
    {
        id: 'gemini',
        name: 'Google Gemini',
        enabled: false,
        configured: false,
        model: 'gemini-2.0-flash',
        suggested_models: [
            'gemini-2.0-flash',
            'gemini-2.5-flash',
            'gemini-2.5-pro',
        ],
    },
];

interface SettingsIndexProps {
    org?: Organization;
    orgSettings?: OrgSettings;
    notificationPrefs?: NotificationPrefs;
    usage?: WorkspaceUsage;
    members?: Array<User & { role?: OrgRole }>;
    apiKeys?: ApiKey[];
    webhooks?: Webhook[];
    auditLogs?: AuditLog[];
    plans?: Record<string, PlanCatalogItem> | PlanCatalogItem[];
    billingCurrency?: string;
    newApiKey?: string | null;
    workspaceDomains?: WorkspaceDomain[];
    domainConfig?: DomainConfig;
    paymentGateways?: WorkspacePaymentGateway[];
    paymentProviderCatalog?: PaymentProviderCatalogItem[];
    aiConnection?: WorkspaceAiConnectionProps;
}

type SettingsTab =
    | 'workspace'
    | 'domains'
    | 'payment-gateways'
    | 'ai-connection'
    | 'profile'
    | 'notifications'
    | 'appearance'
    | 'team'
    | 'billing'
    | 'api-keys'
    | 'webhooks'
    | 'audit';

const API_SCOPES = [
    { value: 'companies:read', label: 'companies:read' },
    { value: 'companies:write', label: 'companies:write' },
    { value: 'contacts:read', label: 'contacts:read' },
    { value: 'contacts:write', label: 'contacts:write' },
    { value: 'deals:read', label: 'deals:read' },
    { value: 'deals:write', label: 'deals:write' },
    { value: 'invoices:read', label: 'invoices:read (Quotes & Invoices)' },
    { value: 'projects:read', label: 'projects:read' },
    { value: 'tasks:read', label: 'tasks:read' },
    { value: 'tickets:read', label: 'tickets:read' },
    { value: 'tickets:write', label: 'tickets:write' },
    { value: '*', label: '* (Full Access)' },
];

const WEBHOOK_EVENTS = [
    'company.created',
    'contact.created',
    'deal.created',
    'deal.stage_changed',
    'deal.won',
    'quote.signed',
    'invoice.created',
    'invoice.paid',
    'booking.created',
    'task.completed',
    'ticket.created',
    'contract.signed',
    '*',
];

const FALLBACK_TIMEZONES = [
    'UTC',
    'Africa/Cairo',
    'Africa/Johannesburg',
    'Africa/Lagos',
    'Africa/Nairobi',
    'America/Anchorage',
    'America/Argentina/Buenos_Aires',
    'America/Bogota',
    'America/Chicago',
    'America/Denver',
    'America/Halifax',
    'America/Lima',
    'America/Los_Angeles',
    'America/Mexico_City',
    'America/New_York',
    'America/Phoenix',
    'America/Santiago',
    'America/Sao_Paulo',
    'America/Toronto',
    'America/Vancouver',
    'Asia/Almaty',
    'Asia/Bangkok',
    'Asia/Colombo',
    'Asia/Dhaka',
    'Asia/Dubai',
    'Asia/Hong_Kong',
    'Asia/Jakarta',
    'Asia/Jerusalem',
    'Asia/Karachi',
    'Asia/Kathmandu',
    'Asia/Kolkata',
    'Asia/Kuala_Lumpur',
    'Asia/Manila',
    'Asia/Riyadh',
    'Asia/Seoul',
    'Asia/Shanghai',
    'Asia/Singapore',
    'Asia/Taipei',
    'Asia/Tehran',
    'Asia/Tokyo',
    'Atlantic/Reykjavik',
    'Australia/Adelaide',
    'Australia/Brisbane',
    'Australia/Melbourne',
    'Australia/Perth',
    'Australia/Sydney',
    'Europe/Amsterdam',
    'Europe/Athens',
    'Europe/Berlin',
    'Europe/Brussels',
    'Europe/Dublin',
    'Europe/Helsinki',
    'Europe/Istanbul',
    'Europe/Lisbon',
    'Europe/London',
    'Europe/Madrid',
    'Europe/Moscow',
    'Europe/Oslo',
    'Europe/Paris',
    'Europe/Prague',
    'Europe/Rome',
    'Europe/Stockholm',
    'Europe/Vienna',
    'Europe/Warsaw',
    'Europe/Zurich',
    'Pacific/Auckland',
    'Pacific/Fiji',
    'Pacific/Honolulu',
];

function getUtcOffsetLabel(tz: string): string {
    if (tz === 'UTC') return 'UTC+00:00';
    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            timeZoneName: 'shortOffset',
        }).formatToParts(new Date());
        const offset = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
        return offset.replace('GMT', 'UTC');
    } catch {
        return 'UTC';
    }
}

const TIMEZONE_OPTIONS: string[] = (() => {
    try {
        const intlAny = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
        if (typeof intlAny.supportedValuesOf === 'function') {
            const list = intlAny.supportedValuesOf('timeZone');
            return list.includes('UTC') ? list : ['UTC', ...list];
        }
    } catch {
        // Fallback below
    }
    return FALLBACK_TIMEZONES;
})();

const TIMEZONE_GROUPS: Array<{ region: string; zones: Array<{ value: string; label: string }> }> = (() => {
    const groups = new Map<string, Array<{ value: string; label: string }>>();
    for (const tz of TIMEZONE_OPTIONS) {
        const region = tz === 'UTC' ? 'Universal' : tz.split('/')[0] || 'Other';
        const offset = getUtcOffsetLabel(tz);
        const entry = { value: tz, label: `${tz} (${offset})` };
        const bucket = groups.get(region) ?? [];
        bucket.push(entry);
        groups.set(region, bucket);
    }
    return Array.from(groups.entries()).map(([region, zones]) => ({ region, zones }));
})();

const DATE_FORMAT_OPTIONS = [
    { value: 'M j, Y', label: 'Nov 17, 2026 (M j, Y)' },
    { value: 'Y-m-d', label: '2026-11-17 (Y-m-d)' },
    { value: 'd/m/Y', label: '17/11/2026 (d/m/Y)' },
    { value: 'm/d/Y', label: '11/17/2026 (m/d/Y)' },
];

const FISCAL_MONTHS = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
];

const AVATAR_COLOR_SWATCHES = [
    '#6366F1',
    '#008060',
    '#2563EB',
    '#10B981',
    '#F59E0B',
    '#EC4899',
    '#8B5CF6',
    '#EF4444',
    '#0EA5E9',
    '#303030',
];

const NOTIFICATION_ITEMS: Array<{
    key: keyof NotificationPrefs;
    label: string;
    description: string;
}> = [
    {
        key: 'task_assigned',
        label: 'Task assigned to you',
        description:
            'Receive an alert whenever a project task is assigned or reassigned to you.',
    },
    {
        key: 'task_mentioned',
        label: 'Mentioned in comments',
        description:
            'Get notified when a teammate @mentions you in task comments or notes.',
    },
    {
        key: 'deal_won',
        label: 'Deal closed won',
        description:
            'Celebrate pipeline wins when any organization deal moves to Closed Won.',
    },
    {
        key: 'ticket_assigned',
        label: 'Support ticket assigned',
        description:
            'Immediate notification when a customer support ticket is routed to you.',
    },
    {
        key: 'event_reminder',
        label: 'Calendar event reminders',
        description:
            'Reminders before scheduled meetings, demos, and milestone check-ins.',
    },
    {
        key: 'weekly_summary',
        label: 'Weekly workspace digest',
        description:
            'A weekly summary of pipeline movement, completed tasks, and SLA health.',
    },
];

const DEFAULT_ORG_SETTINGS: OrgSettings = {
    default_currency: 'USD',
    timezone: 'UTC',
    date_format: 'M j, Y',
    fiscal_year_start: 1,
    default_tax_rate: 0,
    quote_prefix: 'Q-',
    invoice_prefix: 'INV-',
    invoice_payment_terms: 30,
    company_address: '',
    billing_email: '',
    ai_auto_score_deals: true,
    ai_weekly_digest: true,
};

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
    task_assigned: true,
    task_mentioned: true,
    deal_won: true,
    ticket_assigned: true,
    event_reminder: true,
    weekly_summary: false,
};

const DEFAULT_PLANS: Array<{
    key: OrganizationPlan;
    name: string;
    price: string;
    seats: number;
    ai_credits: number;
    description: string;
}> = [
    {
        key: 'free',
        name: 'Free',
        price: '$0 / mo',
        seats: 5,
        ai_credits: 500,
        description: 'Essential CRM & project boards for small teams.',
    },
    {
        key: 'pro',
        name: 'Pro',
        price: '$49 / mo',
        seats: 25,
        ai_credits: 5000,
        description: 'AI Copilot, webhooks, API keys & multi-team delivery.',
    },
    {
        key: 'enterprise',
        name: 'Enterprise',
        price: '$199 / mo',
        seats: 100,
        ai_credits: 25000,
        description: 'High-volume automation, audit governance & priority AI.',
    },
];

const COLOR_FIELDS: Array<{
    key: keyof Pick<
        AdminTheme,
        | 'sidebarBg'
        | 'sidebarText'
        | 'canvasBg'
        | 'cardBg'
        | 'primaryColor'
        | 'accentColor'
    >;
    label: string;
}> = [
    { key: 'sidebarBg', label: 'Sidebar' },
    { key: 'sidebarText', label: 'Sidebar Text' },
    { key: 'canvasBg', label: 'Canvas' },
    { key: 'cardBg', label: 'Card Surface' },
    { key: 'primaryColor', label: 'Primary CTA' },
    { key: 'accentColor', label: 'Accent' },
];

const RADIUS_OPTIONS: Array<{ value: AdminThemeRadius; label: string }> = [
    { value: '6', label: '6px' },
    { value: '10', label: '10px' },
    { value: '12', label: '12px' },
    { value: '14', label: '14px' },
];

const DENSITY_OPTIONS: Array<{
    value: AdminThemeDensity;
    label: string;
    hint: string;
}> = [
    { value: 'compact', label: 'Compact', hint: '13px dense rows' },
    { value: 'comfortable', label: 'Comfortable', hint: 'Extra breathing room' },
];

const formatDateTime = (str: string | null | undefined) => {
    if (!str) return 'Never';
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return str;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
};

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function SettingsIndex({
    org,
    orgSettings: propOrgSettings,
    notificationPrefs: propNotificationPrefs,
    usage,
    members = [],
    apiKeys = [],
    webhooks = [],
    auditLogs = [],
    plans,
    billingCurrency = 'USD',
    newApiKey: propNewApiKey,
    workspaceDomains = [],
    domainConfig,
    paymentGateways = [],
    paymentProviderCatalog = [],
    aiConnection,
}: SettingsIndexProps) {
    const page = usePage<PageProps & { flash?: { newApiKey?: string | null } }>();
    const {
        auth,
        currentOrg,
        currentRole,
        adminTheme,
        orgSettings: sharedOrgSettings,
        flash,
    } = page.props;

    const workspace = (org ?? currentOrg) as
        | (Organization & {
              subdomain?: string | null;
              custom_domain?: string | null;
              logo_url?: string | null;
          })
        | null
        | undefined;
    const isOwner = currentRole === 'owner';
    const isAdmin = currentRole === 'owner' || currentRole === 'admin';
    const resolvedOrgSettings: OrgSettings = {
        ...DEFAULT_ORG_SETTINGS,
        ...(sharedOrgSettings ?? {}),
        ...(propOrgSettings ?? {}),
    };
    const resolvedNotifPrefs: NotificationPrefs = {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(auth.user?.notification_prefs ?? {}),
        ...(propNotificationPrefs ?? {}),
    };

    const resolvedAiConnection: WorkspaceAiConnectionProps = useMemo(() => {
        const providers =
            aiConnection?.superadmin_providers &&
            aiConnection.superadmin_providers.length > 0
                ? aiConnection.superadmin_providers
                : DEFAULT_AI_PROVIDERS;
        const defaultProv = aiConnection?.default_provider || 'openai';
        const matchedDefault =
            providers.find((p) => p.id === defaultProv) ?? providers[0];

        return {
            platform_enabled: aiConnection?.platform_enabled ?? false,
            allow_workspace_override:
                aiConnection?.allow_workspace_override ?? false,
            default_provider: defaultProv,
            superadmin_providers: providers,
            workspace: {
                mode: aiConnection?.workspace?.mode ?? 'superadmin',
                connected: aiConnection?.workspace?.connected ?? false,
                provider: aiConnection?.workspace?.provider || defaultProv,
                model:
                    aiConnection?.workspace?.model ||
                    matchedDefault?.model ||
                    'gpt-4o-mini',
                has_custom_key: aiConnection?.workspace?.has_custom_key ?? false,
                custom_key_preview:
                    aiConnection?.workspace?.custom_key_preview ?? '',
                connected_at: aiConnection?.workspace?.connected_at ?? null,
            },
        };
    }, [aiConnection]);

    const validTabs: SettingsTab[] = [
        'workspace',
        'domains',
        'payment-gateways',
        'ai-connection',
        'profile',
        'notifications',
        'appearance',
        'team',
        'billing',
        'api-keys',
        'webhooks',
        'audit',
    ];

    const resolveTabFromUrl = (url: string): SettingsTab => {
        const query = url.includes('?') ? url.split('?')[1] : '';
        const param = new URLSearchParams(query).get('tab') as SettingsTab | null;
        return param && validTabs.includes(param) ? param : 'workspace';
    };

    const [activeTab, setActiveTab] = useState<SettingsTab>(() =>
        resolveTabFromUrl(page.url),
    );

    useEffect(() => {
        const query = page.url.includes('?') ? page.url.split('?')[1] : '';
        const param = new URLSearchParams(query).get('tab') as SettingsTab | null;
        if (param && validTabs.includes(param)) {
            setActiveTab(param);
        }
    }, [page.url]);

    const [copiedKey, setCopiedKey] = useState(false);

    // AI Connection state
    const [aiMode, setAiMode] = useState<AiConnectionMode>(
        resolvedAiConnection.workspace.mode,
    );
    const [aiProvider, setAiProvider] = useState<string>(
        resolvedAiConnection.workspace.provider,
    );
    const [aiModel, setAiModel] = useState<string>(
        resolvedAiConnection.workspace.model,
    );
    const [aiCustomKey, setAiCustomKey] = useState('');
    const [aiShowCustomKey, setAiShowCustomKey] = useState(false);
    const [aiClearCustomKey, setAiClearCustomKey] = useState(false);
    const [aiSaving, setAiSaving] = useState(false);
    const [aiTesting, setAiTesting] = useState(false);
    const [aiTestResult, setAiTestResult] =
        useState<AiConnectionTestResult | null>(null);
    const [aiSaveError, setAiSaveError] = useState<string | null>(null);

    useEffect(() => {
        setAiMode(resolvedAiConnection.workspace.mode);
        setAiProvider(resolvedAiConnection.workspace.provider);
        setAiModel(resolvedAiConnection.workspace.model);
        setAiCustomKey('');
        setAiClearCustomKey(false);
    }, [resolvedAiConnection]);

    const selectedAiProviderMeta = useMemo(
        () =>
            resolvedAiConnection.superadmin_providers.find(
                (p) => p.id === aiProvider,
            ) ?? resolvedAiConnection.superadmin_providers[0],
        [resolvedAiConnection.superadmin_providers, aiProvider],
    );

    const configuredSuperadminProviders = useMemo(
        () =>
            resolvedAiConnection.superadmin_providers.filter(
                (p) => p.enabled && p.configured,
            ),
        [resolvedAiConnection.superadmin_providers],
    );

    const handleSelectAiProvider = (providerId: string) => {
        setAiProvider(providerId);
        const meta = resolvedAiConnection.superadmin_providers.find(
            (p) => p.id === providerId,
        );
        if (meta) {
            setAiModel(meta.model || meta.suggested_models[0] || '');
        }
        setAiTestResult(null);
        setAiSaveError(null);
    };

    const submitAiConnection = (payload: {
        mode: AiConnectionMode;
        provider: string;
        model: string;
        custom_api_key?: string;
        clear_custom_key?: boolean;
    }) => {
        if (!isAdmin || aiSaving) return;
        setAiSaving(true);
        setAiSaveError(null);

        router.patch('/settings/ai-connection', payload, {
            preserveScroll: true,
            onSuccess: () => {
                setAiCustomKey('');
                setAiClearCustomKey(false);
                setAiSaveError(null);
            },
            onError: (errors) => {
                const firstErr =
                    errors.mode ??
                    errors.provider ??
                    errors.model ??
                    errors.custom_api_key ??
                    'Failed to save AI connection settings.';
                setAiSaveError(firstErr);
            },
            onFinish: () => setAiSaving(false),
        });
    };

    const handleSaveAiConnection = (e: React.FormEvent) => {
        e.preventDefault();
        submitAiConnection({
            mode: aiMode,
            provider: aiProvider,
            model: aiModel.trim(),
            ...(aiMode === 'custom' && aiCustomKey.trim()
                ? { custom_api_key: aiCustomKey.trim() }
                : {}),
            ...(aiMode === 'custom' && aiClearCustomKey
                ? { clear_custom_key: true }
                : {}),
        });
    };

    const handleQuickConnectSuperadmin = () => {
        const currentMeta = configuredSuperadminProviders.find(
            (p) => p.id === aiProvider,
        );
        const defaultMeta = configuredSuperadminProviders.find(
            (p) => p.id === resolvedAiConnection.default_provider,
        );
        const chosen =
            currentMeta ??
            defaultMeta ??
            configuredSuperadminProviders[0] ??
            selectedAiProviderMeta;
        if (!chosen) return;

        const targetModel =
            chosen.model || chosen.suggested_models[0] || aiModel;
        setAiMode('superadmin');
        setAiProvider(chosen.id);
        setAiModel(targetModel);
        setAiTestResult(null);

        submitAiConnection({
            mode: 'superadmin',
            provider: chosen.id,
            model: targetModel,
        });
    };

    const handleTestAiConnection = async () => {
        if (!isAdmin || aiTesting || aiMode === 'disabled') return;
        setAiTesting(true);
        setAiTestResult(null);

        try {
            const response = await axios.post<AiConnectionTestResult>(
                '/settings/ai-connection/test',
                {
                    mode: aiMode,
                    provider: aiProvider,
                    model: aiModel.trim(),
                    ...(aiMode === 'custom' && aiCustomKey.trim()
                        ? { custom_api_key: aiCustomKey.trim() }
                        : {}),
                },
            );
            setAiTestResult(response.data);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const data = err.response?.data as
                    | Partial<AiConnectionTestResult>
                    | undefined;
                setAiTestResult({
                    ok: false,
                    source: data?.source,
                    provider: data?.provider ?? aiProvider,
                    model: data?.model ?? aiModel,
                    latency_ms: data?.latency_ms ?? null,
                    error:
                        data?.error ??
                        (err.response?.data as { message?: string } | undefined)
                            ?.message ??
                        'AI connection test failed.',
                });
            } else {
                setAiTestResult({
                    ok: false,
                    provider: aiProvider,
                    model: aiModel,
                    error: 'AI connection test failed.',
                });
            }
        } finally {
            setAiTesting(false);
        }
    };

    const revealedApiKey =
        propNewApiKey ||
        ((flash as Record<string, unknown> | undefined)?.newApiKey as
            | string
            | undefined) ||
        null;

    // Appearance & Theme state
    const savedTheme = useMemo(
        () => normalizeTheme(adminTheme ?? workspace?.theme ?? DEFAULT_ADMIN_THEME),
        [adminTheme, workspace?.theme],
    );
    const [themeDraft, setThemeDraft] = useState<AdminTheme>(() =>
        normalizeTheme(getLocalPreviewTheme(workspace?.id) ?? savedTheme),
    );
    const [themeSaving, setThemeSaving] = useState(false);
    const [themeSavedLocal, setThemeSavedLocal] = useState(false);

    useEffect(() => {
        const local = getLocalPreviewTheme(workspace?.id);
        setThemeDraft(normalizeTheme(local ?? savedTheme));
    }, [workspace?.id, savedTheme]);

    const updateThemeDraft = (patch: Partial<AdminTheme>) => {
        const next: AdminTheme = { ...themeDraft, ...patch };
        setThemeDraft(next);
        setThemeSavedLocal(false);
        applyAdminTheme(next);
    };

    const handleSelectPreset = (presetTheme: AdminTheme) => {
        const next = normalizeTheme(presetTheme);
        setThemeDraft(next);
        setThemeSavedLocal(false);
        applyAdminTheme(next);
    };

    const handleThemeModeToggle = (mode: AdminThemeMode) => {
        if (mode === themeDraft.mode) return;
        const patch: Partial<AdminTheme> =
            mode === 'dark'
                ? {
                      mode: 'dark',
                      canvasBg:
                          themeDraft.canvasBg === '#F1F1F1' ||
                          themeDraft.canvasBg === '#F2F5F3' ||
                          themeDraft.canvasBg === '#F3F5F8' ||
                          themeDraft.canvasBg === '#F4F5FA'
                              ? '#0B0D11'
                              : themeDraft.canvasBg,
                      cardBg:
                          themeDraft.cardBg.toUpperCase() === '#FFFFFF'
                              ? '#151820'
                              : themeDraft.cardBg,
                      primaryColor:
                          themeDraft.primaryColor.toUpperCase() === '#303030'
                              ? '#6366F1'
                              : themeDraft.primaryColor,
                  }
                : {
                      mode: 'light',
                      canvasBg:
                          themeDraft.canvasBg.toUpperCase() === '#0B0D11'
                              ? '#F1F1F1'
                              : themeDraft.canvasBg,
                      cardBg:
                          themeDraft.cardBg.toUpperCase() === '#151820'
                              ? '#FFFFFF'
                              : themeDraft.cardBg,
                      primaryColor:
                          themeDraft.primaryColor.toUpperCase() === '#6366F1'
                              ? '#303030'
                              : themeDraft.primaryColor,
                  };
        updateThemeDraft(patch);
    };

    const handleThemeReset = () => {
        setLocalPreviewTheme(null, workspace?.id);
        setThemeDraft(savedTheme);
        setThemeSavedLocal(false);
        applyAdminTheme(savedTheme);
    };

    const handleThemePreviewLocally = () => {
        setLocalPreviewTheme(themeDraft, workspace?.id);
        applyAdminTheme(themeDraft);
        setThemeSavedLocal(true);
    };

    const handleThemeSaveWorkspace = () => {
        if (!isAdmin || themeSaving) return;
        setThemeSaving(true);
        router.patch(
            '/settings/theme',
            { ...themeDraft },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setLocalPreviewTheme(null, workspace?.id);
                    setThemeSavedLocal(false);
                },
                onFinish: () => setThemeSaving(false),
            },
        );
    };

    // Workspace form
    const workspaceForm = useForm({
        name: workspace?.name ?? '',
    });

    const handleWorkspaceSave = (e: React.FormEvent) => {
        e.preventDefault();
        workspaceForm.patch('/settings/organization', { preserveScroll: true });
    };

    // Workspace Custom Logo form
    const logoInputRef = useRef<HTMLInputElement | null>(null);
    const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
    const [logoRemoving, setLogoRemoving] = useState(false);
    const logoForm = useForm<{ logo: File | null }>({
        logo: null,
    });

    useEffect(() => {
        return () => {
            if (logoPreviewUrl) {
                URL.revokeObjectURL(logoPreviewUrl);
            }
        };
    }, [logoPreviewUrl]);

    const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        if (logoPreviewUrl) {
            URL.revokeObjectURL(logoPreviewUrl);
        }
        logoForm.setData('logo', file);
        logoForm.clearErrors('logo');
        setLogoPreviewUrl(file ? URL.createObjectURL(file) : null);
    };

    const handleLogoUpload = (e: React.FormEvent) => {
        e.preventDefault();
        if (!isAdmin || !logoForm.data.logo || logoForm.processing) return;
        logoForm.post('/settings/organization/logo', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                logoForm.reset();
                if (logoPreviewUrl) {
                    URL.revokeObjectURL(logoPreviewUrl);
                }
                setLogoPreviewUrl(null);
                if (logoInputRef.current) {
                    logoInputRef.current.value = '';
                }
            },
        });
    };

    const handleLogoRemove = () => {
        if (!isAdmin || logoRemoving) return;
        setLogoRemoving(true);
        router.delete('/settings/organization/logo', {
            preserveScroll: true,
            onSuccess: () => {
                logoForm.reset();
                if (logoPreviewUrl) {
                    URL.revokeObjectURL(logoPreviewUrl);
                }
                setLogoPreviewUrl(null);
                if (logoInputRef.current) {
                    logoInputRef.current.value = '';
                }
            },
            onFinish: () => setLogoRemoving(false),
        });
    };

    // Workspace Preferences & Defaults form
    const prefsForm = useForm<OrgSettings>({
        default_currency: resolvedOrgSettings.default_currency,
        timezone: resolvedOrgSettings.timezone,
        date_format: resolvedOrgSettings.date_format,
        fiscal_year_start: resolvedOrgSettings.fiscal_year_start,
        default_tax_rate: resolvedOrgSettings.default_tax_rate,
        quote_prefix: resolvedOrgSettings.quote_prefix,
        invoice_prefix: resolvedOrgSettings.invoice_prefix,
        invoice_payment_terms: resolvedOrgSettings.invoice_payment_terms,
        company_address: resolvedOrgSettings.company_address ?? '',
        billing_email: resolvedOrgSettings.billing_email ?? '',
        legal_name: resolvedOrgSettings.legal_name ?? '',
        tagline: resolvedOrgSettings.tagline ?? '',
        industry: resolvedOrgSettings.industry ?? '',
        business_type: resolvedOrgSettings.business_type ?? '',
        city: resolvedOrgSettings.city ?? '',
        state: resolvedOrgSettings.state ?? '',
        country: resolvedOrgSettings.country ?? '',
        postal_code: resolvedOrgSettings.postal_code ?? '',
        business_email: resolvedOrgSettings.business_email ?? '',
        support_email: resolvedOrgSettings.support_email ?? '',
        phone: resolvedOrgSettings.phone ?? '',
        mobile: resolvedOrgSettings.mobile ?? '',
        website: resolvedOrgSettings.website ?? '',
        tax_id: resolvedOrgSettings.tax_id ?? '',
        cr_number: resolvedOrgSettings.cr_number ?? '',
        license_number: resolvedOrgSettings.license_number ?? '',
        bank_name: resolvedOrgSettings.bank_name ?? '',
        iban: resolvedOrgSettings.iban ?? '',
        swift_code: resolvedOrgSettings.swift_code ?? '',
        ai_auto_score_deals: resolvedOrgSettings.ai_auto_score_deals,
        ai_weekly_digest: resolvedOrgSettings.ai_weekly_digest,
    });

    const handlePrefsSave = (e: React.FormEvent) => {
        e.preventDefault();
        prefsForm.patch('/settings/preferences', { preserveScroll: true });
    };

    // Owner Danger Zone: Delete Organization
    const deleteOrgForm = useForm({
        confirm_name: '',
    });

    const handleDeleteOrganization = (e: React.FormEvent) => {
        e.preventDefault();
        deleteOrgForm.delete('/settings/organization', {
            preserveScroll: true,
        });
    };

    // Profile & Security forms
    const avatarInputRef = useRef<HTMLInputElement | null>(null);
    const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
    const [avatarRemoving, setAvatarRemoving] = useState(false);
    const avatarForm = useForm<{ avatar: File | null }>({
        avatar: null,
    });

    useEffect(() => {
        return () => {
            if (avatarPreviewUrl) {
                URL.revokeObjectURL(avatarPreviewUrl);
            }
        };
    }, [avatarPreviewUrl]);

    const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        if (avatarPreviewUrl) {
            URL.revokeObjectURL(avatarPreviewUrl);
        }
        avatarForm.setData('avatar', file);
        avatarForm.clearErrors('avatar');
        setAvatarPreviewUrl(file ? URL.createObjectURL(file) : null);
    };

    const handleAvatarUpload = (e: React.FormEvent) => {
        e.preventDefault();
        if (!avatarForm.data.avatar || avatarForm.processing) return;
        avatarForm.post('/settings/profile/avatar', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                avatarForm.reset();
                if (avatarPreviewUrl) {
                    URL.revokeObjectURL(avatarPreviewUrl);
                }
                setAvatarPreviewUrl(null);
                if (avatarInputRef.current) {
                    avatarInputRef.current.value = '';
                }
            },
        });
    };

    const handleAvatarRemove = () => {
        if (avatarRemoving) return;
        setAvatarRemoving(true);
        router.delete('/settings/profile/avatar', {
            preserveScroll: true,
            onSuccess: () => {
                avatarForm.reset();
                if (avatarPreviewUrl) {
                    URL.revokeObjectURL(avatarPreviewUrl);
                }
                setAvatarPreviewUrl(null);
                if (avatarInputRef.current) {
                    avatarInputRef.current.value = '';
                }
            },
            onFinish: () => setAvatarRemoving(false),
        });
    };

    const profileForm = useForm({
        name: auth.user?.name ?? '',
        title: auth.user?.title ?? '',
        avatar_color: auth.user?.avatar_color ?? '#6366F1',
        timezone: auth.user?.timezone ?? 'UTC',
    });

    const handleProfileSave = (e: React.FormEvent) => {
        e.preventDefault();
        profileForm.patch('/settings/profile', { preserveScroll: true });
    };

    const passwordForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const handlePasswordSave = (e: React.FormEvent) => {
        e.preventDefault();
        passwordForm.patch('/settings/password', {
            preserveScroll: true,
            onSuccess: () => passwordForm.reset(),
        });
    };

    // Two-Factor Authentication (TOTP) state
    const pageTwoFactor = (usePage().props as any).twoFactor as
        | { enabled: boolean; confirmed_at: string | null }
        | undefined;
    const [twoFaEnabled, setTwoFaEnabled] = useState(
        Boolean(pageTwoFactor?.enabled),
    );
    const [twoFaSetup, setTwoFaSetup] = useState<{
        secret: string;
        otpauth_uri: string;
    } | null>(null);
    const [twoFaCode, setTwoFaCode] = useState('');
    const [twoFaLoading, setTwoFaLoading] = useState(false);
    const [twoFaError, setTwoFaError] = useState<string | null>(null);
    const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
    const [disablePassword, setDisablePassword] = useState('');
    const [copiedTwoFaSecret, setCopiedTwoFaSecret] = useState(false);
    const [copiedRecoveryCodes, setCopiedRecoveryCodes] = useState(false);

    const handlePrepare2fa = async () => {
        setTwoFaLoading(true);
        setTwoFaError(null);
        try {
            const res = await axios.post<{ secret: string; otpauth_uri: string }>(
                '/settings/security/2fa/prepare',
            );
            setTwoFaSetup(res.data);
            setTwoFaCode('');
            setRecoveryCodes(null);
        } catch {
            setTwoFaError('Could not start 2FA setup. Please try again.');
        } finally {
            setTwoFaLoading(false);
        }
    };

    const handleConfirm2fa = async (e: React.FormEvent) => {
        e.preventDefault();
        setTwoFaLoading(true);
        setTwoFaError(null);
        try {
            const res = await axios.post<{
                enabled: boolean;
                recovery_codes: string[];
            }>('/settings/security/2fa/confirm', { code: twoFaCode });
            setTwoFaEnabled(true);
            setTwoFaSetup(null);
            setTwoFaCode('');
            setRecoveryCodes(res.data.recovery_codes ?? []);
        } catch (err: any) {
            setTwoFaError(
                err?.response?.data?.message || 'Invalid verification code.',
            );
        } finally {
            setTwoFaLoading(false);
        }
    };

    const handleDisable2fa = (e: React.FormEvent) => {
        e.preventDefault();
        router.delete('/settings/security/2fa', {
            data: { password: disablePassword },
            preserveScroll: true,
            onSuccess: () => {
                setTwoFaEnabled(false);
                setDisablePassword('');
                setRecoveryCodes(null);
            },
        });
    };

    // Notifications form
    const notificationsForm = useForm<NotificationPrefs>({
        ...resolvedNotifPrefs,
    });

    const handleNotificationsSave = (e: React.FormEvent) => {
        e.preventDefault();
        notificationsForm.patch('/settings/notifications', {
            preserveScroll: true,
        });
    };

    const handlePlanSelect = (plan: OrganizationPlan) => {
        if (!isOwner || plan === workspace?.plan) return;
        router.patch(
            '/settings/organization',
            { name: workspace?.name ?? '', plan },
            { preserveScroll: true },
        );
    };

    // Team Invite Modal
    const [inviteOpen, setInviteOpen] = useState(false);
    const [showInvitePassword, setShowInvitePassword] = useState(false);
    const inviteForm = useForm({
        name: '',
        email: '',
        title: '',
        role: 'member' as OrgRole,
        password: '',
    });

    const handleInviteMember = (e: React.FormEvent) => {
        e.preventDefault();
        inviteForm.post('/settings/members', {
            preserveScroll: true,
            onSuccess: () => {
                inviteForm.reset();
                setShowInvitePassword(false);
                setInviteOpen(false);
            },
        });
    };

    const handleRoleChange = (userId: number, role: OrgRole) => {
        router.patch(
            `/settings/members/${userId}`,
            { role },
            { preserveScroll: true },
        );
    };

    const handleRemoveMember = (userId: number) => {
        router.delete(`/settings/members/${userId}`, { preserveScroll: true });
    };

    // API Keys Modal
    const [apiKeyOpen, setApiKeyOpen] = useState(false);
    const [apiKeyName, setApiKeyName] = useState('');
    const [apiKeyScopes, setApiKeyScopes] = useState<string[]>([
        'contacts:read',
        'deals:read',
    ]);

    const toggleScope = (scope: string) => {
        setApiKeyScopes((prev) =>
            prev.includes(scope)
                ? prev.filter((s) => s !== scope)
                : [...prev, scope],
        );
    };

    const handleCreateApiKey = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            '/settings/api-keys',
            { name: apiKeyName, scopes: apiKeyScopes },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setApiKeyName('');
                    setApiKeyOpen(false);
                },
            },
        );
    };

    const handleRevokeApiKey = (id: number) => {
        router.delete(`/settings/api-keys/${id}`, { preserveScroll: true });
    };

    const copyToken = async (token: string) => {
        try {
            await navigator.clipboard.writeText(token);
            setCopiedKey(true);
            setTimeout(() => setCopiedKey(false), 2500);
        } catch {
            // Clipboard fallback ignored
        }
    };

    // Webhooks Modal
    const [webhookOpen, setWebhookOpen] = useState(false);
    const [webhookUrl, setWebhookUrl] = useState('');
    const [webhookEvents, setWebhookEvents] = useState<string[]>([
        'deal.won',
        'contact.created',
    ]);

    const toggleWebhookEvent = (ev: string) => {
        setWebhookEvents((prev) =>
            prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev],
        );
    };

    const handleCreateWebhook = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            '/settings/webhooks',
            { url: webhookUrl, events: webhookEvents, active: true },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setWebhookUrl('');
                    setWebhookOpen(false);
                },
            },
        );
    };

    const handleToggleWebhook = (webhook: Webhook) => {
        router.patch(
            `/settings/webhooks/${webhook.id}`,
            { active: !webhook.active },
            { preserveScroll: true },
        );
    };

    const handleTestWebhook = (id: number) => {
        router.post(`/settings/webhooks/${id}/test`, {}, { preserveScroll: true });
    };

    const handleDeleteWebhook = (id: number) => {
        router.delete(`/settings/webhooks/${id}`, { preserveScroll: true });
    };

    // Audit Logs filtering
    const [auditSearch, setAuditSearch] = useState('');
    const [auditResourceFilter, setAuditResourceFilter] = useState('');

    const auditResourceTypes = useMemo(() => {
        const set = new Set<string>();
        auditLogs.forEach((l) => set.add(l.resource_type));
        return Array.from(set).sort();
    }, [auditLogs]);

    const filteredAuditLogs = useMemo(() => {
        return auditLogs.filter((log) => {
            if (
                auditResourceFilter &&
                log.resource_type !== auditResourceFilter
            ) {
                return false;
            }
            if (auditSearch.trim()) {
                const q = auditSearch.toLowerCase();
                const hit =
                    log.action.toLowerCase().includes(q) ||
                    log.resource_type.toLowerCase().includes(q) ||
                    (log.actor?.name ?? '').toLowerCase().includes(q);
                if (!hit) return false;
            }
            return true;
        });
    }, [auditLogs, auditSearch, auditResourceFilter]);

    const normalizedPlans = useMemo(() => {
        return DEFAULT_PLANS.map((def) => {
            const override = Array.isArray(plans)
                ? plans.find((p) => (p.id ?? p.key) === def.key)
                : plans?.[def.key];
            return {
                ...def,
                name: override?.name ?? def.name,
                description: override?.tagline ?? override?.description ?? def.description,
                price: override?.price_monthly ?? override?.price ?? def.price,
                price_monthly:
                    override?.price_monthly ??
                    (typeof override?.price === 'number' ? override.price : undefined),
                price_yearly: override?.price_yearly,
                seats: override?.seats_limit ?? override?.seats ?? def.seats,
                ai_credits:
                    override?.ai_credits_limit ??
                    override?.ai_credits ??
                    def.ai_credits,
                badge: override?.badge ?? '',
                highlighted: Boolean(override?.highlighted ?? false),
                is_active: override?.is_active ?? true,
                features: override?.features ?? [],
            };
        }).filter((p) => p.is_active !== false);
    }, [plans]);

    const seatLimit = workspace?.seats_limit ?? 5;
    const seatUsed = members.length;
    const seatPct = Math.min(
        100,
        Math.round((seatUsed / Math.max(1, seatLimit)) * 100),
    );

    const aiUsed = workspace?.ai_credits_used ?? 0;
    const aiLimit = workspace?.ai_credits_limit ?? 500;
    const aiPct = Math.min(
        100,
        Math.round((aiUsed / Math.max(1, aiLimit)) * 100),
    );

    const usageMetrics = [
        {
            label: 'Contacts',
            value: usage?.contactsCount ?? 0,
            hint: 'CRM contacts stored',
        },
        {
            label: 'Deals',
            value: usage?.dealsCount ?? 0,
            hint: 'Active & closed deals',
        },
        {
            label: 'Projects',
            value: usage?.projectsCount ?? 0,
            hint: 'Delivery workspaces',
        },
        {
            label: 'Tickets',
            value: usage?.ticketsCount ?? 0,
            hint: 'Support conversations',
        },
        {
            label: 'Automations',
            value: usage?.automationsCount ?? 0,
            hint: 'Workflow rules configured',
        },
    ];

    const tabs: Array<{
        id: SettingsTab;
        label: string;
        icon: React.ElementType;
    }> = [
        { id: 'workspace', label: 'Workspace & Defaults', icon: Building2 },
        ...(isAdmin
            ? [
                  {
                      id: 'domains' as SettingsTab,
                      label: 'Domains',
                      icon: Globe,
                  },
                  {
                      id: 'payment-gateways' as SettingsTab,
                      label: 'Payment Gateways',
                      icon: Wallet,
                  },
                  {
                      id: 'ai-connection' as SettingsTab,
                      label: 'AI Connection',
                      icon: Sparkles,
                  },
              ]
            : []),
        { id: 'profile', label: 'Profile & Security', icon: UserIcon },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'appearance', label: 'Appearance & Theme', icon: Palette },
        { id: 'team', label: 'Team & Roles', icon: Users },
        { id: 'billing', label: 'Billing & Quotas', icon: CreditCard },
        { id: 'api-keys', label: 'API Keys', icon: Key },
        { id: 'webhooks', label: 'Webhooks', icon: WebhookIcon },
        { id: 'audit', label: 'Audit Logs', icon: Shield },
    ];

    return (
        <AppLayout
            title="Workspace Settings"
            subtitle="Workspace defaults, personal profile & security, notifications, theme studio, RBAC team, billing & audit trail"
            headerIcon={
                <SettingsIcon className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
        >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left Settings Sidebar */}
                <aside className="space-y-4 lg:col-span-3">
                    <div className="polaris-card overflow-hidden p-2">
                        <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Workspace Settings
                        </div>
                        <nav className="space-y-0.5">
                            {tabs.map((tab) => {
                                const Icon = tab.icon;
                                const active = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-medium transition ${
                                            active
                                                ? 'bg-[var(--crm-primary)] font-semibold text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2.5 truncate">
                                            <Icon className="h-4 w-4 shrink-0" />
                                            <span className="truncate">
                                                {tab.label}
                                            </span>
                                        </span>
                                    </button>
                                );
                            })}
                        </nav>
                    </div>

                    <div className="polaris-card overflow-hidden p-2">
                        <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Setup &amp; Access Control
                        </div>
                        <nav className="space-y-0.5">
                            <Link
                                href="/setup"
                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                                <span className="truncate">Module Setup</span>
                            </Link>
                            <Link
                                href="/roles"
                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                                <span className="truncate">Roles &amp; Access</span>
                            </Link>
                        </nav>
                    </div>
                </aside>

                <div className="space-y-4 lg:col-span-9">

                {!isAdmin &&
                    ['workspace', 'appearance', 'team', 'api-keys', 'webhooks', 'audit'].includes(activeTab) && (
                        <AdminOnlyNotice />
                    )}
                {!isOwner && activeTab === 'billing' && <AdminOnlyNotice level="owner" />}

                {/* Tab 1: Business Profile & Workspace Defaults */}
                {activeTab === 'workspace' && (
                    <div className="space-y-4">
                        {/* Business Page Hero Summary Card */}
                        <div className="polaris-card overflow-hidden">
                            <div className="h-2 bg-gradient-to-r from-[#102D84] via-[#008060] to-[#032D60]" />
                            <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                                <div className="flex items-center gap-4">
                                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] p-1.5">
                                        {logoPreviewUrl || workspace?.logo_url ? (
                                            <img
                                                src={logoPreviewUrl ?? workspace?.logo_url ?? ''}
                                                alt={`${workspace?.name ?? 'Business'} logo`}
                                                className="max-h-full max-w-full object-contain"
                                            />
                                        ) : (
                                            <Building2 className="h-7 w-7 text-[var(--crm-text-muted)]" />
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-[18px] font-bold tracking-tight text-[var(--crm-text)]">
                                                {prefsForm.data.legal_name || workspaceForm.data.name || workspace?.name || 'Business Workspace'}
                                            </h2>
                                            {workspace && <PlanBadge plan={workspace.plan} size="md" />}
                                            {workspace?.logo_url && (
                                                <Badge variant="emerald" dot>
                                                    Branded
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                            {prefsForm.data.tagline ||
                                                [prefsForm.data.business_type, prefsForm.data.industry, prefsForm.data.country]
                                                    .filter(Boolean)
                                                    .join(' · ') ||
                                                `@${workspace?.slug ?? 'workspace'} · Business Profile, Address, Contacts & Billing Identity`}
                                        </p>
                                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[12px] text-[var(--crm-text-muted)]">
                                            {prefsForm.data.website && (
                                                <span className="inline-flex items-center gap-1">
                                                    <Globe className="h-3.5 w-3.5" />
                                                    {prefsForm.data.website}
                                                </span>
                                            )}
                                            {(prefsForm.data.business_email || prefsForm.data.billing_email) && (
                                                <span className="inline-flex items-center gap-1">
                                                    <Mail className="h-3.5 w-3.5" />
                                                    {prefsForm.data.business_email || prefsForm.data.billing_email}
                                                </span>
                                            )}
                                            {prefsForm.data.tax_id && (
                                                <span className="rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 font-medium text-[var(--crm-text)]">
                                                    TRN / VAT: {prefsForm.data.tax_id}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Inline Logo Actions */}
                                {isAdmin && (
                                    <form onSubmit={handleLogoUpload} className="flex flex-wrap items-center gap-2">
                                        <input
                                            ref={logoInputRef}
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                            onChange={handleLogoFileChange}
                                            className="sr-only"
                                            id="workspace-logo-input"
                                        />
                                        <label
                                            htmlFor="workspace-logo-input"
                                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Upload className="h-3.5 w-3.5" />
                                            Choose Logo
                                        </label>
                                        {logoForm.data.logo && (
                                            <button
                                                type="submit"
                                                disabled={logoForm.processing}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <Save className="h-3.5 w-3.5" />
                                                {logoForm.processing ? 'Uploading...' : 'Upload'}
                                            </button>
                                        )}
                                        {workspace?.logo_url && (
                                            <button
                                                type="button"
                                                disabled={logoRemoving}
                                                onClick={handleLogoRemove}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[#F5C2C7] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] font-medium text-[#8E1F0B] hover:bg-[#FEE8EB] disabled:opacity-50 dark:border-rose-500/30 dark:text-rose-400"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                Remove
                                            </button>
                                        )}
                                    </form>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                            {/* Left Column: Workspace Identity + Business Profile, Address & Contacts */}
                            <div className="space-y-4 lg:col-span-6">
                                <div className="polaris-card p-5">
                                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                        Workspace &amp; Business Name
                                    </h3>
                                    <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                        Primary workspace display name and tenant slug.
                                    </p>
                                    <form onSubmit={handleWorkspaceSave} className="mt-4 space-y-3.5">
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <label className={labelClass}>Business / Workspace Name</label>
                                                <input
                                                    type="text"
                                                    required
                                                    disabled={!isAdmin}
                                                    value={workspaceForm.data.name}
                                                    onChange={(e) => workspaceForm.setData('name', e.target.value)}
                                                    className={`${inputClass} disabled:opacity-60`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Workspace Slug</label>
                                                <input
                                                    type="text"
                                                    disabled
                                                    value={workspace?.slug ?? ''}
                                                    className="h-10 w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 text-[14px] text-[var(--crm-text-muted)]"
                                                />
                                            </div>
                                        </div>
                                        {isAdmin && (
                                            <button
                                                type="submit"
                                                disabled={workspaceForm.processing}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <Save className="h-3.5 w-3.5" />
                                                {workspaceForm.processing ? 'Saving...' : 'Save Business Name'}
                                            </button>
                                        )}
                                    </form>
                                </div>

                                <form onSubmit={handlePrefsSave} className="polaris-card space-y-4 p-5">
                                    <div>
                                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                            Business Profile, Address &amp; Contacts
                                        </h3>
                                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                            Legal entity details, office address, tax registration, and business contacts used on Invoices, Quotes, and Client Portals.
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className={labelClass}>Legal Business Name</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="e.g. Modrix Technologies LLC"
                                                value={prefsForm.data.legal_name ?? ''}
                                                onChange={(e) => prefsForm.setData('legal_name', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Business Type</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="e.g. LLC, SaaS Enterprise"
                                                value={prefsForm.data.business_type ?? ''}
                                                onChange={(e) => prefsForm.setData('business_type', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Industry</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="e.g. Software & Cloud"
                                                value={prefsForm.data.industry ?? ''}
                                                onChange={(e) => prefsForm.setData('industry', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>VAT / TRN / Tax ID</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="e.g. 100398847100003"
                                                value={prefsForm.data.tax_id ?? ''}
                                                onChange={(e) => prefsForm.setData('tax_id', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Commercial Reg. (CR)</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="CR-2026-001"
                                                value={prefsForm.data.cr_number ?? ''}
                                                onChange={(e) => prefsForm.setData('cr_number', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Trade License Number</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="CN-4029184"
                                                value={prefsForm.data.license_number ?? ''}
                                                onChange={(e) => prefsForm.setData('license_number', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className={labelClass}>Business Tagline</label>
                                        <input
                                            type="text"
                                            disabled={!isAdmin}
                                            placeholder="Short description shown on your business profile"
                                            value={prefsForm.data.tagline ?? ''}
                                            onChange={(e) => prefsForm.setData('tagline', e.target.value)}
                                            className={`${inputClass} disabled:opacity-60`}
                                        />
                                    </div>

                                    <div className="border-t border-[var(--crm-border)] pt-3">
                                        <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Business Address
                                        </div>
                                        <div className="space-y-3">
                                            <div>
                                                <label className={labelClass}>Street / Building Address</label>
                                                <textarea
                                                    rows={2}
                                                    disabled={!isAdmin}
                                                    placeholder="Business Bay, Tower 2, Suite 400"
                                                    value={prefsForm.data.company_address}
                                                    onChange={(e) => prefsForm.setData('company_address', e.target.value)}
                                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                                                />
                                            </div>
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <label className={labelClass}>City</label>
                                                    <input
                                                        type="text"
                                                        disabled={!isAdmin}
                                                        placeholder="Dubai"
                                                        value={prefsForm.data.city ?? ''}
                                                        onChange={(e) => prefsForm.setData('city', e.target.value)}
                                                        className={`${inputClass} disabled:opacity-60`}
                                                    />
                                                </div>
                                                <div>
                                                    <label className={labelClass}>State / Emirate</label>
                                                    <input
                                                        type="text"
                                                        disabled={!isAdmin}
                                                        placeholder="Dubai"
                                                        value={prefsForm.data.state ?? ''}
                                                        onChange={(e) => prefsForm.setData('state', e.target.value)}
                                                        className={`${inputClass} disabled:opacity-60`}
                                                    />
                                                </div>
                                                <div>
                                                    <label className={labelClass}>Country</label>
                                                    <input
                                                        type="text"
                                                        disabled={!isAdmin}
                                                        placeholder="United Arab Emirates"
                                                        value={prefsForm.data.country ?? ''}
                                                        onChange={(e) => prefsForm.setData('country', e.target.value)}
                                                        className={`${inputClass} disabled:opacity-60`}
                                                    />
                                                </div>
                                                <div>
                                                    <label className={labelClass}>Postal / ZIP Code</label>
                                                    <input
                                                        type="text"
                                                        disabled={!isAdmin}
                                                        placeholder="00000"
                                                        value={prefsForm.data.postal_code ?? ''}
                                                        onChange={(e) => prefsForm.setData('postal_code', e.target.value)}
                                                        className={`${inputClass} disabled:opacity-60`}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="border-t border-[var(--crm-border)] pt-3">
                                        <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Business Contacts
                                        </div>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <label className={labelClass}>Primary Business Email</label>
                                                <input
                                                    type="email"
                                                    disabled={!isAdmin}
                                                    placeholder="sales@company.com"
                                                    value={prefsForm.data.business_email ?? ''}
                                                    onChange={(e) => prefsForm.setData('business_email', e.target.value)}
                                                    className={`${inputClass} disabled:opacity-60`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Billing Email</label>
                                                <input
                                                    type="email"
                                                    disabled={!isAdmin}
                                                    placeholder="billing@company.com"
                                                    value={prefsForm.data.billing_email}
                                                    onChange={(e) => prefsForm.setData('billing_email', e.target.value)}
                                                    className={`${inputClass} disabled:opacity-60`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Support Email</label>
                                                <input
                                                    type="email"
                                                    disabled={!isAdmin}
                                                    placeholder="support@company.com"
                                                    value={prefsForm.data.support_email ?? ''}
                                                    onChange={(e) => prefsForm.setData('support_email', e.target.value)}
                                                    className={`${inputClass} disabled:opacity-60`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Website</label>
                                                <input
                                                    type="text"
                                                    disabled={!isAdmin}
                                                    placeholder="https://www.company.com"
                                                    value={prefsForm.data.website ?? ''}
                                                    onChange={(e) => prefsForm.setData('website', e.target.value)}
                                                    className={`${inputClass} disabled:opacity-60`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Business Phone</label>
                                                <input
                                                    type="text"
                                                    disabled={!isAdmin}
                                                    placeholder="+971 4 555 0199"
                                                    value={prefsForm.data.phone ?? ''}
                                                    onChange={(e) => prefsForm.setData('phone', e.target.value)}
                                                    className={`${inputClass} disabled:opacity-60`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Mobile / WhatsApp</label>
                                                <input
                                                    type="text"
                                                    disabled={!isAdmin}
                                                    placeholder="+971 50 555 0199"
                                                    value={prefsForm.data.mobile ?? ''}
                                                    onChange={(e) => prefsForm.setData('mobile', e.target.value)}
                                                    className={`${inputClass} disabled:opacity-60`}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {isAdmin && (
                                        <div className="flex justify-end pt-1">
                                            <button
                                                type="submit"
                                                disabled={prefsForm.processing}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <Save className="h-3.5 w-3.5" />
                                                {prefsForm.processing ? 'Saving...' : 'Save Business Profile'}
                                            </button>
                                        </div>
                                    )}
                                </form>
                            </div>

                            {/* Right Column: Banking Details + Regional, Billing & AI Defaults */}
                            <div className="space-y-4 lg:col-span-6">
                                <form onSubmit={handlePrefsSave} className="polaris-card space-y-4 p-5">
                                    <div>
                                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                            Banking &amp; Payout Details
                                        </h3>
                                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                            Displayed on Invoices and Quotations when Bank Details are enabled in Module Setup.
                                        </p>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className={labelClass}>Bank Name</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="Emirates NBD"
                                                value={prefsForm.data.bank_name ?? ''}
                                                onChange={(e) => prefsForm.setData('bank_name', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>IBAN</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="AE07 0260 0010..."
                                                value={prefsForm.data.iban ?? ''}
                                                onChange={(e) => prefsForm.setData('iban', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>SWIFT / BIC</label>
                                            <input
                                                type="text"
                                                disabled={!isAdmin}
                                                placeholder="EBILAEAD"
                                                value={prefsForm.data.swift_code ?? ''}
                                                onChange={(e) => prefsForm.setData('swift_code', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                    </div>

                                    <div className="border-t border-[var(--crm-border)] pt-4">
                                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                            Regional, Billing &amp; AI Defaults
                                        </h3>
                                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                            Shared currency, timezone, tax rate, document numbering, and AI Copilot automation defaults.
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <div>
                                            <label className={labelClass}>Default Currency</label>
                                            <select
                                                disabled={!isAdmin}
                                                value={prefsForm.data.default_currency}
                                                onChange={(e) => prefsForm.setData('default_currency', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            >
                                                {CURRENCY_OPTIONS.map((c) => (
                                                    <option key={c.value} value={c.value}>
                                                        {c.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                                                    Workspace Timezone
                                                </label>
                                                {isAdmin && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
                                                            if (detected) prefsForm.setData('timezone', detected);
                                                        }}
                                                        className="text-[11.5px] font-medium text-[#102D84] hover:underline"
                                                    >
                                                        Use browser timezone
                                                    </button>
                                                )}
                                            </div>
                                            <select
                                                disabled={!isAdmin}
                                                value={prefsForm.data.timezone}
                                                onChange={(e) => prefsForm.setData('timezone', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            >
                                                {TIMEZONE_GROUPS.map((group) => (
                                                    <optgroup key={group.region} label={group.region}>
                                                        {group.zones.map((tz) => (
                                                            <option key={tz.value} value={tz.value}>
                                                                {tz.label}
                                                            </option>
                                                        ))}
                                                    </optgroup>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className={labelClass}>Date Format</label>
                                            <select
                                                disabled={!isAdmin}
                                                value={prefsForm.data.date_format}
                                                onChange={(e) => prefsForm.setData('date_format', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            >
                                                {DATE_FORMAT_OPTIONS.map((df) => (
                                                    <option key={df.value} value={df.value}>
                                                        {df.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className={labelClass}>Fiscal Year Start</label>
                                            <select
                                                disabled={!isAdmin}
                                                value={prefsForm.data.fiscal_year_start}
                                                onChange={(e) => prefsForm.setData('fiscal_year_start', Number(e.target.value))}
                                                className={`${inputClass} disabled:opacity-60`}
                                            >
                                                {FISCAL_MONTHS.map((m) => (
                                                    <option key={m.value} value={m.value}>
                                                        {m.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className={labelClass}>Default Tax Rate (%)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                max="100"
                                                disabled={!isAdmin}
                                                value={prefsForm.data.default_tax_rate}
                                                onChange={(e) => prefsForm.setData('default_tax_rate', Number(e.target.value))}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>

                                        <div>
                                            <label className={labelClass}>Invoice Payment Terms (Days)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                max="365"
                                                disabled={!isAdmin}
                                                value={prefsForm.data.invoice_payment_terms}
                                                onChange={(e) => prefsForm.setData('invoice_payment_terms', Number(e.target.value))}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>

                                        <div>
                                            <label className={labelClass}>Quote Prefix</label>
                                            <input
                                                type="text"
                                                maxLength={16}
                                                disabled={!isAdmin}
                                                value={prefsForm.data.quote_prefix}
                                                onChange={(e) => prefsForm.setData('quote_prefix', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>

                                        <div>
                                            <label className={labelClass}>Invoice Prefix</label>
                                            <input
                                                type="text"
                                                maxLength={16}
                                                disabled={!isAdmin}
                                                value={prefsForm.data.invoice_prefix}
                                                onChange={(e) => prefsForm.setData('invoice_prefix', e.target.value)}
                                                className={`${inputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5">
                                        <label className="flex cursor-pointer items-start justify-between gap-3">
                                            <div>
                                                <div className="text-[14px] font-medium text-[var(--crm-text)]">
                                                    AI auto-score deals
                                                </div>
                                                <div className="text-[13px] text-[var(--crm-text-muted)]">
                                                    Automatically estimate deal win probability when pipeline opportunities are created or updated.
                                                </div>
                                            </div>
                                            <input
                                                type="checkbox"
                                                disabled={!isAdmin}
                                                checked={prefsForm.data.ai_auto_score_deals}
                                                onChange={(e) => prefsForm.setData('ai_auto_score_deals', e.target.checked)}
                                                className="mt-1 h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                            />
                                        </label>

                                        <label className="flex cursor-pointer items-start justify-between gap-3 border-t border-[var(--crm-border)] pt-2.5">
                                            <div>
                                                <div className="text-[14px] font-medium text-[var(--crm-text)]">
                                                    AI weekly digest
                                                </div>
                                                <div className="text-[13px] text-[var(--crm-text-muted)]">
                                                    Generate a Monday morning executive summary of pipeline health and at-risk deals.
                                                </div>
                                            </div>
                                            <input
                                                type="checkbox"
                                                disabled={!isAdmin}
                                                checked={prefsForm.data.ai_weekly_digest}
                                                onChange={(e) => prefsForm.setData('ai_weekly_digest', e.target.checked)}
                                                className="mt-1 h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                            />
                                        </label>
                                    </div>

                                    {isAdmin && (
                                        <div className="flex justify-end">
                                            <button
                                                type="submit"
                                                disabled={prefsForm.processing}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <Save className="h-3.5 w-3.5" />
                                                {prefsForm.processing ? 'Saving...' : 'Save Defaults'}
                                            </button>
                                        </div>
                                    )}
                                </form>
                            </div>
                        </div>

                        {/* Owner Danger Zone */}
                        {isOwner && (
                            <div className="polaris-card border-[#F5C2C7] p-5 dark:border-rose-500/30">
                                <div className="flex items-start gap-3">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEE8EB] text-[#8E1F0B] dark:bg-rose-500/15 dark:text-rose-400">
                                        <AlertTriangle className="h-4 w-4" />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-[15px] font-semibold text-[#8E1F0B] dark:text-rose-400">
                                            Danger Zone — Delete Workspace
                                        </h3>
                                        <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                                            Permanently delete{' '}
                                            <strong className="text-[var(--crm-text)]">
                                                {workspace?.name}
                                            </strong>{' '}
                                            and all associated contacts, deals, projects, invoices, and audit logs. You must belong to at least one other workspace to delete this one.
                                        </p>
                                        <form
                                            onSubmit={handleDeleteOrganization}
                                            className="mt-4 flex flex-wrap items-end gap-3"
                                        >
                                            <div className="min-w-[260px] flex-1">
                                                <label className={labelClass}>
                                                    Type &ldquo;{workspace?.name}&rdquo; to confirm
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={
                                                        deleteOrgForm.data
                                                            .confirm_name
                                                    }
                                                    onChange={(e) =>
                                                        deleteOrgForm.setData(
                                                            'confirm_name',
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder={
                                                        workspace?.name ?? ''
                                                    }
                                                    className={inputClass}
                                                />
                                                {deleteOrgForm.errors
                                                    .confirm_name && (
                                                    <p className="mt-1 text-[13px] text-[#D72C0D] dark:text-rose-400">
                                                        {
                                                            deleteOrgForm.errors
                                                                .confirm_name
                                                        }
                                                    </p>
                                                )}
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={
                                                    deleteOrgForm.processing ||
                                                    deleteOrgForm.data
                                                        .confirm_name !==
                                                        workspace?.name
                                                }
                                                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D72C0D] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                {deleteOrgForm.processing
                                                    ? 'Deleting...'
                                                    : 'Delete Organization'}
                                            </button>
                                        </form>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Tab: Domains */}
                {activeTab === 'domains' && isAdmin && (
                    <DomainSettingsTab
                        workspace={workspace}
                        workspaceDomains={workspaceDomains}
                        domainConfig={domainConfig}
                        isAdmin={isAdmin}
                    />
                )}

                {/* Tab: Payment Gateways */}
                {activeTab === 'payment-gateways' && isAdmin && (
                    <PaymentGatewaysTab
                        gateways={paymentGateways}
                        catalog={paymentProviderCatalog}
                        defaultCurrency={resolvedOrgSettings.default_currency || 'USD'}
                        isAdmin={isAdmin}
                    />
                )}

                {/* Tab: AI Connection (SuperAdmin AI API & BYOK) */}
                {activeTab === 'ai-connection' && isAdmin && (
                    <form
                        onSubmit={handleSaveAiConnection}
                        className="space-y-4"
                    >
                        {/* SuperAdmin AI Platform Status Banner */}
                        <div className="polaris-card p-5">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                                <div className="flex items-start gap-3.5">
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                        <Sparkles className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                Platform API Status
                                            </h2>
                                            {resolvedAiConnection.platform_enabled &&
                                            configuredSuperadminProviders.length >
                                                0 ? (
                                                <Badge variant="emerald" dot>
                                                    Platform AI Ready (
                                                    {
                                                        configuredSuperadminProviders.length
                                                    }{' '}
                                                    {configuredSuperadminProviders.length ===
                                                    1
                                                        ? 'provider'
                                                        : 'providers'}
                                                    )
                                                </Badge>
                                            ) : (
                                                <Badge variant="amber" dot>
                                                    Platform AI Not Configured
                                                </Badge>
                                            )}

                                            {resolvedAiConnection.workspace
                                                .mode === 'disabled' ? (
                                                <Badge variant="neutral">
                                                    Workspace AI Disconnected
                                                </Badge>
                                            ) : resolvedAiConnection.workspace
                                                  .connected ? (
                                                <Badge variant="indigo" dot>
                                                    {resolvedAiConnection
                                                        .workspace.mode ===
                                                    'custom'
                                                        ? 'Connected (Custom BYOK)'
                                                        : 'Connected to Platform API'}
                                                </Badge>
                                            ) : (
                                                <Badge variant="neutral">
                                                    Not Connected
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                            Connect your workspace AI Copilot,
                                            deal scoring, and task generation to
                                            the centralized Platform API or
                                            supply a workspace key if permitted.
                                        </p>
                                        {resolvedAiConnection.workspace
                                            .connected_at && (
                                            <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                                Last connected:{' '}
                                                <span className="font-medium text-[var(--crm-text)]">
                                                    {formatDateTime(
                                                        resolvedAiConnection
                                                            .workspace
                                                            .connected_at,
                                                    )}
                                                </span>{' '}
                                                &middot; Active:{' '}
                                                <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--crm-text)]">
                                                    {
                                                        resolvedAiConnection
                                                            .workspace.provider
                                                    }{' '}
                                                    /
                                                    {
                                                        resolvedAiConnection
                                                            .workspace.model
                                                    }
                                                </code>
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {resolvedAiConnection.platform_enabled &&
                                    configuredSuperadminProviders.length > 0 &&
                                    !(
                                        resolvedAiConnection.workspace.mode ===
                                            'superadmin' &&
                                        resolvedAiConnection.workspace.connected
                                    ) && (
                                        <button
                                            type="button"
                                            disabled={aiSaving}
                                            onClick={
                                                handleQuickConnectSuperadmin
                                            }
                                            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                        >
                                            {aiSaving ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <Zap className="h-4 w-4" />
                                            )}
                                            Connect to Platform API
                                        </button>
                                    )}
                            </div>

                            {/* Available Platform Providers Pills */}
                            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-3.5">
                                <span className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    Platform Providers:
                                </span>
                                {resolvedAiConnection.superadmin_providers.map(
                                    (prov) => {
                                        const ready =
                                            prov.enabled && prov.configured;
                                        return (
                                            <span
                                                key={prov.id}
                                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium ${
                                                    ready
                                                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                <span
                                                    className={`h-1.5 w-1.5 rounded-full ${
                                                        ready
                                                            ? 'bg-emerald-500'
                                                            : 'bg-[var(--crm-text-muted)]/50'
                                                    }`}
                                                />
                                                {prov.name}
                                                {prov.id ===
                                                    resolvedAiConnection
                                                        .default_provider && (
                                                    <span className="text-[10px] uppercase tracking-wide opacity-75">
                                                        (Default)
                                                    </span>
                                                )}
                                            </span>
                                        );
                                    },
                                )}
                            </div>
                        </div>

                        {/* Connection Mode Selector */}
                        <div className="polaris-card p-5">
                            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                Connection Mode
                            </h3>
                            <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                Choose how this workspace authenticates AI
                                requests across Copilot, deal scoring, and task
                                generation.
                            </p>

                            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                                {/* Mode 1: Platform API */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAiMode('superadmin');
                                        setAiTestResult(null);
                                        setAiSaveError(null);
                                    }}
                                    className={`flex flex-col items-start justify-between rounded-xl border p-4 text-left transition ${
                                        aiMode === 'superadmin'
                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                    }`}
                                >
                                    <div className="flex w-full items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--crm-text)]">
                                            <Zap className="h-4 w-4 text-[var(--crm-accent)]" />
                                            Platform API
                                        </span>
                                        {aiMode === 'superadmin' && (
                                            <CheckCircle2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                        )}
                                    </div>
                                    <p className="mt-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                        1-click connection using centralized
                                        Platform API keys.
                                    </p>
                                </button>

                                {/* Mode 2: Workspace Custom API Key (BYOK) */}
                                <button
                                    type="button"
                                    disabled={
                                        !resolvedAiConnection.allow_workspace_override
                                    }
                                    onClick={() => {
                                        if (
                                            !resolvedAiConnection.allow_workspace_override
                                        ) {
                                            return;
                                        }
                                        setAiMode('custom');
                                        setAiTestResult(null);
                                        setAiSaveError(null);
                                    }}
                                    className={`flex flex-col items-start justify-between rounded-xl border p-4 text-left transition ${
                                        !resolvedAiConnection.allow_workspace_override
                                            ? 'cursor-not-allowed border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 opacity-65'
                                            : aiMode === 'custom'
                                              ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                              : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                    }`}
                                >
                                    <div className="flex w-full items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--crm-text)]">
                                            <Key className="h-4 w-4 text-[var(--crm-accent)]" />
                                            Custom API Key (BYOK)
                                        </span>
                                        {!resolvedAiConnection.allow_workspace_override ? (
                                            <Lock className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                        ) : (
                                            aiMode === 'custom' && (
                                                <CheckCircle2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                            )
                                        )}
                                    </div>
                                    <p className="mt-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                        {resolvedAiConnection.allow_workspace_override
                                            ? 'Use your own encrypted Claude, OpenAI, DeepSeek, Kimi K3, or Gemini key.'
                                            : 'Workspace key overrides are disabled by the platform administrator.'}
                                    </p>
                                </button>

                                {/* Mode 3: Disconnect AI */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAiMode('disabled');
                                        setAiTestResult(null);
                                        setAiSaveError(null);
                                    }}
                                    className={`flex flex-col items-start justify-between rounded-xl border p-4 text-left transition ${
                                        aiMode === 'disabled'
                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                    }`}
                                >
                                    <div className="flex w-full items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--crm-text)]">
                                            <Power className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                            Disconnect AI
                                        </span>
                                        {aiMode === 'disabled' && (
                                            <CheckCircle2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                        )}
                                    </div>
                                    <p className="mt-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                        Disable external LLM API calls and use
                                        built-in deterministic CRM responses.
                                    </p>
                                </button>
                            </div>
                        </div>

                        {/* Provider, Model & Credentials Configuration */}
                        {aiMode !== 'disabled' && (
                            <div className="polaris-card p-5 space-y-5">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                    <div>
                                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                            Provider &amp; Model Selection
                                        </h3>
                                        <p className="text-[13px] text-[var(--crm-text-muted)]">
                                            {aiMode === 'superadmin'
                                                ? 'Pick from providers configured and enabled in Platform API.'
                                                : 'Choose a provider, enter your workspace API key, and select a model.'}
                                        </p>
                                    </div>
                                    <Badge
                                        variant={
                                            aiMode === 'superadmin'
                                                ? 'indigo'
                                                : 'violet'
                                        }
                                    >
                                        {aiMode === 'superadmin'
                                            ? 'Using Platform API'
                                            : 'Using Workspace BYOK'}
                                    </Badge>
                                </div>

                                {aiMode === 'superadmin' &&
                                    configuredSuperadminProviders.length ===
                                        0 && (
                                        <div className="flex items-start gap-2.5 rounded-lg border border-[#FDE2A1] bg-[#FFF1D0]/70 px-3.5 py-2.5 text-[13px] text-[#66460D] dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                            <span>
                                                No Platform API providers are
                                                currently enabled and configured
                                                with an API key. Contact your
                                                platform administrator to
                                                configure a provider
                                                {resolvedAiConnection.allow_workspace_override
                                                    ? ', or switch to Custom API Key (BYOK).'
                                                    : '.'}
                                            </span>
                                        </div>
                                    )}

                                {/* Provider Cards Grid */}
                                <div>
                                    <label className={labelClass}>
                                        AI Provider
                                    </label>
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                                        {resolvedAiConnection.superadmin_providers.map(
                                            (prov) => {
                                                const isSelected =
                                                    aiProvider === prov.id;
                                                const availableInSuperadmin =
                                                    prov.enabled &&
                                                    prov.configured;
                                                const disabledCard =
                                                    aiMode === 'superadmin' &&
                                                    !availableInSuperadmin;

                                                return (
                                                    <button
                                                        key={prov.id}
                                                        type="button"
                                                        disabled={disabledCard}
                                                        onClick={() =>
                                                            handleSelectAiProvider(
                                                                prov.id,
                                                            )
                                                        }
                                                        className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition ${
                                                            disabledCard
                                                                ? 'cursor-not-allowed border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 opacity-55'
                                                                : isSelected
                                                                  ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                                                  : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                                        }`}
                                                    >
                                                        <div className="flex w-full items-center justify-between gap-1.5">
                                                            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                                                <Cpu className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                                {prov.name}
                                                            </span>
                                                            {isSelected && (
                                                                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--crm-accent)]" />
                                                            )}
                                                        </div>
                                                        <div className="mt-2 flex flex-wrap items-center gap-1">
                                                            {aiMode ===
                                                            'superadmin' ? (
                                                                availableInSuperadmin ? (
                                                                    <Badge
                                                                        variant="emerald"
                                                                        size="sm"
                                                                    >
                                                                        Ready
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge
                                                                        variant="neutral"
                                                                        size="sm"
                                                                    >
                                                                        {!prov.enabled
                                                                            ? 'Disabled'
                                                                            : 'No Key'}
                                                                    </Badge>
                                                                )
                                                            ) : (
                                                                <Badge
                                                                    variant="sky"
                                                                    size="sm"
                                                                >
                                                                    BYOK
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </button>
                                                );
                                            },
                                        )}
                                    </div>
                                </div>

                                {/* Model Selector + Optional Custom Model */}
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div>
                                        <label
                                            htmlFor="workspace-ai-model-select"
                                            className={labelClass}
                                        >
                                            Model
                                        </label>
                                        <select
                                            id="workspace-ai-model-select"
                                            value={
                                                selectedAiProviderMeta?.suggested_models.includes(
                                                    aiModel,
                                                )
                                                    ? aiModel
                                                    : '__custom__'
                                            }
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                if (val !== '__custom__') {
                                                    setAiModel(val);
                                                }
                                                setAiTestResult(null);
                                            }}
                                            className={inputClass}
                                        >
                                            {(
                                                selectedAiProviderMeta?.suggested_models ??
                                                []
                                            ).map((m) => (
                                                <option key={m} value={m}>
                                                    {m}
                                                </option>
                                            ))}
                                            <option value="__custom__">
                                                Custom model identifier...
                                            </option>
                                        </select>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="workspace-ai-model-custom"
                                            className={labelClass}
                                        >
                                            Model Identifier (override or verify)
                                        </label>
                                        <input
                                            id="workspace-ai-model-custom"
                                            type="text"
                                            required
                                            value={aiModel}
                                            onChange={(e) => {
                                                setAiModel(e.target.value);
                                                setAiTestResult(null);
                                            }}
                                            placeholder={
                                                selectedAiProviderMeta?.model ||
                                                'Enter model name'
                                            }
                                            className={`${inputClass} font-mono`}
                                        />
                                    </div>
                                </div>

                                {/* Custom API Key Input (BYOK mode only) */}
                                {aiMode === 'custom' && (
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4 space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                    Workspace API Key (
                                                    {selectedAiProviderMeta?.name ??
                                                        aiProvider}
                                                    )
                                                </div>
                                                <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                    Stored encrypted at rest.
                                                    Leave blank to keep your
                                                    existing saved key.
                                                </div>
                                            </div>
                                            {resolvedAiConnection.workspace
                                                .has_custom_key && (
                                                <Badge variant="emerald" dot>
                                                    Saved:{' '}
                                                    {
                                                        resolvedAiConnection
                                                            .workspace
                                                            .custom_key_preview
                                                    }
                                                </Badge>
                                            )}
                                        </div>

                                        <div className="relative">
                                            <input
                                                type={
                                                    aiShowCustomKey
                                                        ? 'text'
                                                        : 'password'
                                                }
                                                value={aiCustomKey}
                                                onChange={(e) => {
                                                    setAiCustomKey(
                                                        e.target.value,
                                                    );
                                                    if (e.target.value) {
                                                        setAiClearCustomKey(
                                                            false,
                                                        );
                                                    }
                                                }}
                                                placeholder={
                                                    resolvedAiConnection
                                                        .workspace
                                                        .has_custom_key
                                                        ? '•••••••••••••••• (leave blank to keep existing)'
                                                        : 'Paste workspace API key...'
                                                }
                                                className={`${inputClass} pr-10 font-mono`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setAiShowCustomKey(
                                                        (v) => !v,
                                                    )
                                                }
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                aria-label={
                                                    aiShowCustomKey
                                                        ? 'Hide API key'
                                                        : 'Show API key'
                                                }
                                            >
                                                {aiShowCustomKey ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>

                                        {resolvedAiConnection.workspace
                                            .has_custom_key && (
                                            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                                                <input
                                                    type="checkbox"
                                                    checked={aiClearCustomKey}
                                                    onChange={(e) => {
                                                        setAiClearCustomKey(
                                                            e.target.checked,
                                                        );
                                                        if (e.target.checked) {
                                                            setAiCustomKey('');
                                                        }
                                                    }}
                                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                                />
                                                Clear saved workspace custom key
                                            </label>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Save Error Banner */}
                        {aiSaveError && (
                            <div className="flex items-start gap-2 rounded-xl border border-[#F5C2C7] bg-[#FEE8EB]/80 px-4 py-3 text-[13px] text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>{aiSaveError}</span>
                            </div>
                        )}

                        {/* Inline Test Result Banner */}
                        {aiTestResult && (
                            <div
                                className={`rounded-xl border p-4 ${
                                    aiTestResult.ok
                                        ? 'border-[#A7F3C9] bg-[#CDFEE1]/50 text-[#0C5132] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                                        : 'border-[#F5C2C7] bg-[#FEE8EB]/70 text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                                }`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {aiTestResult.ok ? (
                                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                                        ) : (
                                            <XCircle className="h-4 w-4 shrink-0" />
                                        )}
                                        <span className="text-[13px] font-semibold">
                                            {aiTestResult.ok
                                                ? 'AI Connection Test Succeeded'
                                                : 'AI Connection Test Failed'}
                                        </span>
                                        {aiTestResult.source && (
                                            <Badge
                                                variant={
                                                    aiTestResult.source ===
                                                    'superadmin'
                                                        ? 'indigo'
                                                        : 'violet'
                                                }
                                            >
                                                Source: {aiTestResult.source}
                                            </Badge>
                                        )}
                                        <Badge variant="neutral">
                                            {aiTestResult.provider} /{' '}
                                            {aiTestResult.model}
                                        </Badge>
                                    </div>
                                    {aiTestResult.latency_ms !== undefined &&
                                        aiTestResult.latency_ms !== null && (
                                            <span className="font-mono text-[12px] opacity-85">
                                                {aiTestResult.latency_ms} ms
                                            </span>
                                        )}
                                </div>
                                {aiTestResult.ok && aiTestResult.reply && (
                                    <div className="mt-2.5 rounded-lg border border-black/10 bg-white/70 px-3 py-2 font-mono text-[12px] text-[var(--crm-text)] dark:border-white/10 dark:bg-black/25">
                                        {aiTestResult.reply}
                                    </div>
                                )}
                                {!aiTestResult.ok && aiTestResult.error && (
                                    <p className="mt-2 text-[12px]">
                                        {aiTestResult.error}
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Action Bar */}
                        <div className="polaris-card flex flex-wrap items-center justify-between gap-3 p-4">
                            <button
                                type="button"
                                disabled={
                                    aiMode === 'disabled' || aiTesting || aiSaving
                                }
                                onClick={() => void handleTestAiConnection()}
                                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {aiTesting ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <RefreshCw className="h-4 w-4" />
                                )}
                                {aiTesting
                                    ? 'Testing Connection...'
                                    : 'Test AI Connection'}
                            </button>

                            <button
                                type="submit"
                                disabled={aiSaving}
                                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                {aiSaving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Save className="h-4 w-4" />
                                )}
                                {aiSaving
                                    ? 'Saving...'
                                    : 'Save AI Connection'}
                            </button>
                        </div>
                    </form>
                )}

                {/* Tab 2: Profile & Security */}
                {activeTab === 'profile' && (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                        <div className="polaris-card p-5 lg:col-span-7">
                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                Personal profile
                            </h2>
                            <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                                Update your profile photo, display name, job title, avatar badge color, and personal timezone.
                            </p>

                            <form
                                onSubmit={handleAvatarUpload}
                                className="mt-4 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5"
                            >
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-center gap-4 min-w-0">
                                        <div
                                            className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl text-[18px] font-semibold text-white ring-1 ring-black/10"
                                            style={{
                                                backgroundColor:
                                                    profileForm.data.avatar_color ||
                                                    '#6366F1',
                                            }}
                                        >
                                            {avatarPreviewUrl || auth.user?.avatar_url ? (
                                                <img
                                                    src={avatarPreviewUrl ?? auth.user?.avatar_url ?? ''}
                                                    alt={profileForm.data.name || auth.user?.name || 'Profile photo'}
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                (profileForm.data.name[0] ?? 'U').toUpperCase()
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-[14px] font-semibold text-[var(--crm-text)]">
                                                {profileForm.data.name || auth.user?.name}
                                            </div>
                                            <div className="truncate text-[13px] text-[var(--crm-text-muted)]">
                                                {auth.user?.email}
                                            </div>
                                            <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                JPG, PNG, WebP or GIF. Max 2MB.
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <input
                                            ref={avatarInputRef}
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp,image/gif"
                                            onChange={handleAvatarFileChange}
                                            className="sr-only"
                                            id="profile-avatar-input"
                                        />
                                        <label
                                            htmlFor="profile-avatar-input"
                                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Upload className="h-3.5 w-3.5" />
                                            {auth.user?.avatar_url ? 'Change Photo' : 'Upload Photo'}
                                        </label>
                                        {avatarForm.data.avatar && (
                                            <button
                                                type="submit"
                                                disabled={avatarForm.processing}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <Save className="h-3.5 w-3.5" />
                                                {avatarForm.processing ? 'Uploading...' : 'Save Photo'}
                                            </button>
                                        )}
                                        {auth.user?.avatar_url && (
                                            <button
                                                type="button"
                                                disabled={avatarRemoving}
                                                onClick={handleAvatarRemove}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[#F5C2C7] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] font-medium text-[#8E1F0B] hover:bg-[#FEE8EB] disabled:opacity-50 dark:border-rose-500/30 dark:text-rose-400"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                Remove
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {avatarForm.errors.avatar && (
                                    <p className="mt-2 text-[13px] text-[#D72C0D] dark:text-rose-400">
                                        {avatarForm.errors.avatar}
                                    </p>
                                )}
                            </form>

                            <form
                                onSubmit={handleProfileSave}
                                className="mt-4 space-y-4"
                            >

                                <div>
                                    <label className={labelClass}>
                                        Avatar Color
                                    </label>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {AVATAR_COLOR_SWATCHES.map((color) => {
                                            const active =
                                                profileForm.data.avatar_color.toUpperCase() ===
                                                color.toUpperCase();
                                            return (
                                                <button
                                                    key={color}
                                                    type="button"
                                                    onClick={() =>
                                                        profileForm.setData(
                                                            'avatar_color',
                                                            color,
                                                        )
                                                    }
                                                    className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                                                        active
                                                            ? 'ring-2 ring-[var(--crm-accent)] ring-offset-2'
                                                            : 'border-black/10'
                                                    }`}
                                                    style={{
                                                        backgroundColor: color,
                                                    }}
                                                    title={color}
                                                >
                                                    {active && (
                                                        <Check className="h-3.5 w-3.5 text-white" />
                                                    )}
                                                </button>
                                            );
                                        })}
                                        <input
                                            type="color"
                                            value={
                                                /^#[0-9A-Fa-f]{6}$/.test(
                                                    profileForm.data
                                                        .avatar_color,
                                                )
                                                    ? profileForm.data
                                                          .avatar_color
                                                    : '#6366F1'
                                            }
                                            onChange={(e) =>
                                                profileForm.setData(
                                                    'avatar_color',
                                                    e.target.value.toUpperCase(),
                                                )
                                            }
                                            className="h-8 w-10 cursor-pointer rounded border border-[var(--crm-border-strong)] bg-transparent p-0.5"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className={labelClass}>
                                            Full Name *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={profileForm.data.name}
                                            onChange={(e) =>
                                                profileForm.setData(
                                                    'name',
                                                    e.target.value,
                                                )
                                            }
                                            className={inputClass}
                                        />
                                        {profileForm.errors.name && (
                                            <p className="mt-1 text-[13px] text-[#D72C0D] dark:text-rose-400">
                                                {profileForm.errors.name}
                                            </p>
                                        )}
                                    </div>
                                    <div>
                                        <label className={labelClass}>
                                            Job Title
                                        </label>
                                        <input
                                            type="text"
                                            value={profileForm.data.title}
                                            onChange={(e) =>
                                                profileForm.setData(
                                                    'title',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Head of Revenue"
                                            className={inputClass}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <div className="mb-1.5 flex items-center justify-between gap-2">
                                        <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                                            Personal Timezone
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const detected =
                                                    Intl.DateTimeFormat().resolvedOptions()
                                                        .timeZone;
                                                if (detected) {
                                                    profileForm.setData('timezone', detected);
                                                }
                                            }}
                                            className="text-[11.5px] font-medium text-[#102D84] hover:underline"
                                        >
                                            Use browser timezone
                                        </button>
                                    </div>
                                    <select
                                        value={profileForm.data.timezone}
                                        onChange={(e) =>
                                            profileForm.setData(
                                                'timezone',
                                                e.target.value,
                                            )
                                        }
                                        className={inputClass}
                                    >
                                        {TIMEZONE_GROUPS.map((group) => (
                                            <optgroup key={group.region} label={group.region}>
                                                {group.zones.map((tz) => (
                                                    <option key={tz.value} value={tz.value}>
                                                        {tz.label}
                                                    </option>
                                                ))}
                                            </optgroup>
                                        ))}
                                    </select>
                                    {profileForm.errors.timezone && (
                                        <p className="mt-1 text-[13px] text-[#D72C0D] dark:text-rose-400">
                                            {profileForm.errors.timezone}
                                        </p>
                                    )}
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={profileForm.processing}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        {profileForm.processing
                                            ? 'Saving...'
                                            : 'Save Profile'}
                                    </button>
                                </div>
                            </form>
                        </div>

                        <div className="polaris-card p-5 lg:col-span-5">
                            <div className="flex items-center gap-2">
                                <Lock className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                    Change password
                                </h2>
                            </div>
                            <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                                Use a strong password with at least 8 characters.
                            </p>

                            <form
                                onSubmit={handlePasswordSave}
                                className="mt-4 space-y-4"
                            >
                                <div>
                                    <label className={labelClass}>
                                        Current Password
                                    </label>
                                    <input
                                        type="password"
                                        required
                                        value={
                                            passwordForm.data.current_password
                                        }
                                        onChange={(e) =>
                                            passwordForm.setData(
                                                'current_password',
                                                e.target.value,
                                            )
                                        }
                                        className={inputClass}
                                    />
                                    {passwordForm.errors.current_password && (
                                        <p className="mt-1 text-[13px] text-[#D72C0D] dark:text-rose-400">
                                            {
                                                passwordForm.errors
                                                    .current_password
                                            }
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className={labelClass}>
                                        New Password
                                    </label>
                                    <input
                                        type="password"
                                        required
                                        minLength={8}
                                        value={passwordForm.data.password}
                                        onChange={(e) =>
                                            passwordForm.setData(
                                                'password',
                                                e.target.value,
                                            )
                                        }
                                        className={inputClass}
                                    />
                                    {passwordForm.errors.password && (
                                        <p className="mt-1 text-[13px] text-[#D72C0D] dark:text-rose-400">
                                            {passwordForm.errors.password}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className={labelClass}>
                                        Confirm New Password
                                    </label>
                                    <input
                                        type="password"
                                        required
                                        minLength={8}
                                        value={
                                            passwordForm.data
                                                .password_confirmation
                                        }
                                        onChange={(e) =>
                                            passwordForm.setData(
                                                'password_confirmation',
                                                e.target.value,
                                            )
                                        }
                                        className={inputClass}
                                    />
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={passwordForm.processing}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Lock className="h-3.5 w-3.5" />
                                        {passwordForm.processing
                                            ? 'Updating...'
                                            : 'Update Password'}
                                    </button>
                                </div>
                            </form>
                        </div>

                        {/* Two-Factor Authentication (Authenticator App) */}
                        <div
                            id="two-factor"
                            className="polaris-card p-5 lg:col-span-12"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                                <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#102D84] dark:bg-sky-500/15 dark:text-sky-300">
                                        <ShieldCheck className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                Two-Factor Authentication (2FA)
                                            </h2>
                                            <span
                                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                    twoFaEnabled
                                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                                        : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                                                }`}
                                            >
                                                {twoFaEnabled
                                                    ? 'Active'
                                                    : 'Not Enabled · Recommended'}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                            Protect your CRM account with a 6-digit TOTP verification code from Google Authenticator, Microsoft Authenticator, Authy, or 1Password.
                                        </p>
                                    </div>
                                </div>

                                {!twoFaEnabled && !twoFaSetup && (
                                    <button
                                        type="button"
                                        disabled={twoFaLoading}
                                        onClick={handlePrepare2fa}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Shield className="h-3.5 w-3.5" />
                                        {twoFaLoading
                                            ? 'Generating...'
                                            : 'Enable Authenticator 2FA'}
                                    </button>
                                )}
                            </div>

                            {!twoFaEnabled && (
                                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--crm-accent)]">
                                            Step 1
                                        </div>
                                        <div className="mt-0.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                            Install Authenticator App
                                        </div>
                                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                            Download Google Authenticator or Microsoft Authenticator on your phone.
                                        </p>
                                    </div>
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--crm-accent)]">
                                            Step 2
                                        </div>
                                        <div className="mt-0.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                            Scan QR or Copy Key
                                        </div>
                                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                            Click Enable above, then scan the QR code or enter the setup key manually.
                                        </p>
                                    </div>
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--crm-accent)]">
                                            Step 3
                                        </div>
                                        <div className="mt-0.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                            Verify &amp; Save Codes
                                        </div>
                                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                            Enter the 6-digit code to activate 2FA and store your backup recovery codes.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {twoFaError && (
                                <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                                    {twoFaError}
                                </div>
                            )}

                            {recoveryCodes && recoveryCodes.length > 0 && (
                                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                                            Save these single-use recovery codes somewhere safe:
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                navigator.clipboard?.writeText(
                                                    recoveryCodes.join('\n'),
                                                );
                                                setCopiedRecoveryCodes(true);
                                                setTimeout(
                                                    () =>
                                                        setCopiedRecoveryCodes(
                                                            false,
                                                        ),
                                                    1800,
                                                );
                                            }}
                                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100/50 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200"
                                        >
                                            {copiedRecoveryCodes ? (
                                                <>
                                                    <Check className="h-3 w-3 text-emerald-600" />
                                                    Copied All
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="h-3 w-3" />
                                                    Copy All Codes
                                                </>
                                            )}
                                        </button>
                                    </div>
                                    <div className="mt-2.5 grid grid-cols-2 gap-1.5 font-mono text-xs sm:grid-cols-4">
                                        {recoveryCodes.map((rc) => (
                                            <span
                                                key={rc}
                                                className="rounded bg-white px-2 py-1 text-center font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                            >
                                                {rc}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {!twoFaEnabled && twoFaSetup && (
                                <div className="mt-4 grid grid-cols-1 gap-5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-4 md:grid-cols-[200px_1fr]">
                                    <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--crm-border)] bg-white p-3">
                                        <img
                                            src={`https://api.qrserver.com/v1/create-qr-code/?size=168x168&data=${encodeURIComponent(
                                                twoFaSetup.otpauth_uri,
                                            )}`}
                                            alt="2FA QR Code"
                                            className="h-42 w-42"
                                        />
                                    </div>
                                    <form
                                        onSubmit={handleConfirm2fa}
                                        className="flex flex-col justify-between space-y-4 text-xs"
                                    >
                                        <div>
                                            <div className="font-semibold text-[var(--crm-text)]">
                                                Scan the QR code with your authenticator app, or copy this setup key:
                                            </div>
                                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                                <code className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 font-mono text-xs font-semibold tracking-wider text-[var(--crm-accent)]">
                                                    {twoFaSetup.secret}
                                                </code>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        navigator.clipboard?.writeText(
                                                            twoFaSetup.secret,
                                                        );
                                                        setCopiedTwoFaSecret(
                                                            true,
                                                        );
                                                        setTimeout(
                                                            () =>
                                                                setCopiedTwoFaSecret(
                                                                    false,
                                                                ),
                                                            1800,
                                                        );
                                                    }}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    {copiedTwoFaSecret ? (
                                                        <>
                                                            <Check className="h-3 w-3 text-emerald-600" />
                                                            Copied Key
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy className="h-3 w-3" />
                                                            Copy Key
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block font-semibold text-[var(--crm-text)]">
                                                Enter the 6-digit verification code to confirm:
                                            </label>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <input
                                                    type="text"
                                                    inputMode="numeric"
                                                    maxLength={6}
                                                    required
                                                    value={twoFaCode}
                                                    onChange={(e) =>
                                                        setTwoFaCode(
                                                            e.target.value
                                                                .replace(/\D/g, '')
                                                                .slice(0, 6),
                                                        )
                                                    }
                                                    placeholder="123456"
                                                    className="w-40 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-center font-mono text-sm tracking-[0.25em]"
                                                />
                                                <button
                                                    type="submit"
                                                    disabled={
                                                        twoFaLoading ||
                                                        twoFaCode.length !== 6
                                                    }
                                                    className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                >
                                                    {twoFaLoading
                                                        ? 'Verifying...'
                                                        : 'Confirm & Activate'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setTwoFaSetup(null)
                                                    }
                                                    className="rounded-lg border border-[var(--crm-border-strong)] px-3.5 py-2 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </div>
                                    </form>
                                </div>
                            )}

                            {twoFaEnabled && (
                                <form
                                    onSubmit={handleDisable2fa}
                                    className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-4"
                                >
                                    <input
                                        type="password"
                                        required
                                        value={disablePassword}
                                        onChange={(e) =>
                                            setDisablePassword(e.target.value)
                                        }
                                        placeholder="Enter current password to disable 2FA"
                                        className="w-64 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs"
                                    />
                                    <button
                                        type="submit"
                                        className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                                    >
                                        Disable 2FA
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>
                )}

                {/* Tab 3: Notifications */}
                {activeTab === 'notifications' && (
                    <div className="polaris-card p-5">
                        <div className="border-b border-[var(--crm-border)] pb-3">
                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                In-app &amp; email notification preferences
                            </h2>
                            <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                                Choose which workspace events trigger alerts for your account.
                            </p>
                        </div>

                        <form
                            onSubmit={handleNotificationsSave}
                            className="mt-4 divide-y divide-[var(--crm-border)]"
                        >
                            {NOTIFICATION_ITEMS.map((item) => {
                                const enabled =
                                    notificationsForm.data[item.key];
                                return (
                                    <label
                                        key={item.key}
                                        className="flex cursor-pointer items-center justify-between gap-4 py-3.5"
                                    >
                                        <div>
                                            <div className="text-[14px] font-medium text-[var(--crm-text)]">
                                                {item.label}
                                            </div>
                                            <div className="text-[13px] text-[var(--crm-text-muted)]">
                                                {item.description}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={enabled}
                                            onClick={() =>
                                                notificationsForm.setData(
                                                    item.key,
                                                    !enabled,
                                                )
                                            }
                                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                                                enabled
                                                    ? 'bg-[var(--crm-accent)]'
                                                    : 'bg-[var(--crm-border-strong)]'
                                            }`}
                                        >
                                            <span
                                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                                                    enabled
                                                        ? 'translate-x-6'
                                                        : 'translate-x-1'
                                                }`}
                                            />
                                        </button>
                                    </label>
                                );
                            })}

                            <div className="flex justify-end pt-4">
                                <button
                                    type="submit"
                                    disabled={notificationsForm.processing}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    {notificationsForm.processing
                                        ? 'Saving...'
                                        : 'Save Notification Preferences'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Tab 2: Appearance & Theme */}
                {activeTab === 'appearance' && (
                    <div className="space-y-4">
                        <div className="polaris-card p-4 sm:p-5">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                                <div>
                                    <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        Admin theme studio
                                    </h2>
                                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                                        Customize workspace sidebar, canvas, surface
                                        colors, density &amp; corner radius with live
                                        preview.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleThemeReset}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        Reset
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleThemePreviewLocally}
                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Preview Locally
                                    </button>
                                    {isAdmin && (
                                        <button
                                            type="button"
                                            onClick={handleThemeSaveWorkspace}
                                            disabled={themeSaving}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                        >
                                            <Save className="h-3.5 w-3.5" />
                                            {themeSaving
                                                ? 'Saving...'
                                                : 'Save for Workspace'}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {!isAdmin && (
                                <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-[12px] text-[var(--crm-text-muted)]">
                                    <Monitor className="h-3.5 w-3.5 shrink-0" />
                                    Only workspace admins can save themes org-wide. You
                                    can preview locally in your browser.
                                </p>
                            )}

                            {themeSavedLocal && (
                                <p className="mt-3 text-[12px] font-medium text-[var(--crm-accent)]">
                                    Saved locally in your browser preview.
                                </p>
                            )}

                            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
                                {/* Presets */}
                                <div className="lg:col-span-6">
                                    <div className="mb-2.5 flex items-center justify-between">
                                        <span className="text-[12px] font-semibold text-[var(--crm-text)]">
                                            Theme Presets
                                        </span>
                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                            5 curated styles
                                        </span>
                                    </div>
                                    <div className="space-y-2">
                                        {THEME_PRESETS.map((preset) => {
                                            const selected =
                                                themeDraft.preset === preset.id;
                                            return (
                                                <button
                                                    key={preset.id}
                                                    type="button"
                                                    onClick={() =>
                                                        handleSelectPreset(
                                                            preset.theme,
                                                        )
                                                    }
                                                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition ${
                                                        selected
                                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                                    }`}
                                                >
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <div
                                                            className="flex h-9 w-12 shrink-0 overflow-hidden rounded-lg border border-black/10 shadow-xs"
                                                            style={{
                                                                backgroundColor:
                                                                    preset.theme
                                                                        .canvasBg,
                                                            }}
                                                        >
                                                            <div
                                                                className="h-full w-4"
                                                                style={{
                                                                    backgroundColor:
                                                                        preset
                                                                            .theme
                                                                            .sidebarBg,
                                                                }}
                                                            />
                                                            <div className="flex flex-1 flex-col justify-between p-1">
                                                                <div
                                                                    className="h-2.5 w-full rounded-xs"
                                                                    style={{
                                                                        backgroundColor:
                                                                            preset
                                                                                .theme
                                                                                .cardBg,
                                                                    }}
                                                                />
                                                                <div className="flex gap-0.5">
                                                                    <span
                                                                        className="h-1.5 w-3 rounded-full"
                                                                        style={{
                                                                            backgroundColor:
                                                                                preset
                                                                                    .theme
                                                                                    .primaryColor,
                                                                        }}
                                                                    />
                                                                    <span
                                                                        className="h-1.5 w-1.5 rounded-full"
                                                                        style={{
                                                                            backgroundColor:
                                                                                preset
                                                                                    .theme
                                                                                    .accentColor,
                                                                        }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--crm-text)]">
                                                                <span className="truncate">
                                                                    {preset.name}
                                                                </span>
                                                                {preset.theme.mode ===
                                                                    'dark' && (
                                                                    <span className="rounded bg-black/10 px-1 py-0.5 text-[9px] uppercase tracking-wider text-[var(--crm-text-muted)] dark:bg-white/10">
                                                                        Dark
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                                {
                                                                    preset.description
                                                                }
                                                            </p>
                                                        </div>
                                                    </div>
                                                    {selected && (
                                                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--crm-accent)] text-white">
                                                            <Check className="h-3 w-3" />
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Controls Column */}
                                <div className="space-y-5 lg:col-span-6">
                                    {/* Mode */}
                                    <div>
                                        <span className="mb-2 block text-[12px] font-semibold text-[var(--crm-text)]">
                                            Appearance Mode
                                        </span>
                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleThemeModeToggle('light')
                                                }
                                                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[12px] font-medium transition ${
                                                    themeDraft.mode === 'light'
                                                        ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)] ring-1 ring-[var(--crm-accent)]'
                                                        : 'border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:border-[var(--crm-border-strong)]'
                                                }`}
                                            >
                                                <Sun className="h-3.5 w-3.5" />
                                                Light
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleThemeModeToggle('dark')
                                                }
                                                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[12px] font-medium transition ${
                                                    themeDraft.mode === 'dark'
                                                        ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)] ring-1 ring-[var(--crm-accent)]'
                                                        : 'border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:border-[var(--crm-border-strong)]'
                                                }`}
                                            >
                                                <Moon className="h-3.5 w-3.5" />
                                                Dark
                                            </button>
                                        </div>
                                    </div>

                                    {/* Color Pickers */}
                                    <div>
                                        <span className="mb-2 block text-[12px] font-semibold text-[var(--crm-text)]">
                                            Custom Colors
                                        </span>
                                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                                            {COLOR_FIELDS.map((field) => {
                                                const value = themeDraft[field.key];
                                                return (
                                                    <label
                                                        key={field.key}
                                                        className="flex flex-col gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-2"
                                                    >
                                                        <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                            {field.label}
                                                        </span>
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="color"
                                                                value={
                                                                    /^#[0-9A-Fa-f]{6}$/.test(
                                                                        value,
                                                                    )
                                                                        ? value
                                                                        : '#303030'
                                                                }
                                                                onChange={(e) =>
                                                                    updateThemeDraft({
                                                                        preset: 'custom',
                                                                        [field.key]:
                                                                            e.target.value.toUpperCase(),
                                                                    })
                                                                }
                                                                className="h-6 w-7 cursor-pointer rounded border border-[var(--crm-border)] bg-transparent p-0"
                                                            />
                                                            <input
                                                                type="text"
                                                                value={value}
                                                                maxLength={7}
                                                                onChange={(e) => {
                                                                    const nextVal =
                                                                        e.target.value.toUpperCase();
                                                                    setThemeDraft(
                                                                        (prev) => ({
                                                                            ...prev,
                                                                            preset: 'custom',
                                                                            [field.key]:
                                                                                nextVal,
                                                                        }),
                                                                    );
                                                                    setThemeSavedLocal(
                                                                        false,
                                                                    );
                                                                    if (
                                                                        /^#[0-9A-Fa-f]{6}$/.test(
                                                                            nextVal,
                                                                        )
                                                                    ) {
                                                                        applyAdminTheme({
                                                                            ...themeDraft,
                                                                            preset: 'custom',
                                                                            [field.key]:
                                                                                nextVal,
                                                                        });
                                                                    }
                                                                }}
                                                                className="w-full bg-transparent font-mono text-[12px] text-[var(--crm-text)] focus:outline-none"
                                                            />
                                                        </div>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Layout Density */}
                                    <div>
                                        <span className="mb-2 block text-[12px] font-semibold text-[var(--crm-text)]">
                                            Layout Density
                                        </span>
                                        <div className="grid grid-cols-2 gap-2">
                                            {DENSITY_OPTIONS.map((opt) => {
                                                const active =
                                                    themeDraft.density === opt.value;
                                                return (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() =>
                                                            updateThemeDraft({
                                                                density: opt.value,
                                                            })
                                                        }
                                                        className={`rounded-lg border px-3 py-2 text-left transition ${
                                                            active
                                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                                                : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                                                        }`}
                                                    >
                                                        <div className="text-[12px] font-semibold text-[var(--crm-text)]">
                                                            {opt.label}
                                                        </div>
                                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                            {opt.hint}
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Corner Radius */}
                                    <div>
                                        <span className="mb-2 block text-[12px] font-semibold text-[var(--crm-text)]">
                                            Card Corner Radius
                                        </span>
                                        <div className="grid grid-cols-4 gap-2">
                                            {RADIUS_OPTIONS.map((opt) => {
                                                const active =
                                                    themeDraft.radius === opt.value;
                                                return (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() =>
                                                            updateThemeDraft({
                                                                radius: opt.value,
                                                            })
                                                        }
                                                        className={`rounded-lg border px-2 py-2 text-center text-[12px] font-medium transition ${
                                                            active
                                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)] ring-1 ring-[var(--crm-accent)]'
                                                                : 'border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:border-[var(--crm-border-strong)]'
                                                        }`}
                                                    >
                                                        {opt.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab 3: Team & Roles */}
                {activeTab === 'team' && (
                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-4 py-3">
                            <div>
                                <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Team members ({members.length} / {seatLimit})
                                </h2>
                                <p className="text-[13px] text-[var(--crm-text-muted)]">
                                    Manage workspace RBAC roles: owner, admin, member,
                                    viewer
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <Link
                                    href="/roles"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Shield className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    Manage Custom Roles &amp; Privileges →
                                </Link>
                                {isAdmin && (
                                    <button
                                        type="button"
                                        onClick={() => setInviteOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <UserPlus className="h-3.5 w-3.5" />
                                        Invite Member
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-3 py-2.5 pl-4 font-medium">
                                            Member
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Title
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Role
                                        </th>
                                        {isAdmin && (
                                            <th className="px-3 py-2.5 pr-4 text-right font-medium">
                                                Actions
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {members.map((member) => {
                                        const memberRole = (member.pivot?.role ??
                                            member.role ??
                                            'member') as OrgRole;
                                        const isSelf = member.id === auth.user?.id;
                                        return (
                                            <tr
                                                key={member.id}
                                                className="hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-3 py-2.5 pl-4">
                                                    <div className="flex items-center gap-2.5">
                                                        <div
                                                            className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg text-xs font-semibold text-white"
                                                            style={{
                                                                backgroundColor:
                                                                    member.avatar_color ||
                                                                    '#008060',
                                                            }}
                                                        >
                                                            {member.avatar_url ? (
                                                                <img
                                                                    src={member.avatar_url}
                                                                    alt={member.name}
                                                                    className="h-full w-full object-cover"
                                                                />
                                                            ) : (
                                                                member.name[0]?.toUpperCase()
                                                            )}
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
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-[13px] text-[var(--crm-text-muted)]">
                                                    {member.title || '—'}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    {isAdmin ? (
                                                        <select
                                                            value={memberRole}
                                                            disabled={
                                                                memberRole === 'owner' &&
                                                                !isOwner
                                                            }
                                                            onChange={(e) =>
                                                                handleRoleChange(
                                                                    member.id,
                                                                    e.target
                                                                        .value as OrgRole,
                                                                )
                                                            }
                                                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-50"
                                                        >
                                                            <option value="owner">
                                                                owner
                                                            </option>
                                                            <option value="admin">
                                                                admin
                                                            </option>
                                                            <option value="member">
                                                                member
                                                            </option>
                                                            <option value="viewer">
                                                                viewer
                                                            </option>
                                                        </select>
                                                    ) : (
                                                        <RoleBadge role={memberRole} />
                                                    )}
                                                </td>
                                                {isAdmin && (
                                                    <td className="px-3 py-2.5 pr-4 text-right">
                                                        {!isSelf && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleRemoveMember(
                                                                        member.id,
                                                                    )
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                                title="Remove member"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab 6: Billing & Quotas */}
                {activeTab === 'billing' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div className="polaris-card p-5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        Team seats used
                                    </span>
                                    <Users className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                </div>
                                <div className="mt-2 text-[22px] font-semibold text-[var(--crm-text)] tabular-nums">
                                    {usage?.membersCount ?? seatUsed}{' '}
                                    <span className="text-[14px] font-normal text-[var(--crm-text-muted)]">
                                        / {seatLimit}
                                    </span>
                                </div>
                                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                    <div
                                        className="h-full rounded-full bg-[#2563EB] dark:bg-sky-500"
                                        style={{ width: `${seatPct}%` }}
                                    />
                                </div>
                                <p className="mt-2 text-[13px] text-[var(--crm-text-muted)]">
                                    {Math.max(0, seatLimit - seatUsed)} seats
                                    available on current plan
                                </p>
                            </div>

                            <div className="polaris-card p-5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        AI credits consumption
                                    </span>
                                    <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                                </div>
                                <div className="mt-2 text-[22px] font-semibold text-[var(--crm-text)] tabular-nums">
                                    {aiUsed.toLocaleString()}{' '}
                                    <span className="text-[14px] font-normal text-[var(--crm-text-muted)]">
                                        / {aiLimit.toLocaleString()}
                                    </span>
                                </div>
                                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                    <div
                                        className={`h-full rounded-full ${
                                            aiPct >= 90
                                                ? 'bg-[#D72C0D] dark:bg-rose-500'
                                                : 'bg-[var(--crm-accent)]'
                                        }`}
                                        style={{ width: `${aiPct}%` }}
                                    />
                                </div>
                                <p className="mt-2 text-[13px] text-[var(--crm-text-muted)]">
                                    {Math.max(0, aiLimit - aiUsed).toLocaleString()}{' '}
                                    credits remaining this cycle
                                </p>
                            </div>
                        </div>

                        {/* Live Workspace Object Usage */}
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                            {usageMetrics.map((m) => (
                                <div key={m.label} className="polaris-card p-4">
                                    <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        {m.label}
                                    </div>
                                    <div className="mt-1 text-[20px] font-semibold text-[var(--crm-text)] tabular-nums">
                                        {m.value.toLocaleString()}
                                    </div>
                                    <div className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                        {m.hint}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Plan Cards */}
                        <div>
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                    Subscription plans
                                </h3>
                                {!isOwner && (
                                    <span className="text-[13px] text-[var(--crm-text-muted)]">
                                        Only workspace owners can change billing plans
                                    </span>
                                )}
                            </div>
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                {normalizedPlans.map((plan) => {
                                    const current = workspace?.plan === plan.key;
                                    const formatPlanAmount = (amount: number | string) => {
                                        if (typeof amount !== 'number') return amount;
                                        try {
                                            return new Intl.NumberFormat('en-US', {
                                                style: 'currency',
                                                currency: billingCurrency || 'USD',
                                                maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
                                            }).format(amount);
                                        } catch {
                                            return `${billingCurrency || 'USD'} ${amount}`;
                                        }
                                    };
                                    return (
                                        <div
                                            key={plan.key}
                                            className={`polaris-card flex flex-col justify-between p-5 transition ${
                                                current
                                                    ? 'ring-2 ring-[var(--crm-accent)]'
                                                    : plan.highlighted
                                                      ? 'border-[var(--crm-accent)]/60'
                                                      : ''
                                            }`}
                                        >
                                            <div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                        {plan.name}
                                                    </span>
                                                    {current ? (
                                                        <Badge variant="emerald" dot>
                                                            Current Plan
                                                        </Badge>
                                                    ) : plan.badge ? (
                                                        <Badge variant="indigo">
                                                            {plan.badge}
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                                <div className="mt-2 flex items-baseline gap-2">
                                                    <span className="text-[18px] font-semibold text-[var(--crm-accent)] tabular-nums">
                                                        {typeof plan.price === 'number'
                                                            ? `${formatPlanAmount(plan.price)} / mo`
                                                            : plan.price}
                                                    </span>
                                                    {typeof plan.price_yearly === 'number' &&
                                                        plan.price_yearly > 0 && (
                                                            <span className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                                                                ({formatPlanAmount(plan.price_yearly)} / yr)
                                                            </span>
                                                        )}
                                                </div>
                                                <p className="mt-1.5 text-[13px] text-[var(--crm-text-muted)]">
                                                    {plan.description}
                                                </p>
                                                <ul className="mt-3.5 space-y-1.5 text-[13px] text-[var(--crm-text-muted)]">
                                                    <li>
                                                        • Up to{' '}
                                                        <strong className="text-[var(--crm-text)]">
                                                            {plan.seats}
                                                        </strong>{' '}
                                                        team seats
                                                    </li>
                                                    <li>
                                                        •{' '}
                                                        <strong className="text-[var(--crm-text)]">
                                                            {plan.ai_credits.toLocaleString()}
                                                        </strong>{' '}
                                                        AI credits / month
                                                    </li>
                                                    {plan.features.map((feat) => (
                                                        <li key={feat}>• {feat}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={!isOwner || current}
                                                onClick={() =>
                                                    handlePlanSelect(plan.key)
                                                }
                                                className={`mt-4 w-full rounded-lg px-4 py-2 text-[13px] font-semibold transition ${
                                                    current
                                                        ? 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                        : isOwner
                                                          ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] hover:opacity-90'
                                                          : 'cursor-not-allowed border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] opacity-60'
                                                }`}
                                            >
                                                {current
                                                    ? 'Active Plan'
                                                    : `Switch to ${plan.name}`}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab 7: API Keys */}
                {activeTab === 'api-keys' && (
                    <div className="space-y-4">
                        {revealedApiKey && (
                            <div className="rounded-[var(--crm-radius)] border border-[#A7F3C9] bg-[#CDFEE1] p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0C5132] dark:text-emerald-300">
                                            New API Key Generated (Shown Once)
                                        </p>
                                        <code className="mt-1 block break-all font-mono text-[13px] text-[#0C5132] dark:text-white">
                                            {revealedApiKey}
                                        </code>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => copyToken(revealedApiKey)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0C5132] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                    >
                                        {copiedKey ? (
                                            <>
                                                <Check className="h-3.5 w-3.5" />
                                                Copied
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="h-3.5 w-3.5" />
                                                Copy Token
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="polaris-card overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-4 py-3">
                                <div>
                                    <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        REST API keys
                                    </h2>
                                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                                        Authenticate external integrations with{' '}
                                        <code className="rounded bg-[var(--crm-surface-muted)] px-1 py-0.5 font-mono text-[12px] text-[var(--crm-text)]">
                                            Authorization: Bearer mdx_live_...
                                        </code>{' '}
                                        against{' '}
                                        <code className="rounded bg-[var(--crm-surface-muted)] px-1 py-0.5 font-mono text-[12px] text-[var(--crm-text)]">
                                            /api/v1/*
                                        </code>
                                    </p>
                                </div>
                                {isAdmin && (
                                    <button
                                        type="button"
                                        onClick={() => setApiKeyOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Create API Key
                                    </button>
                                )}
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[14px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                            <th className="px-3 py-2.5 pl-4 font-medium">
                                                Name
                                            </th>
                                            <th className="px-3 py-2.5 font-medium">
                                                Prefix
                                            </th>
                                            <th className="px-3 py-2.5 font-medium">
                                                Scopes
                                            </th>
                                            <th className="px-3 py-2.5 font-medium">
                                                Last Used
                                            </th>
                                            {isAdmin && (
                                                <th className="px-3 py-2.5 pr-4 text-right font-medium">
                                                    Revoke
                                                </th>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {apiKeys.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={isAdmin ? 5 : 4}
                                                    className="px-4 py-10 text-center text-[14px] text-[var(--crm-text-muted)]"
                                                >
                                                    No API keys created yet.
                                                </td>
                                            </tr>
                                        ) : (
                                            apiKeys.map((key) => (
                                                <tr
                                                    key={key.id}
                                                    className="hover:bg-[var(--crm-surface-muted)]/60"
                                                >
                                                    <td className="px-3 py-2.5 pl-4 font-medium text-[var(--crm-text)]">
                                                        {key.name}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono text-[13px] text-[var(--crm-text-muted)]">
                                                        {key.key_prefix}••••••••
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="flex flex-wrap gap-1">
                                                            {(key.scopes ?? []).map(
                                                                (sc) => (
                                                                    <Badge
                                                                        key={sc}
                                                                        variant="indigo"
                                                                    >
                                                                        {sc}
                                                                    </Badge>
                                                                ),
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-[13px] text-[var(--crm-text-muted)]">
                                                        {formatDateTime(
                                                            key.last_used_at,
                                                        )}
                                                    </td>
                                                    {isAdmin && (
                                                        <td className="px-3 py-2.5 pr-4 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleRevokeApiKey(
                                                                        key.id,
                                                                    )
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                                title="Revoke API key"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab 5: Webhooks */}
                {activeTab === 'webhooks' && (
                    <div className="space-y-4">
                        <div className="polaris-card flex flex-wrap items-center justify-between gap-3 p-4">
                            <div>
                                <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Outbound webhooks
                                </h2>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    HMAC-SHA256 signed event notifications via{' '}
                                    <code className="rounded bg-[var(--crm-surface-muted)] px-1 py-0.5 font-mono text-[11px] text-[var(--crm-text)]">
                                        X-Modrix-Signature
                                    </code>
                                </p>
                            </div>
                            {isAdmin && (
                                <button
                                    type="button"
                                    onClick={() => setWebhookOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Add Webhook
                                </button>
                            )}
                        </div>

                        <div className="space-y-3">
                            {webhooks.length === 0 ? (
                                <div className="polaris-card border-dashed p-10 text-center text-[12px] text-[var(--crm-text-muted)]">
                                    No outbound webhooks configured yet.
                                </div>
                            ) : (
                                webhooks.map((wh) => (
                                    <div
                                        key={wh.id}
                                        className="polaris-card flex flex-wrap items-center justify-between gap-4 p-4"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <code className="truncate font-mono text-[13px] font-medium text-[var(--crm-text)]">
                                                    {wh.url}
                                                </code>
                                                <Badge
                                                    variant={
                                                        wh.active
                                                            ? 'emerald'
                                                            : 'neutral'
                                                    }
                                                    dot
                                                >
                                                    {wh.active
                                                        ? 'Active'
                                                        : 'Paused'}
                                                </Badge>
                                            </div>
                                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                                {(wh.events ?? []).map((ev) => (
                                                    <Badge key={ev} variant="sky">
                                                        {ev}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </div>

                                        {isAdmin && (
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleToggleWebhook(wh)
                                                    }
                                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    {wh.active
                                                        ? 'Disable'
                                                        : 'Enable'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleTestWebhook(wh.id)
                                                    }
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Send className="h-3 w-3" />
                                                    Test
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleDeleteWebhook(wh.id)
                                                    }
                                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}

                {/* Tab 9: Audit Logs */}
                {activeTab === 'audit' && (
                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--crm-border)] px-3 py-2.5">
                            <div className="flex items-center gap-2">
                                <select
                                    value={auditResourceFilter}
                                    onChange={(e) =>
                                        setAuditResourceFilter(e.target.value)
                                    }
                                    className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                >
                                    <option value="">All Resources</option>
                                    {auditResourceTypes.map((rt) => (
                                        <option key={rt} value={rt}>
                                            {rt}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <div className="relative w-full min-w-[220px] sm:w-64">
                                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                    <input
                                        type="text"
                                        value={auditSearch}
                                        onChange={(e) =>
                                            setAuditSearch(e.target.value)
                                        }
                                        placeholder="Search action, actor, resource..."
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    />
                                </div>
                                {isAdmin && (
                                    <a
                                        href="/settings/audit/export.csv"
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Download className="h-3.5 w-3.5" />
                                        Export CSV
                                    </a>
                                )}
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-3 py-2.5 pl-4 font-medium">
                                            Action
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Resource
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Actor
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Metadata
                                        </th>
                                        <th className="px-3 py-2.5 pr-4 text-right font-medium">
                                            Timestamp
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredAuditLogs.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-4 py-10 text-center text-[14px] text-[var(--crm-text-muted)]"
                                            >
                                                No audit entries found.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredAuditLogs.map((log) => (
                                            <tr
                                                key={log.id}
                                                className="hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-3 py-2.5 pl-4 font-mono text-[13px] font-medium text-[var(--crm-accent)]">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <Activity className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                                        {log.action}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5 text-[var(--crm-text)]">
                                                    {log.resource_type}
                                                    {log.resource_id
                                                        ? ` #${log.resource_id}`
                                                        : ''}
                                                </td>
                                                <td className="px-3 py-2.5 text-[var(--crm-text)]">
                                                    {log.actor?.name ?? 'System'}
                                                </td>
                                                <td className="max-w-xs truncate px-3 py-2.5 font-mono text-[12px] text-[var(--crm-text-muted)]">
                                                    {log.metadata
                                                        ? JSON.stringify(
                                                              log.metadata,
                                                          )
                                                        : '—'}
                                                </td>
                                                <td className="px-3 py-2.5 pr-4 text-right text-[13px] text-[var(--crm-text-muted)]">
                                                    {formatDateTime(log.created_at)}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                </div>
            </div>

            {/* Invite Member Modal */}
            <Modal
                open={inviteOpen}
                onClose={() => setInviteOpen(false)}
                title="Invite Team Member"
                maxWidth="md"
            >
                <form onSubmit={handleInviteMember} className="space-y-4">
                    <div>
                        <label className={labelClass}>Full Name *</label>
                        <input
                            type="text"
                            required
                            value={inviteForm.data.name}
                            onChange={(e) =>
                                inviteForm.setData('name', e.target.value)
                            }
                            placeholder="Taylor Kim"
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Email Address *</label>
                        <input
                            type="email"
                            required
                            value={inviteForm.data.email}
                            onChange={(e) =>
                                inviteForm.setData('email', e.target.value)
                            }
                            placeholder="taylor@company.io"
                            className={inputClass}
                        />
                        {inviteForm.errors.email && (
                            <p className="mt-1 text-[11.5px] text-[#D72C0D] dark:text-rose-400">
                                {inviteForm.errors.email}
                            </p>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClass}>Job Title</label>
                            <input
                                type="text"
                                value={inviteForm.data.title}
                                onChange={(e) =>
                                    inviteForm.setData('title', e.target.value)
                                }
                                placeholder="Account Executive"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Workspace Role</label>
                            <select
                                value={inviteForm.data.role}
                                onChange={(e) =>
                                    inviteForm.setData(
                                        'role',
                                        e.target.value as OrgRole,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="admin">Admin</option>
                                <option value="member">Member</option>
                                <option value="viewer">Viewer</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                                Initial Password{' '}
                                <span className="font-normal text-[var(--crm-text-muted)]">
                                    (Optional)
                                </span>
                            </label>
                            <button
                                type="button"
                                onClick={() =>
                                    setShowInvitePassword((v) => !v)
                                }
                                className="text-[11.5px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                {showInvitePassword ? 'Hide' : 'Show'}
                            </button>
                        </div>
                        <input
                            type={showInvitePassword ? 'text' : 'password'}
                            minLength={8}
                            autoComplete="new-password"
                            value={inviteForm.data.password}
                            onChange={(e) =>
                                inviteForm.setData('password', e.target.value)
                            }
                            placeholder="Leave blank to auto-generate (min. 8 chars)"
                            className={inputClass}
                        />
                        {inviteForm.errors.password ? (
                            <p className="mt-1 text-[11.5px] text-[#D72C0D] dark:text-rose-400">
                                {inviteForm.errors.password}
                            </p>
                        ) : (
                            <p className="mt-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                Optional for new accounts — set a password to let this user sign in immediately. Ignored if the email already has an account.
                            </p>
                        )}
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setInviteOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={inviteForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Add Member
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Create API Key Modal */}
            <Modal
                open={apiKeyOpen}
                onClose={() => setApiKeyOpen(false)}
                title="Create API Key"
                maxWidth="md"
            >
                <form onSubmit={handleCreateApiKey} className="space-y-4">
                    <div>
                        <label className={labelClass}>Key Name *</label>
                        <input
                            type="text"
                            required
                            value={apiKeyName}
                            onChange={(e) => setApiKeyName(e.target.value)}
                            placeholder="Zapier Production Sync"
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Scopes</label>
                        <div className="grid grid-cols-2 gap-2">
                            {API_SCOPES.map((sc) => (
                                <label
                                    key={sc.value}
                                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-[12px] text-[var(--crm-text)] hover:border-[var(--crm-border-strong)]"
                                >
                                    <input
                                        type="checkbox"
                                        checked={apiKeyScopes.includes(sc.value)}
                                        onChange={() => toggleScope(sc.value)}
                                        className="rounded border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                    />
                                    <span>{sc.label}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setApiKeyOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Generate Key
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Create Webhook Modal */}
            <Modal
                open={webhookOpen}
                onClose={() => setWebhookOpen(false)}
                title="Add Outbound Webhook"
                maxWidth="md"
            >
                <form onSubmit={handleCreateWebhook} className="space-y-4">
                    <div>
                        <label className={labelClass}>Endpoint URL *</label>
                        <input
                            type="url"
                            required
                            value={webhookUrl}
                            onChange={(e) => setWebhookUrl(e.target.value)}
                            placeholder="https://hooks.example.com/modrix"
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Subscribed Events</label>
                        <div className="grid grid-cols-2 gap-2">
                            {WEBHOOK_EVENTS.map((ev) => (
                                <label
                                    key={ev}
                                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-[12px] text-[var(--crm-text)] hover:border-[var(--crm-border-strong)]"
                                >
                                    <input
                                        type="checkbox"
                                        checked={webhookEvents.includes(ev)}
                                        onChange={() => toggleWebhookEvent(ev)}
                                        className="rounded border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                    />
                                    <span>{ev}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setWebhookOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Save Webhook
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
