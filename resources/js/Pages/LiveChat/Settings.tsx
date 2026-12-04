import React, { useEffect, useMemo, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import {
    Bell,
    BookOpen,
    Bot,
    Check,
    Clock,
    Copy,
    Edit2,
    ExternalLink,
    GitBranch,
    Globe,
    Headphones,
    MessageCircle,
    MessageSquare,
    MessageSquareMore,
    Palette,
    Plus,
    RefreshCw,
    Settings,
    Shield,
    Sliders,
    Sparkles,
    Trash2,
    UserCheck,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { LiveChatWebsiteModel } from '@/types/livechat';

interface DepartmentItem {
    id: number;
    name: string;
    description: string | null;
    routing_mode: string;
    allow_offline_assignment: boolean;
    is_default: boolean;
    is_active: boolean;
    agents: Array<{ id: number; name: string; email: string }>;
}

interface AgentItem {
    id: number;
    name: string;
    email: string;
    avatar_color?: string;
    status: 'online' | 'away' | 'offline';
    max_concurrent_chats: number;
    active_chats_count: number;
    auto_accept: boolean;
    notification_prefs: Record<string, boolean>;
}

interface OfflineMessageItem {
    id: number;
    conversation_id?: number | null;
    name: string;
    email: string;
    phone: string | null;
    message: string;
    status: string;
    created_at: string;
    website?: { id: number; name: string } | null;
}

interface SettingsProps {
    websites: LiveChatWebsiteModel[];
    departments: DepartmentItem[];
    agents: AgentItem[];
    currentUserId?: number;
    offlineMessages: OfflineMessageItem[];
    appBaseUrl: string;
    activeSection: string;
}

const VALID_SECTIONS = [
    'websites',
    'general',
    'appearance',
    'hours',
    'agents',
    'routing',
    'messages',
    'notifications',
    'security',
] as const;

type SectionId = (typeof VALID_SECTIONS)[number];

const SECTIONS: Array<{
    id: SectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
}> = [
    { id: 'websites', label: 'Websites & Installation', icon: Globe },
    { id: 'general', label: 'General Settings', icon: Sliders },
    { id: 'appearance', label: 'Widget Appearance', icon: Palette },
    { id: 'hours', label: 'Business Hours', icon: Clock },
    { id: 'agents', label: 'Agent Availability', icon: UserCheck },
    { id: 'routing', label: 'Routing & Departments', icon: GitBranch },
    { id: 'messages', label: 'Automated Messages', icon: MessageSquareMore },
    { id: 'notifications', label: 'Notifications & Offline', icon: Bell },
    { id: 'security', label: 'Security & Privacy', icon: Shield },
];

const DAYS = [
    ['mon', 'Monday'],
    ['tue', 'Tuesday'],
    ['wed', 'Wednesday'],
    ['thu', 'Thursday'],
    ['fri', 'Friday'],
    ['sat', 'Saturday'],
    ['sun', 'Sunday'],
] as const;

const TIMEZONES = [
    'UTC',
    'Asia/Dubai',
    'America/New_York',
    'America/Chicago',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Berlin',
    'Europe/Paris',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
];

const LANGUAGES = [
    ['en', 'English (en)'],
    ['ar', 'Arabic (ar)'],
    ['es', 'Spanish (es)'],
    ['fr', 'French (fr)'],
    ['de', 'German (de)'],
    ['pt', 'Portuguese (pt)'],
];

const DEFAULT_SCHEDULE: Record<string, { enabled: boolean; open: string; close: string }> = {
    mon: { enabled: true, open: '09:00', close: '18:00' },
    tue: { enabled: true, open: '09:00', close: '18:00' },
    wed: { enabled: true, open: '09:00', close: '18:00' },
    thu: { enabled: true, open: '09:00', close: '18:00' },
    fri: { enabled: true, open: '09:00', close: '18:00' },
    sat: { enabled: false, open: '10:00', close: '14:00' },
    sun: { enabled: false, open: '10:00', close: '14:00' },
};

function resolveSection(raw?: string | null): SectionId {
    if (raw && (VALID_SECTIONS as readonly string[]).includes(raw)) {
        return raw as SectionId;
    }
    if (typeof window !== 'undefined') {
        const search = window.location.search.replace(/^\?/, '');
        const params = new URLSearchParams(search);
        const q = params.get('section');
        if (q && (VALID_SECTIONS as readonly string[]).includes(q)) {
            return q as SectionId;
        }
        // Gracefully handle typo like ?section-general
        const hyphenMatch = search.match(/^section-([a-z]+)$/i);
        if (hyphenMatch && (VALID_SECTIONS as readonly string[]).includes(hyphenMatch[1].toLowerCase())) {
            return hyphenMatch[1].toLowerCase() as SectionId;
        }
    }
    return 'websites';
}

export default function LiveChatSettings({
    websites,
    departments,
    agents,
    currentUserId,
    offlineMessages,
    appBaseUrl,
    activeSection: initialSection,
}: SettingsProps) {
    const [section, setSection] = useState<SectionId>(() => resolveSection(initialSection));
    const [selectedWebsiteId, setSelectedWebsiteId] = useState<number>(websites[0]?.id ?? 0);
    const [installGuide, setInstallGuide] = useState<
        'js' | 'wordpress' | 'shopify' | 'html' | 'laravel' | 'gtm'
    >('js');
    const [copied, setCopied] = useState(false);
    const [copiedToken, setCopiedToken] = useState(false);
    const [previewTab, setPreviewTab] = useState<'chat' | 'prechat' | 'offline'>('chat');

    useEffect(() => {
        setSection(resolveSection(initialSection));
    }, [initialSection]);

    const switchSection = (next: SectionId) => {
        setSection(next);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.search = `?section=${next}`;
            window.history.replaceState({}, '', url.toString());
        }
    };

    // Create Website Wizard Modal
    const [wizardOpen, setWizardOpen] = useState(false);
    const [newSiteName, setNewSiteName] = useState('');
    const [newSiteUrl, setNewSiteUrl] = useState('https://');
    const [newSiteDomain, setNewSiteDomain] = useState('');
    const [newSiteDeptId, setNewSiteDeptId] = useState('');
    const [newSiteColor, setNewSiteColor] = useState('#008060');
    const [newSiteWelcome, setNewSiteWelcome] = useState(
        'Hello! Welcome to our website. How can we help you today?',
    );

    // Department Create / Edit Modal
    const [deptModalOpen, setDeptModalOpen] = useState(false);
    const [editingDeptId, setEditingDeptId] = useState<number | null>(null);
    const [deptName, setDeptName] = useState('');
    const [deptDesc, setDeptDesc] = useState('');
    const [deptRouting, setDeptRouting] = useState('round_robin');
    const [deptAllowOffline, setDeptAllowOffline] = useState(false);
    const [deptAgentIds, setDeptAgentIds] = useState<number[]>([]);

    const activeWebsite = useMemo(
        () => websites.find((w) => w.id === selectedWebsiteId) ?? websites[0] ?? null,
        [websites, selectedWebsiteId],
    );

    const myAgentRecord = useMemo(
        () =>
            (currentUserId ? agents.find((a) => a.id === currentUserId) : null) ??
            agents[0] ??
            null,
        [agents, currentUserId],
    );

    // Current Agent Availability & Notification state
    const [myStatus, setMyStatus] = useState<'online' | 'away' | 'offline'>(
        myAgentRecord?.status || 'online',
    );
    const [myMaxChats, setMyMaxChats] = useState<number>(
        myAgentRecord?.max_concurrent_chats || 5,
    );
    const [myAutoAccept, setMyAutoAccept] = useState<boolean>(
        myAgentRecord?.auto_accept ?? true,
    );
    const [myNotifPrefs, setMyNotifPrefs] = useState<Record<string, boolean>>({
        in_app: true,
        browser: true,
        sound: true,
        email: false,
        ...(myAgentRecord?.notification_prefs || {}),
    });

    useEffect(() => {
        if (!myAgentRecord) return;
        setMyStatus(myAgentRecord.status);
        setMyMaxChats(myAgentRecord.max_concurrent_chats || 5);
        setMyAutoAccept(myAgentRecord.auto_accept ?? true);
        setMyNotifPrefs({
            in_app: true,
            browser: true,
            sound: true,
            email: false,
            ...(myAgentRecord.notification_prefs || {}),
        });
    }, [myAgentRecord]);

    // Editable local state synced when activeWebsite changes
    const wsCfg = activeWebsite?.widget_settings;
    const [primaryColor, setPrimaryColor] = useState(wsCfg?.primary_color || '#008060');
    const [secondaryColor, setSecondaryColor] = useState(wsCfg?.secondary_color || '#0F172A');
    const [launcherIcon, setLauncherIcon] = useState<'chat' | 'message' | 'support' | 'sparkles'>(
        wsCfg?.launcher_icon || 'chat',
    );
    const [logoUrl, setLogoUrl] = useState(wsCfg?.logo_url || '');
    const [agentAvatarUrl, setAgentAvatarUrl] = useState(wsCfg?.agent_avatar_url || '');
    const [widgetTitle, setWidgetTitle] = useState(wsCfg?.widget_title || 'Live Support');
    const [welcomeMsg, setWelcomeMsg] = useState(
        wsCfg?.welcome_message || 'Hello! How can we help you today?',
    );
    const [returningMsg, setReturningMsg] = useState(
        wsCfg?.returning_message || 'Welcome back! Need any help?',
    );
    const [waitingMsg, setWaitingMsg] = useState(
        wsCfg?.waiting_message || 'An available agent will be with you shortly.',
    );
    const [offlineGreeting, setOfflineGreeting] = useState(
        wsCfg?.offline_greeting || 'We are currently offline. Leave us a message!',
    );
    const [resolvedMsg, setResolvedMsg] = useState(
        wsCfg?.resolved_message || 'Thank you for chatting with us!',
    );
    const [position, setPosition] = useState<'bottom_right' | 'bottom_left'>(
        wsCfg?.position || 'bottom_right',
    );
    const [width, setWidth] = useState(wsCfg?.width || 380);
    const [height, setHeight] = useState(wsCfg?.height || 580);
    const [borderRadius, setBorderRadius] = useState(wsCfg?.border_radius ?? 16);
    const [launcherSize, setLauncherSize] = useState(wsCfg?.launcher_size || 56);
    const [fontFamily, setFontFamily] = useState(
        wsCfg?.font_family || 'Inter, system-ui, sans-serif',
    );
    const [showDesktop, setShowDesktop] = useState(wsCfg?.show_on_desktop ?? true);
    const [showMobile, setShowMobile] = useState(wsCfg?.show_on_mobile ?? true);
    const [prechatEnabled, setPrechatEnabled] = useState(wsCfg?.prechat_enabled ?? false);
    const [prechatFields, setPrechatFields] = useState<Record<string, boolean>>({
        name: true,
        email: true,
        phone: false,
        company: false,
        department: false,
        ...(wsCfg?.prechat_fields || {}),
    });
    const [offlineFormEnabled, setOfflineFormEnabled] = useState(
        wsCfg?.offline_form_enabled ?? true,
    );
    const [soundEnabled, setSoundEnabled] = useState(wsCfg?.sound_enabled ?? true);
    const [browserNotifs, setBrowserNotifs] = useState(wsCfg?.browser_notifications ?? true);
    const [allowedTypes, setAllowedTypes] = useState(
        (wsCfg?.allowed_file_types || ['jpg', 'png', 'webp', 'pdf', 'docx', 'xlsx', 'txt']).join(
            ', ',
        ),
    );
    const [maxFileKb, setMaxFileKb] = useState(wsCfg?.max_file_size_kb || 5120);
    const [rateLimit, setRateLimit] = useState(wsCfg?.rate_limit_per_minute || 30);
    const [captchaEnabled, setCaptchaEnabled] = useState(wsCfg?.captcha_enabled ?? false);

    // Website General, Routing & Security fields
    const [siteName, setSiteName] = useState(activeWebsite?.name || '');
    const [siteUrl, setSiteUrl] = useState(activeWebsite?.url || '');
    const [siteDomain, setSiteDomain] = useState(activeWebsite?.domain || '');
    const [siteDescription, setSiteDescription] = useState(activeWebsite?.description || '');
    const [siteWidgetName, setSiteWidgetName] = useState(activeWebsite?.widget_name || '');
    const [siteDefaultDeptId, setSiteDefaultDeptId] = useState<string>(
        activeWebsite?.default_department_id ? String(activeWebsite.default_department_id) : '',
    );
    const [siteAssignedTeam, setSiteAssignedTeam] = useState(activeWebsite?.assigned_team || '');
    const [siteLanguage, setSiteLanguage] = useState(activeWebsite?.default_language || 'en');
    const [siteTimezone, setSiteTimezone] = useState(activeWebsite?.timezone || 'UTC');
    const [siteRoutingMode, setSiteRoutingMode] = useState(
        activeWebsite?.routing_mode || 'round_robin',
    );
    const [siteAllowOfflineAssign, setSiteAllowOfflineAssign] = useState(
        activeWebsite?.allow_offline_assignment ?? false,
    );
    const [allowedDomainsText, setAllowedDomainsText] = useState(
        (activeWebsite?.allowed_domains || []).join(', '),
    );
    const [siteStatus, setSiteStatus] = useState<'active' | 'disabled'>(
        activeWebsite?.status || 'active',
    );
    const [siteAiEnabled, setSiteAiEnabled] = useState(activeWebsite?.ai_enabled ?? false);
    const [siteAiBotName, setSiteAiBotName] = useState(
        activeWebsite?.ai_bot_name || 'Modrix AI Assistant',
    );
    const [siteAiPrompt, setSiteAiPrompt] = useState(activeWebsite?.ai_system_prompt || '');
    const [siteCsat, setSiteCsat] = useState(activeWebsite?.csat_enabled ?? true);
    const [siteConsent, setSiteConsent] = useState(activeWebsite?.require_consent ?? false);
    const [siteConsentText, setSiteConsentText] = useState(
        activeWebsite?.consent_text || 'By chatting with us, you agree to our privacy policy.',
    );
    const [siteTrackIp, setSiteTrackIp] = useState(activeWebsite?.track_ip ?? true);
    const [siteTrackPages, setSiteTrackPages] = useState(activeWebsite?.track_page_views ?? true);
    const [siteRetention, setSiteRetention] = useState(activeWebsite?.retention_days || 365);

    // Business hours
    const [hoursEnabled, setHoursEnabled] = useState(
        activeWebsite?.business_hours?.is_enabled ?? false,
    );
    const [hoursTz, setHoursTz] = useState(
        activeWebsite?.business_hours?.timezone || activeWebsite?.timezone || 'UTC',
    );
    const [schedule, setSchedule] = useState<
        Record<string, { enabled: boolean; open: string; close: string }>
    >(activeWebsite?.business_hours?.schedule || DEFAULT_SCHEDULE);
    const [holidays, setHolidays] = useState<Array<{ date: string; name: string }>>(
        activeWebsite?.business_hours?.holidays || [],
    );
    const [newHolidayDate, setNewHolidayDate] = useState('');
    const [newHolidayName, setNewHolidayName] = useState('');

    const hydrateFromWebsite = (w: LiveChatWebsiteModel) => {
        setSiteName(w.name);
        setSiteUrl(w.url);
        setSiteDomain(w.domain);
        setSiteDescription(w.description || '');
        setSiteWidgetName(w.widget_name || '');
        setSiteDefaultDeptId(w.default_department_id ? String(w.default_department_id) : '');
        setSiteAssignedTeam(w.assigned_team || '');
        setSiteLanguage(w.default_language || 'en');
        setSiteTimezone(w.timezone || 'UTC');
        setSiteRoutingMode(w.routing_mode || 'round_robin');
        setSiteAllowOfflineAssign(w.allow_offline_assignment ?? false);
        setAllowedDomainsText((w.allowed_domains || []).join(', '));
        setSiteStatus(w.status);
        setSiteAiEnabled(w.ai_enabled);
        setSiteAiBotName(w.ai_bot_name || 'Modrix AI Assistant');
        setSiteAiPrompt(w.ai_system_prompt || '');
        setSiteCsat(w.csat_enabled);
        setSiteConsent(w.require_consent);
        setSiteConsentText(
            w.consent_text || 'By chatting with us, you agree to our privacy policy.',
        );
        setSiteTrackIp(w.track_ip ?? true);
        setSiteTrackPages(w.track_page_views ?? true);
        setSiteRetention(w.retention_days || 365);

        if (w.widget_settings) {
            setPrimaryColor(w.widget_settings.primary_color || '#008060');
            setSecondaryColor(w.widget_settings.secondary_color || '#0F172A');
            setLauncherIcon(w.widget_settings.launcher_icon || 'chat');
            setLogoUrl(w.widget_settings.logo_url || '');
            setAgentAvatarUrl(w.widget_settings.agent_avatar_url || '');
            setWidgetTitle(w.widget_settings.widget_title || 'Live Support');
            setWelcomeMsg(w.widget_settings.welcome_message || '');
            setReturningMsg(w.widget_settings.returning_message || '');
            setWaitingMsg(w.widget_settings.waiting_message || '');
            setOfflineGreeting(w.widget_settings.offline_greeting || '');
            setResolvedMsg(w.widget_settings.resolved_message || '');
            setPosition(w.widget_settings.position || 'bottom_right');
            setWidth(w.widget_settings.width || 380);
            setHeight(w.widget_settings.height || 580);
            setBorderRadius(w.widget_settings.border_radius ?? 16);
            setLauncherSize(w.widget_settings.launcher_size || 56);
            setFontFamily(w.widget_settings.font_family || 'Inter, system-ui, sans-serif');
            setShowDesktop(w.widget_settings.show_on_desktop ?? true);
            setShowMobile(w.widget_settings.show_on_mobile ?? true);
            setPrechatEnabled(w.widget_settings.prechat_enabled ?? false);
            setPrechatFields({
                name: true,
                email: true,
                phone: false,
                company: false,
                department: false,
                ...(w.widget_settings.prechat_fields || {}),
            });
            setOfflineFormEnabled(w.widget_settings.offline_form_enabled ?? true);
            setSoundEnabled(w.widget_settings.sound_enabled ?? true);
            setBrowserNotifs(w.widget_settings.browser_notifications ?? true);
            setAllowedTypes(
                (
                    w.widget_settings.allowed_file_types || [
                        'jpg',
                        'png',
                        'webp',
                        'pdf',
                        'docx',
                        'xlsx',
                        'txt',
                    ]
                ).join(', '),
            );
            setMaxFileKb(w.widget_settings.max_file_size_kb || 5120);
            setRateLimit(w.widget_settings.rate_limit_per_minute || 30);
            setCaptchaEnabled(w.widget_settings.captcha_enabled ?? false);
        }

        if (w.business_hours) {
            setHoursEnabled(w.business_hours.is_enabled ?? false);
            setHoursTz(w.business_hours.timezone || w.timezone || 'UTC');
            setSchedule(w.business_hours.schedule || DEFAULT_SCHEDULE);
            setHolidays(w.business_hours.holidays || []);
        }
    };

    useEffect(() => {
        if (activeWebsite) {
            if (selectedWebsiteId !== activeWebsite.id) {
                setSelectedWebsiteId(activeWebsite.id);
            }
            hydrateFromWebsite(activeWebsite);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeWebsite?.id, websites]);

    const selectWebsite = (w: LiveChatWebsiteModel) => {
        setSelectedWebsiteId(w.id);
        hydrateFromWebsite(w);
    };

    const embedSnippet = activeWebsite
        ? `<script>\n  window.ModrixChatConfig = {\n    websiteKey: "${activeWebsite.public_key}"\n  };\n</script>\n<script src="${appBaseUrl}/chat-widget.js" async></script>`
        : '';

    const copySnippet = async () => {
        if (!embedSnippet) return;
        await navigator.clipboard.writeText(embedSnippet);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const copyVerificationToken = async () => {
        if (!activeWebsite?.verification_token) return;
        await navigator.clipboard.writeText(activeWebsite.verification_token);
        setCopiedToken(true);
        setTimeout(() => setCopiedToken(false), 2000);
    };

    const buildWebsitePayload = () => ({
        name: siteName,
        url: siteUrl,
        domain: siteDomain,
        description: siteDescription || null,
        widget_name: siteWidgetName || null,
        default_department_id: siteDefaultDeptId ? Number(siteDefaultDeptId) : null,
        assigned_team: siteAssignedTeam || null,
        default_language: siteLanguage,
        timezone: siteTimezone,
        routing_mode: siteRoutingMode,
        allow_offline_assignment: siteAllowOfflineAssign,
        allowed_domains: allowedDomainsText,
        status: siteStatus,
        ai_enabled: siteAiEnabled,
        ai_bot_name: siteAiBotName,
        ai_system_prompt: siteAiPrompt,
        csat_enabled: siteCsat,
        require_consent: siteConsent,
        consent_text: siteConsentText,
        track_ip: siteTrackIp,
        track_page_views: siteTrackPages,
        retention_days: siteRetention,
        allowed_file_types: allowedTypes,
        max_file_size_kb: maxFileKb,
        rate_limit_per_minute: rateLimit,
        captcha_enabled: captchaEnabled,
    });

    const saveWebsiteGeneral = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeWebsite) return;
        router.put(`/livechat/settings/websites/${activeWebsite.id}`, buildWebsitePayload(), {
            preserveScroll: true,
        });
    };

    const saveWidgetAppearance = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeWebsite) return;
        router.put(
            `/livechat/settings/websites/${activeWebsite.id}/widget`,
            {
                primary_color: primaryColor,
                secondary_color: secondaryColor,
                launcher_icon: launcherIcon,
                logo_url: logoUrl || null,
                agent_avatar_url: agentAvatarUrl || null,
                widget_title: widgetTitle,
                welcome_message: welcomeMsg,
                returning_message: returningMsg,
                waiting_message: waitingMsg,
                offline_greeting: offlineGreeting,
                resolved_message: resolvedMsg,
                position,
                width,
                height,
                border_radius: borderRadius,
                font_family: fontFamily,
                launcher_size: launcherSize,
                show_on_desktop: showDesktop,
                show_on_mobile: showMobile,
                prechat_enabled: prechatEnabled,
                prechat_fields: prechatFields,
                offline_form_enabled: offlineFormEnabled,
                sound_enabled: soundEnabled,
                browser_notifications: browserNotifs,
                allowed_file_types: allowedTypes,
                max_file_size_kb: maxFileKb,
                rate_limit_per_minute: rateLimit,
                captcha_enabled: captchaEnabled,
            },
            { preserveScroll: true },
        );
    };

    const saveAgentPreferences = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            '/livechat/presence',
            {
                status: myStatus,
                max_concurrent_chats: myMaxChats,
                auto_accept: myAutoAccept,
                notification_prefs: myNotifPrefs,
            },
            { preserveScroll: true },
        );
    };

    const openCreateDeptModal = () => {
        setEditingDeptId(null);
        setDeptName('');
        setDeptDesc('');
        setDeptRouting('round_robin');
        setDeptAllowOffline(false);
        setDeptAgentIds(agents.map((a) => a.id));
        setDeptModalOpen(true);
    };

    const openEditDeptModal = (dept: DepartmentItem) => {
        setEditingDeptId(dept.id);
        setDeptName(dept.name);
        setDeptDesc(dept.description || '');
        setDeptRouting(dept.routing_mode || 'round_robin');
        setDeptAllowOffline(dept.allow_offline_assignment ?? false);
        setDeptAgentIds(dept.agents.map((a) => a.id));
        setDeptModalOpen(true);
    };

    const toggleDeptAgent = (agentId: number) => {
        setDeptAgentIds((prev) =>
            prev.includes(agentId) ? prev.filter((id) => id !== agentId) : [...prev, agentId],
        );
    };

    const renderNoWebsiteState = (tabTitle: string) => (
        <div className="polaris-card flex flex-col items-center justify-center p-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--crm-primary)]/10 text-[var(--crm-primary)]">
                <Globe className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                Register a Website to Configure {tabTitle}
            </h3>
            <p className="mt-1 max-w-md text-xs text-[var(--crm-text-muted)]">
                Each website registered in ModrixCRM gets its own isolated widget appearance,
                greeting messages, business hours, routing rules, and security allowlist.
            </p>
            <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
            >
                <Plus className="h-3.5 w-3.5" />
                Register Your First Website
            </button>
        </div>
    );

    const LauncherPreviewIcon =
        launcherIcon === 'message'
            ? MessageSquare
            : launcherIcon === 'support'
              ? Headphones
              : launcherIcon === 'sparkles'
                ? Sparkles
                : MessageCircle;

    return (
        <AppLayout
            title="Live Chat Settings & Websites"
            subtitle="Manage website widget installations, appearance, business hours, routing, notifications, and privacy"
            headerIcon={<Settings className="h-5 w-5" />}
            headerActions={
                <div className="flex items-center gap-2">
                    {activeWebsite && (
                        <a
                            href={`/livechat/demo?key=${activeWebsite.public_key}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                            Live Test Page
                            <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={() => setWizardOpen(true)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Register Website
                    </button>
                </div>
            }
        >
            <Head title="Live Chat Settings" />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
                {/* Left Settings Sidebar */}
                <div className="space-y-3">
                    <div className="polaris-card p-2.5">
                        <div className="px-2.5 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Chat Settings
                        </div>
                        <div className="space-y-0.5">
                            {SECTIONS.map((s) => {
                                const Icon = s.icon;
                                const isActive = section === s.id;
                                const badgeCount =
                                    s.id === 'websites'
                                        ? websites.length
                                        : s.id === 'routing'
                                          ? departments.length
                                          : s.id === 'notifications' && offlineMessages.length > 0
                                            ? offlineMessages.length
                                            : null;

                                return (
                                    <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => switchSection(s.id)}
                                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                                            isActive
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-sm'
                                                : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2">
                                            <Icon className="h-3.5 w-3.5 shrink-0 opacity-90" />
                                            <span>{s.label}</span>
                                        </span>
                                        {badgeCount !== null && (
                                            <span
                                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                                    isActive
                                                        ? 'bg-white/20 text-white'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                {badgeCount}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Active Website Context Switcher */}
                    <div className="polaris-card space-y-2.5 p-3.5 text-xs">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Active Website
                            </span>
                            {activeWebsite && (
                                <Badge
                                    variant={
                                        activeWebsite.status === 'active' ? 'emerald' : 'neutral'
                                    }
                                >
                                    {activeWebsite.status}
                                </Badge>
                            )}
                        </div>
                        {websites.length > 0 ? (
                            <>
                                <select
                                    value={activeWebsite?.id ?? ''}
                                    onChange={(e) => {
                                        const found = websites.find(
                                            (w) => w.id === Number(e.target.value),
                                        );
                                        if (found) selectWebsite(found);
                                    }}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-xs font-medium"
                                >
                                    {websites.map((w) => (
                                        <option key={w.id} value={w.id}>
                                            {w.name} ({w.domain})
                                        </option>
                                    ))}
                                </select>
                                {activeWebsite && (
                                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-2 text-[11px] text-[var(--crm-text-muted)]">
                                        <div className="truncate font-mono text-[var(--crm-text)]">
                                            Key: {activeWebsite.public_key}
                                        </div>
                                        <div className="mt-0.5">
                                            {activeWebsite.conversations_count ?? 0} chats ·{' '}
                                            {activeWebsite.active_visitors_count ?? 0} live visitors
                                        </div>
                                    </div>
                                )}
                            </>
                        ) : (
                            <p className="text-[11px] text-[var(--crm-text-muted)]">
                                No website registered yet.
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={() => setWizardOpen(true)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Another Website
                        </button>
                    </div>
                </div>

                {/* Right Settings Content */}
                <div className="space-y-4 lg:col-span-3">
                    {/* 1. WEBSITES & INSTALLATION */}
                    {section === 'websites' && (
                        <>
                            {/* Setup Steps Overview */}
                            <div className="polaris-card bg-gradient-to-r from-emerald-50/70 via-[var(--crm-surface)] to-[var(--crm-surface)] p-4 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            Quick Installation Guide
                                        </h3>
                                        <p className="text-[var(--crm-text-muted)]">
                                            Connect any website to ModrixCRM Live Chat in 4 steps —
                                            each website gets an isolated Shadow DOM widget.
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                                        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">
                                            1. Register Domain
                                        </span>
                                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                                            2. Brand Widget
                                        </span>
                                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                                            3. Paste Snippet
                                        </span>
                                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                                            4. Test &amp; Verify
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="polaris-card p-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                        Registered Websites ({websites.length})
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={() => setWizardOpen(true)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1.5 text-xs font-semibold text-white"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        New Website
                                    </button>
                                </div>
                                {websites.length === 0 ? (
                                    <div className="py-8 text-center text-xs text-[var(--crm-text-muted)]">
                                        No websites registered yet. Click{' '}
                                        <strong>Register Website</strong> to generate your first
                                        embeddable widget!
                                    </div>
                                ) : (
                                    <div className="mt-3 space-y-2.5">
                                        {websites.map((w) => (
                                            <div
                                                key={w.id}
                                                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs transition ${
                                                    activeWebsite?.id === w.id
                                                        ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)]/5'
                                                        : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                                                }`}
                                            >
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Globe className="h-4 w-4 text-[var(--crm-accent)]" />
                                                        <span className="text-sm font-semibold text-[var(--crm-text)]">
                                                            {w.name}
                                                        </span>
                                                        <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[11px]">
                                                            {w.domain}
                                                        </code>
                                                        <Badge
                                                            variant={
                                                                w.status === 'active'
                                                                    ? 'emerald'
                                                                    : 'neutral'
                                                            }
                                                        >
                                                            {w.status}
                                                        </Badge>
                                                        <Badge
                                                            variant={
                                                                w.installation_status === 'active'
                                                                    ? 'emerald'
                                                                    : 'amber'
                                                            }
                                                        >
                                                            {w.installation_status === 'active'
                                                                ? 'Installed & Verified'
                                                                : 'Ready to Install'}
                                                        </Badge>
                                                    </div>
                                                    <div className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                                        {w.active_visitors_count ?? 0} active
                                                        visitors · {w.conversations_count ?? 0}{' '}
                                                        conversations · Department:{' '}
                                                        {w.default_department?.name || 'Default'}
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            selectWebsite(w);
                                                            switchSection('appearance');
                                                        }}
                                                        className="rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 font-medium hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        Customize Widget
                                                    </button>
                                                    <Link
                                                        href={`/livechat/knowledge-base?scan_website=${w.id}`}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 font-semibold text-indigo-800 hover:bg-indigo-100"
                                                    >
                                                        <BookOpen className="h-3 w-3" />
                                                        Scan into KB
                                                    </Link>
                                                    <a
                                                        href={`/livechat/demo?key=${w.public_key}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100"
                                                    >
                                                        Live Test Page
                                                        <ExternalLink className="h-3 w-3" />
                                                    </a>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.post(
                                                                `/livechat/settings/websites/${w.id}/verify`,
                                                                {},
                                                                { preserveScroll: true },
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1.5 font-semibold text-white"
                                                    >
                                                        <RefreshCw className="h-3 w-3" />
                                                        Verify Connection
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (
                                                                confirm(
                                                                    `Delete website "${w.name}"?`,
                                                                )
                                                            ) {
                                                                router.delete(
                                                                    `/livechat/settings/websites/${w.id}`,
                                                                    { preserveScroll: true },
                                                                );
                                                            }
                                                        }}
                                                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-rose-600 hover:bg-rose-50"
                                                        title="Delete Website"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {activeWebsite && (
                                <div className="polaris-card p-4 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                        <div>
                                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                                Installation Snippet — {activeWebsite.name}
                                            </h3>
                                            <p className="text-[var(--crm-text-muted)]">
                                                Public Widget Key:{' '}
                                                <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--crm-text)]">
                                                    {activeWebsite.public_key}
                                                </code>{' '}
                                                (safe for browser embed, zero private CRM access)
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={copySnippet}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 font-semibold text-white"
                                        >
                                            {copied ? (
                                                <Check className="h-3.5 w-3.5" />
                                            ) : (
                                                <Copy className="h-3.5 w-3.5" />
                                            )}
                                            {copied ? 'Copied!' : 'Copy Embed Code'}
                                        </button>
                                    </div>

                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        {(
                                            [
                                                ['js', 'JavaScript'],
                                                ['html', 'HTML Website'],
                                                ['wordpress', 'WordPress'],
                                                ['shopify', 'Shopify'],
                                                ['laravel', 'Laravel Blade'],
                                                ['gtm', 'Google Tag Manager'],
                                            ] as const
                                        ).map(([k, lbl]) => (
                                            <button
                                                key={k}
                                                type="button"
                                                onClick={() => setInstallGuide(k)}
                                                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                                                    installGuide === k
                                                        ? 'bg-[var(--crm-primary)] text-white'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                }`}
                                            >
                                                {lbl}
                                            </button>
                                        ))}
                                    </div>

                                    <p className="mt-2.5 text-[var(--crm-text-muted)]">
                                        {installGuide === 'wordpress' &&
                                            'In WordPress Admin → Appearance → Theme File Editor (or WPCode / Insert Headers & Footers plugin), paste the snippet right before </body> in footer.php.'}
                                        {installGuide === 'shopify' &&
                                            'In Shopify Admin → Online Store → Themes → Edit code → layout/theme.liquid, paste right before </body> and click Save.'}
                                        {installGuide === 'laravel' &&
                                            'Paste inside resources/views/layouts/app.blade.php right before the closing </body> tag.'}
                                        {installGuide === 'gtm' &&
                                            'In Google Tag Manager → Tags → New → Custom HTML, paste the snippet below and set Trigger to All Pages.'}
                                        {(installGuide === 'js' || installGuide === 'html') &&
                                            'Paste this snippet right before the closing </body> tag on every page where you want the live chat launcher to appear.'}
                                    </p>

                                    <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11.5px] text-emerald-300">
                                        {embedSnippet}
                                    </pre>
                                </div>
                            )}
                        </>
                    )}

                    {/* 2. GENERAL SETTINGS & AI */}
                    {section === 'general' &&
                        (activeWebsite ? (
                            <form
                                onSubmit={saveWebsiteGeneral}
                                className="polaris-card space-y-4 p-4 text-xs"
                            >
                                <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                                    <div>
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            General Website &amp; AI Assistant Settings
                                        </h3>
                                        <p className="text-[var(--crm-text-muted)]">
                                            Configuring <strong>{activeWebsite.name}</strong> (
                                            {activeWebsite.domain})
                                        </p>
                                    </div>
                                    <Badge
                                        variant={siteStatus === 'active' ? 'emerald' : 'neutral'}
                                    >
                                        {siteStatus === 'active' ? 'Widget Active' : 'Disabled'}
                                    </Badge>
                                </div>

                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Website Name *
                                        </label>
                                        <input
                                            required
                                            value={siteName}
                                            onChange={(e) => setSiteName(e.target.value)}
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Website URL *
                                        </label>
                                        <input
                                            required
                                            value={siteUrl}
                                            onChange={(e) => setSiteUrl(e.target.value)}
                                            placeholder="https://company.com"
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Primary Domain *
                                        </label>
                                        <input
                                            required
                                            value={siteDomain}
                                            onChange={(e) => setSiteDomain(e.target.value)}
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5 font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Widget Internal Label
                                        </label>
                                        <input
                                            value={siteWidgetName}
                                            onChange={(e) => setSiteWidgetName(e.target.value)}
                                            placeholder="Main Storefront Support"
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Widget Status
                                        </label>
                                        <select
                                            value={siteStatus}
                                            onChange={(e) =>
                                                setSiteStatus(
                                                    e.target.value as 'active' | 'disabled',
                                                )
                                            }
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        >
                                            <option value="active">Active (Accepting Chats)</option>
                                            <option value="disabled">
                                                Disabled (Hidden on Website)
                                            </option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Default Support Department
                                        </label>
                                        <select
                                            value={siteDefaultDeptId}
                                            onChange={(e) => setSiteDefaultDeptId(e.target.value)}
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        >
                                            <option value="">Workspace Default Department</option>
                                            {departments.map((d) => (
                                                <option key={d.id} value={d.id}>
                                                    {d.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Assigned Support Team Label
                                        </label>
                                        <input
                                            value={siteAssignedTeam}
                                            onChange={(e) => setSiteAssignedTeam(e.target.value)}
                                            placeholder="Customer Success & Sales"
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Default Language
                                            </label>
                                            <select
                                                value={siteLanguage}
                                                onChange={(e) => setSiteLanguage(e.target.value)}
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2"
                                            >
                                                {LANGUAGES.map(([code, label]) => (
                                                    <option key={code} value={code}>
                                                        {label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Time Zone
                                            </label>
                                            <select
                                                value={siteTimezone}
                                                onChange={(e) => setSiteTimezone(e.target.value)}
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2"
                                            >
                                                {TIMEZONES.map((tz) => (
                                                    <option key={tz} value={tz}>
                                                        {tz}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <label className="mb-1 block font-medium">
                                        Website Description
                                    </label>
                                    <input
                                        value={siteDescription}
                                        onChange={(e) => setSiteDescription(e.target.value)}
                                        placeholder="Brief internal note describing this website property..."
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                    />
                                </div>

                                <div className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 p-3.5">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2 font-semibold text-[var(--crm-text)]">
                                            <Bot className="h-4 w-4 text-[var(--crm-accent)]" />
                                            <span>
                                                AI First-Line Chat Assistant &amp; Satisfaction
                                                Survey
                                            </span>
                                        </div>
                                        <Link
                                            href="/livechat/knowledge-base"
                                            className="text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                                        >
                                            Manage Knowledge Base →
                                        </Link>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                        <label className="flex items-center gap-2 font-medium">
                                            <input
                                                type="checkbox"
                                                checked={siteAiEnabled}
                                                onChange={(e) =>
                                                    setSiteAiEnabled(e.target.checked)
                                                }
                                            />
                                            <span>
                                                Enable AI Assistant with Automatic Human Handover
                                            </span>
                                        </label>
                                        <label className="flex items-center gap-2 font-medium">
                                            <input
                                                type="checkbox"
                                                checked={siteCsat}
                                                onChange={(e) => setSiteCsat(e.target.checked)}
                                            />
                                            <span>
                                                Send 1–5 Star CSAT Rating Prompt on Resolve
                                            </span>
                                        </label>
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            AI Bot Display Name
                                        </label>
                                        <input
                                            value={siteAiBotName}
                                            onChange={(e) => setSiteAiBotName(e.target.value)}
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Custom AI System Instructions &amp; Escalation Tone
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={siteAiPrompt}
                                            onChange={(e) => setSiteAiPrompt(e.target.value)}
                                            placeholder="Optional instructions on tone, product positioning, pricing FAQs, or when to hand over to a human agent..."
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-2.5"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 font-semibold text-white hover:opacity-90"
                                    >
                                        Save General Settings
                                    </button>
                                </div>
                            </form>
                        ) : (
                            renderNoWebsiteState('General Settings')
                        ))}

                    {/* 3. WIDGET APPEARANCE + LIVE PREVIEW */}
                    {section === 'appearance' &&
                        (activeWebsite ? (
                            <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
                                <form
                                    onSubmit={saveWidgetAppearance}
                                    className="polaris-card space-y-4 p-4 text-xs xl:col-span-3"
                                >
                                    <div className="border-b border-[var(--crm-border)] pb-2.5">
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            Widget Branding, Layout &amp; Visitor Experience
                                        </h3>
                                        <p className="text-[var(--crm-text-muted)]">
                                            Isolated inside Shadow DOM so host website CSS is never
                                            affected.
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Primary Brand Color
                                            </label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="color"
                                                    value={primaryColor}
                                                    onChange={(e) =>
                                                        setPrimaryColor(e.target.value)
                                                    }
                                                    className="h-9 w-12 cursor-pointer rounded border border-[var(--crm-border-strong)] p-0.5"
                                                />
                                                <input
                                                    value={primaryColor}
                                                    onChange={(e) =>
                                                        setPrimaryColor(e.target.value)
                                                    }
                                                    className="h-9 flex-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 font-mono"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Header / Accent Secondary Color
                                            </label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="color"
                                                    value={secondaryColor}
                                                    onChange={(e) =>
                                                        setSecondaryColor(e.target.value)
                                                    }
                                                    className="h-9 w-12 cursor-pointer rounded border border-[var(--crm-border-strong)] p-0.5"
                                                />
                                                <input
                                                    value={secondaryColor}
                                                    onChange={(e) =>
                                                        setSecondaryColor(e.target.value)
                                                    }
                                                    className="h-9 flex-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 font-mono"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Widget Header Title
                                            </label>
                                            <input
                                                value={widgetTitle}
                                                onChange={(e) => setWidgetTitle(e.target.value)}
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Launcher Icon
                                            </label>
                                            <select
                                                value={launcherIcon}
                                                onChange={(e) =>
                                                    setLauncherIcon(
                                                        e.target.value as
                                                            | 'chat'
                                                            | 'message'
                                                            | 'support'
                                                            | 'sparkles',
                                                    )
                                                }
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            >
                                                <option value="chat">Chat Bubble</option>
                                                <option value="message">Message Square</option>
                                                <option value="support">Support Headset</option>
                                                <option value="sparkles">AI Sparkles</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Company Logo URL (optional)
                                            </label>
                                            <input
                                                value={logoUrl}
                                                onChange={(e) => setLogoUrl(e.target.value)}
                                                placeholder="https://company.com/logo.png"
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Default Agent Avatar URL (optional)
                                            </label>
                                            <input
                                                value={agentAvatarUrl}
                                                onChange={(e) =>
                                                    setAgentAvatarUrl(e.target.value)
                                                }
                                                placeholder="https://company.com/avatar.png"
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Screen Position
                                            </label>
                                            <select
                                                value={position}
                                                onChange={(e) =>
                                                    setPosition(
                                                        e.target.value as
                                                            | 'bottom_right'
                                                            | 'bottom_left',
                                                    )
                                                }
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            >
                                                <option value="bottom_right">Bottom Right</option>
                                                <option value="bottom_left">Bottom Left</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Font Family
                                            </label>
                                            <select
                                                value={fontFamily}
                                                onChange={(e) => setFontFamily(e.target.value)}
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            >
                                                <option value="Inter, system-ui, sans-serif">
                                                    Inter / System Sans
                                                </option>
                                                <option value="'Plus Jakarta Sans', system-ui, sans-serif">
                                                    Plus Jakarta Sans
                                                </option>
                                                <option value="'Roboto', system-ui, sans-serif">
                                                    Roboto
                                                </option>
                                                <option value="Georgia, serif">
                                                    Editorial Serif
                                                </option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Width (px)
                                            </label>
                                            <input
                                                type="number"
                                                min={300}
                                                max={520}
                                                value={width}
                                                onChange={(e) => setWidth(Number(e.target.value))}
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Height (px)
                                            </label>
                                            <input
                                                type="number"
                                                min={420}
                                                max={780}
                                                value={height}
                                                onChange={(e) => setHeight(Number(e.target.value))}
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Radius (px)
                                            </label>
                                            <input
                                                type="number"
                                                min={0}
                                                max={32}
                                                value={borderRadius}
                                                onChange={(e) =>
                                                    setBorderRadius(Number(e.target.value))
                                                }
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Launcher (px)
                                            </label>
                                            <input
                                                type="number"
                                                min={44}
                                                max={76}
                                                value={launcherSize}
                                                onChange={(e) =>
                                                    setLauncherSize(Number(e.target.value))
                                                }
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--crm-border)] pt-3">
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={showDesktop}
                                                onChange={(e) => setShowDesktop(e.target.checked)}
                                            />
                                            <span>Visible on Desktop</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={showMobile}
                                                onChange={(e) => setShowMobile(e.target.checked)}
                                            />
                                            <span>Visible on Mobile</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={soundEnabled}
                                                onChange={(e) => setSoundEnabled(e.target.checked)}
                                            />
                                            <span>Visitor Sound Chime</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={browserNotifs}
                                                onChange={(e) =>
                                                    setBrowserNotifs(e.target.checked)
                                                }
                                            />
                                            <span>Browser Notifications</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={offlineFormEnabled}
                                                onChange={(e) =>
                                                    setOfflineFormEnabled(e.target.checked)
                                                }
                                            />
                                            <span>Show Offline Contact Form</span>
                                        </label>
                                        <label className="flex items-center gap-2 font-medium">
                                            <input
                                                type="checkbox"
                                                checked={prechatEnabled}
                                                onChange={(e) => {
                                                    setPrechatEnabled(e.target.checked);
                                                    if (e.target.checked) setPreviewTab('prechat');
                                                }}
                                            />
                                            <span>Enable Pre-Chat Form</span>
                                        </label>
                                    </div>

                                    {prechatEnabled && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                            <div className="mb-2 font-semibold text-[var(--crm-text)]">
                                                Pre-Chat Form Fields
                                            </div>
                                            <div className="flex flex-wrap gap-4">
                                                {(
                                                    [
                                                        ['name', 'Visitor Name'],
                                                        ['email', 'Email Address'],
                                                        ['phone', 'Phone Number'],
                                                        ['company', 'Company Name'],
                                                        ['department', 'Department Picker'],
                                                    ] as const
                                                ).map(([fieldKey, fieldLabel]) => (
                                                    <label
                                                        key={fieldKey}
                                                        className="flex items-center gap-1.5"
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={!!prechatFields[fieldKey]}
                                                            onChange={(e) =>
                                                                setPrechatFields((prev) => ({
                                                                    ...prev,
                                                                    [fieldKey]: e.target.checked,
                                                                }))
                                                            }
                                                        />
                                                        <span>{fieldLabel}</span>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex justify-end pt-1">
                                        <button
                                            type="submit"
                                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 font-semibold text-white hover:opacity-90"
                                        >
                                            Save Widget Appearance
                                        </button>
                                    </div>
                                </form>

                                {/* Interactive Live Widget Preview */}
                                <div className="polaris-card flex flex-col justify-between bg-slate-100/80 p-4 xl:col-span-2">
                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-xs font-semibold text-[var(--crm-text)]">
                                            Live Widget Preview
                                        </span>
                                        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                                            {(
                                                [
                                                    ['chat', 'Chat'],
                                                    ['prechat', 'Pre-Chat'],
                                                    ['offline', 'Offline'],
                                                ] as const
                                            ).map(([k, lbl]) => (
                                                <button
                                                    key={k}
                                                    type="button"
                                                    onClick={() => setPreviewTab(k)}
                                                    className={`rounded-md px-2 py-0.5 font-medium ${
                                                        previewTab === k
                                                            ? 'bg-slate-900 text-white'
                                                            : 'text-slate-600'
                                                    }`}
                                                >
                                                    {lbl}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div
                                        style={{ fontFamily }}
                                        className="mx-auto flex w-full max-w-[330px] flex-col items-center"
                                    >
                                        <div
                                            style={{ borderRadius: `${borderRadius}px` }}
                                            className="w-full overflow-hidden border border-slate-200 bg-white shadow-xl"
                                        >
                                            <div
                                                style={{
                                                    background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                                                }}
                                                className="flex items-center gap-2.5 px-4 py-3.5 text-white"
                                            >
                                                {logoUrl ? (
                                                    <img
                                                        src={logoUrl}
                                                        alt=""
                                                        className="h-8 w-8 rounded-full bg-white/20 object-cover"
                                                    />
                                                ) : (
                                                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-xs font-bold">
                                                        {widgetTitle.slice(0, 2).toUpperCase()}
                                                    </div>
                                                )}
                                                <div>
                                                    <div className="text-sm font-bold leading-tight">
                                                        {widgetTitle}
                                                    </div>
                                                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] opacity-90">
                                                        <span
                                                            className={`h-2 w-2 rounded-full ${
                                                                previewTab === 'offline'
                                                                    ? 'bg-amber-300'
                                                                    : 'bg-emerald-300'
                                                            }`}
                                                        />
                                                        {previewTab === 'offline'
                                                            ? 'Currently away — leave a message'
                                                            : 'We reply immediately'}
                                                    </div>
                                                </div>
                                            </div>

                                            {previewTab === 'chat' && (
                                                <>
                                                    <div className="space-y-2.5 bg-slate-50 p-3.5 text-xs">
                                                        <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3 py-2 text-slate-800 shadow-sm">
                                                            {welcomeMsg}
                                                        </div>
                                                        <div
                                                            style={{
                                                                backgroundColor: primaryColor,
                                                            }}
                                                            className="ml-auto max-w-[80%] rounded-2xl rounded-tr-sm px-3 py-2 text-white shadow-sm"
                                                        >
                                                            Hi! Can I schedule a product demo?
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center justify-between border-t border-slate-200 bg-white px-3 py-2.5 text-[11px] text-slate-400">
                                                        <span>Write a message...</span>
                                                        <span
                                                            style={{ color: primaryColor }}
                                                            className="font-semibold"
                                                        >
                                                            Send
                                                        </span>
                                                    </div>
                                                </>
                                            )}

                                            {previewTab === 'prechat' && (
                                                <div className="space-y-2 bg-slate-50 p-3.5 text-xs">
                                                    <p className="text-[11px] text-slate-600">
                                                        Introduce yourself to start chatting:
                                                    </p>
                                                    {prechatFields.name && (
                                                        <input
                                                            readOnly
                                                            placeholder="Your Name *"
                                                            className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px]"
                                                        />
                                                    )}
                                                    {prechatFields.email && (
                                                        <input
                                                            readOnly
                                                            placeholder="Email Address *"
                                                            className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px]"
                                                        />
                                                    )}
                                                    {prechatFields.phone && (
                                                        <input
                                                            readOnly
                                                            placeholder="Phone Number"
                                                            className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px]"
                                                        />
                                                    )}
                                                    <div
                                                        style={{ backgroundColor: primaryColor }}
                                                        className="mt-1 rounded-lg py-2 text-center text-xs font-semibold text-white"
                                                    >
                                                        Start Live Chat →
                                                    </div>
                                                </div>
                                            )}

                                            {previewTab === 'offline' && (
                                                <div className="space-y-2 bg-slate-50 p-3.5 text-xs">
                                                    <p className="text-[11px] text-slate-600">
                                                        {offlineGreeting}
                                                    </p>
                                                    <input
                                                        readOnly
                                                        placeholder="Your Name & Email"
                                                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px]"
                                                    />
                                                    <div className="h-14 w-full rounded-lg border border-slate-200 bg-white p-2 text-[11px] text-slate-400">
                                                        How can we help?
                                                    </div>
                                                    <div
                                                        style={{ backgroundColor: primaryColor }}
                                                        className="rounded-lg py-2 text-center text-xs font-semibold text-white"
                                                    >
                                                        Send Message
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* Floating Launcher Preview */}
                                        <div
                                            className={`mt-3 flex w-full ${
                                                position === 'bottom_left'
                                                    ? 'justify-start'
                                                    : 'justify-end'
                                            }`}
                                        >
                                            <div
                                                style={{
                                                    width: `${launcherSize}px`,
                                                    height: `${launcherSize}px`,
                                                    backgroundColor: primaryColor,
                                                }}
                                                className="flex items-center justify-center rounded-full text-white shadow-lg"
                                            >
                                                <LauncherPreviewIcon className="h-6 w-6" />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            renderNoWebsiteState('Widget Appearance')
                        ))}

                    {/* 4. BUSINESS HOURS */}
                    {section === 'hours' &&
                        (activeWebsite ? (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    router.put(
                                        `/livechat/settings/websites/${activeWebsite.id}/hours`,
                                        {
                                            timezone: hoursTz,
                                            is_enabled: hoursEnabled,
                                            schedule,
                                            holidays,
                                        },
                                        { preserveScroll: true },
                                    );
                                }}
                                className="polaris-card space-y-4 p-4 text-xs"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                    <div>
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            Operating Schedule &amp; Holidays ({activeWebsite.name})
                                        </h3>
                                        <p className="text-[var(--crm-text-muted)]">
                                            Outside operating hours, visitors see your after-hours
                                            greeting and offline inquiry form.
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <select
                                            value={hoursTz}
                                            onChange={(e) => setHoursTz(e.target.value)}
                                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        >
                                            {TIMEZONES.map((tz) => (
                                                <option key={tz} value={tz}>
                                                    {tz}
                                                </option>
                                            ))}
                                        </select>
                                        <label className="flex items-center gap-2 font-semibold">
                                            <input
                                                type="checkbox"
                                                checked={hoursEnabled}
                                                onChange={(e) => setHoursEnabled(e.target.checked)}
                                            />
                                            <span>Enforce Schedule</span>
                                        </label>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    {DAYS.map(([dayKey, dayLabel]) => {
                                        const row = schedule[dayKey] || {
                                            enabled: false,
                                            open: '09:00',
                                            close: '18:00',
                                        };
                                        return (
                                            <div
                                                key={dayKey}
                                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--crm-border)] px-3 py-2"
                                            >
                                                <label className="flex w-36 items-center gap-2 font-medium">
                                                    <input
                                                        type="checkbox"
                                                        checked={row.enabled}
                                                        onChange={(e) =>
                                                            setSchedule((prev) => ({
                                                                ...prev,
                                                                [dayKey]: {
                                                                    ...row,
                                                                    enabled: e.target.checked,
                                                                },
                                                            }))
                                                        }
                                                    />
                                                    <span>{dayLabel}</span>
                                                </label>
                                                {row.enabled ? (
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="time"
                                                            value={row.open}
                                                            onChange={(e) =>
                                                                setSchedule((prev) => ({
                                                                    ...prev,
                                                                    [dayKey]: {
                                                                        ...row,
                                                                        open: e.target.value,
                                                                    },
                                                                }))
                                                            }
                                                            className="rounded border border-[var(--crm-border-strong)] px-2 py-1"
                                                        />
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            to
                                                        </span>
                                                        <input
                                                            type="time"
                                                            value={row.close}
                                                            onChange={(e) =>
                                                                setSchedule((prev) => ({
                                                                    ...prev,
                                                                    [dayKey]: {
                                                                        ...row,
                                                                        close: e.target.value,
                                                                    },
                                                                }))
                                                            }
                                                            className="rounded border border-[var(--crm-border-strong)] px-2 py-1"
                                                        />
                                                    </div>
                                                ) : (
                                                    <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                        Closed / Offline
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Holidays */}
                                <div className="space-y-2 border-t border-[var(--crm-border)] pt-3">
                                    <div className="font-semibold text-[var(--crm-text)]">
                                        Holidays &amp; Scheduled Closures
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <input
                                            type="date"
                                            value={newHolidayDate}
                                            onChange={(e) => setNewHolidayDate(e.target.value)}
                                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                        <input
                                            value={newHolidayName}
                                            onChange={(e) => setNewHolidayName(e.target.value)}
                                            placeholder="Holiday label (e.g. New Year's Day)"
                                            className="h-8 flex-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!newHolidayDate) return;
                                                setHolidays((prev) => [
                                                    ...prev,
                                                    {
                                                        date: newHolidayDate,
                                                        name: newHolidayName || 'Closed Holiday',
                                                    },
                                                ]);
                                                setNewHolidayDate('');
                                                setNewHolidayName('');
                                            }}
                                            className="rounded-lg border border-[var(--crm-border-strong)] px-3 py-1 font-semibold hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            + Add Date
                                        </button>
                                    </div>
                                    {holidays.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {holidays.map((h, idx) => (
                                                <span
                                                    key={`${h.date}-${idx}`}
                                                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[11px]"
                                                >
                                                    <strong>{h.date}</strong> · {h.name}
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setHolidays((prev) =>
                                                                prev.filter((_, i) => i !== idx),
                                                            )
                                                        }
                                                        className="text-rose-600 hover:opacity-75"
                                                    >
                                                        ×
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 font-semibold text-white hover:opacity-90"
                                    >
                                        Save Business Hours
                                    </button>
                                </div>
                            </form>
                        ) : (
                            renderNoWebsiteState('Business Hours')
                        ))}

                    {/* 5. AGENT AVAILABILITY */}
                    {section === 'agents' && (
                        <div className="space-y-4">
                            <form
                                onSubmit={saveAgentPreferences}
                                className="polaris-card space-y-3 p-4 text-xs"
                            >
                                <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                    My Availability &amp; Concurrency Limit
                                </h3>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Current Status
                                        </label>
                                        <select
                                            value={myStatus}
                                            onChange={(e) =>
                                                setMyStatus(
                                                    e.target.value as 'online' | 'away' | 'offline',
                                                )
                                            }
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        >
                                            <option value="online">Online (Receiving Chats)</option>
                                            <option value="away">Away (Pause New Routing)</option>
                                            <option value="offline">Offline</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Max Concurrent Chats
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            max={50}
                                            value={myMaxChats}
                                            onChange={(e) => setMyMaxChats(Number(e.target.value))}
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                    </div>
                                    <div className="flex items-end pb-2">
                                        <label className="flex items-center gap-2 font-medium">
                                            <input
                                                type="checkbox"
                                                checked={myAutoAccept}
                                                onChange={(e) => setMyAutoAccept(e.target.checked)}
                                            />
                                            <span>Auto-Accept Routed Chats</span>
                                        </label>
                                    </div>
                                </div>
                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 font-semibold text-white hover:opacity-90"
                                    >
                                        Update My Availability
                                    </button>
                                </div>
                            </form>

                            <div className="polaris-card p-4 text-xs">
                                <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Workspace Support Team Workload ({agents.length})
                                </h3>
                                <div className="mt-3 divide-y divide-[var(--crm-border)]">
                                    {agents.map((ag) => {
                                        const pct = Math.min(
                                            100,
                                            Math.round(
                                                (ag.active_chats_count /
                                                    Math.max(1, ag.max_concurrent_chats)) *
                                                    100,
                                            ),
                                        );
                                        return (
                                            <div
                                                key={ag.id}
                                                className="flex flex-wrap items-center justify-between gap-3 py-3"
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <div
                                                        style={{
                                                            backgroundColor:
                                                                ag.avatar_color || '#008060',
                                                        }}
                                                        className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white"
                                                    >
                                                        {ag.name.slice(0, 2).toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <div className="font-semibold text-[var(--crm-text)]">
                                                            {ag.name}
                                                            {ag.id === currentUserId && (
                                                                <span className="ml-1.5 text-[11px] font-normal text-[var(--crm-text-muted)]">
                                                                    (you)
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                            {ag.email} ·{' '}
                                                            {ag.auto_accept
                                                                ? 'Auto-accept ON'
                                                                : 'Manual pickup'}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-4">
                                                    <div className="w-36">
                                                        <div className="mb-1 flex justify-between text-[11px]">
                                                            <span>Active Load</span>
                                                            <strong>
                                                                {ag.active_chats_count} /{' '}
                                                                {ag.max_concurrent_chats}
                                                            </strong>
                                                        </div>
                                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                            <div
                                                                className="h-full rounded-full bg-emerald-500"
                                                                style={{ width: `${pct}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                    <Badge
                                                        variant={
                                                            ag.status === 'online'
                                                                ? 'emerald'
                                                                : ag.status === 'away'
                                                                  ? 'amber'
                                                                  : 'neutral'
                                                        }
                                                    >
                                                        {ag.status}
                                                    </Badge>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 6. ROUTING & DEPARTMENTS */}
                    {section === 'routing' && (
                        <div className="space-y-4">
                            {activeWebsite && (
                                <form
                                    onSubmit={saveWebsiteGeneral}
                                    className="polaris-card space-y-3 p-4 text-xs"
                                >
                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                        Default Routing Policy ({activeWebsite.name})
                                    </h3>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Default Department
                                            </label>
                                            <select
                                                value={siteDefaultDeptId}
                                                onChange={(e) =>
                                                    setSiteDefaultDeptId(e.target.value)
                                                }
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            >
                                                <option value="">Workspace Default</option>
                                                {departments.map((d) => (
                                                    <option key={d.id} value={d.id}>
                                                        {d.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-medium">
                                                Assignment Strategy
                                            </label>
                                            <select
                                                value={siteRoutingMode}
                                                onChange={(e) =>
                                                    setSiteRoutingMode(e.target.value)
                                                }
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                            >
                                                <option value="round_robin">Round-Robin</option>
                                                <option value="least_busy">
                                                    Least Busy (Lowest Workload)
                                                </option>
                                                <option value="availability">
                                                    Online Availability First
                                                </option>
                                                <option value="manual">
                                                    Unassigned Queue (Manual Claim)
                                                </option>
                                            </select>
                                        </div>
                                        <div className="flex items-end pb-2">
                                            <label className="flex items-center gap-2 font-medium">
                                                <input
                                                    type="checkbox"
                                                    checked={siteAllowOfflineAssign}
                                                    onChange={(e) =>
                                                        setSiteAllowOfflineAssign(e.target.checked)
                                                    }
                                                />
                                                <span>Assign Even When Agents Offline</span>
                                            </label>
                                        </div>
                                    </div>
                                    <div className="flex justify-end">
                                        <button
                                            type="submit"
                                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 font-semibold text-white hover:opacity-90"
                                        >
                                            Save Website Routing
                                        </button>
                                    </div>
                                </form>
                            )}

                            <div className="polaris-card p-4 text-xs">
                                <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                                    <div>
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            Support Departments ({departments.length})
                                        </h3>
                                        <p className="text-[var(--crm-text-muted)]">
                                            Group agents by Sales, Technical Support, Billing, or
                                            VIP queues.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={openCreateDeptModal}
                                        className="rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 font-semibold text-white"
                                    >
                                        + Add Department
                                    </button>
                                </div>
                                <div className="mt-3 space-y-2">
                                    {departments.map((d) => (
                                        <div
                                            key={d.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] p-3"
                                        >
                                            <div>
                                                <div className="flex items-center gap-2 font-semibold">
                                                    <span>{d.name}</span>
                                                    <Badge variant="indigo">
                                                        {d.routing_mode.replace('_', ' ')}
                                                    </Badge>
                                                    {d.is_default && (
                                                        <Badge variant="emerald">Default</Badge>
                                                    )}
                                                </div>
                                                <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                    {d.description || 'Support routing queue'} ·{' '}
                                                    {d.agents.length} assigned agent
                                                    {d.agents.length === 1 ? '' : 's'}
                                                    {d.agents.length > 0 &&
                                                        ` (${d.agents.map((a) => a.name).join(', ')})`}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditDeptModal(d)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1 font-medium hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Edit2 className="h-3 w-3" />
                                                    Edit
                                                </button>
                                                {!d.is_default && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (
                                                                confirm(
                                                                    `Delete department "${d.name}"?`,
                                                                )
                                                            ) {
                                                                router.delete(
                                                                    `/livechat/settings/departments/${d.id}`,
                                                                    { preserveScroll: true },
                                                                );
                                                            }
                                                        }}
                                                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-rose-600 hover:bg-rose-50"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 7. AUTOMATED MESSAGES */}
                    {section === 'messages' &&
                        (activeWebsite ? (
                            <form
                                onSubmit={saveWidgetAppearance}
                                className="polaris-card space-y-3.5 p-4 text-xs"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                    <div>
                                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                            Automated Greetings &amp; Lifecycle Messages (
                                            {activeWebsite.name})
                                        </h3>
                                        <p className="text-[var(--crm-text-muted)]">
                                            Configure instant visitor greetings, queue updates, and
                                            closing messages.
                                        </p>
                                    </div>
                                    <Link
                                        href="/livechat/automations"
                                        className="rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Trigger Rules &amp; Chatbots →
                                    </Link>
                                </div>
                                <div>
                                    <label className="mb-1 block font-medium">
                                        First-Visit Welcome Message
                                    </label>
                                    <input
                                        value={welcomeMsg}
                                        onChange={(e) => setWelcomeMsg(e.target.value)}
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block font-medium">
                                        Returning Visitor Greeting
                                    </label>
                                    <input
                                        value={returningMsg}
                                        onChange={(e) => setReturningMsg(e.target.value)}
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block font-medium">
                                        Waiting Queue Hold Message
                                    </label>
                                    <input
                                        value={waitingMsg}
                                        onChange={(e) => setWaitingMsg(e.target.value)}
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block font-medium">
                                        After-Hours / Offline Greeting
                                    </label>
                                    <input
                                        value={offlineGreeting}
                                        onChange={(e) => setOfflineGreeting(e.target.value)}
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block font-medium">
                                        Conversation Resolved Closing Message
                                    </label>
                                    <input
                                        value={resolvedMsg}
                                        onChange={(e) => setResolvedMsg(e.target.value)}
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                    />
                                </div>
                                <div className="flex justify-end pt-1">
                                    <button
                                        type="submit"
                                        className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 font-semibold text-white hover:opacity-90"
                                    >
                                        Save Automated Messages
                                    </button>
                                </div>
                            </form>
                        ) : (
                            renderNoWebsiteState('Automated Messages')
                        ))}

                    {/* 8. NOTIFICATIONS & OFFLINE INQUIRIES */}
                    {section === 'notifications' && (
                        <div className="space-y-4">
                            <form
                                onSubmit={saveAgentPreferences}
                                className="polaris-card space-y-3 p-4 text-xs"
                            >
                                <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Agent Alert &amp; Notification Channels
                                </h3>
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                    {(
                                        [
                                            ['in_app', 'In-App Live Toast & Unread Badge'],
                                            ['browser', 'Browser Desktop Push Notifications'],
                                            ['sound', 'Audio Chime on Incoming Visitor Message'],
                                            [
                                                'email',
                                                'Email Alert for Offline & Unanswered Inquiries',
                                            ],
                                        ] as const
                                    ).map(([prefKey, prefLabel]) => (
                                        <label
                                            key={prefKey}
                                            className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] p-2.5 font-medium"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={!!myNotifPrefs[prefKey]}
                                                onChange={(e) =>
                                                    setMyNotifPrefs((prev) => ({
                                                        ...prev,
                                                        [prefKey]: e.target.checked,
                                                    }))
                                                }
                                            />
                                            <span>{prefLabel}</span>
                                        </label>
                                    ))}
                                </div>
                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 font-semibold text-white hover:opacity-90"
                                    >
                                        Save Notification Preferences
                                    </button>
                                </div>
                            </form>

                            <div className="polaris-card p-4 text-xs">
                                <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-2.5">
                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                        Offline Visitor Inquiries ({offlineMessages.length})
                                    </h3>
                                    <Link
                                        href="/livechat/conversations"
                                        className="text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                                    >
                                        Open Live Inbox →
                                    </Link>
                                </div>
                                <div className="mt-2 divide-y divide-[var(--crm-border)]">
                                    {offlineMessages.length === 0 ? (
                                        <p className="py-6 text-center text-[var(--crm-text-muted)]">
                                            No offline form submissions received yet.
                                        </p>
                                    ) : (
                                        offlineMessages.map((om) => (
                                            <div
                                                key={om.id}
                                                className="flex flex-wrap items-start justify-between gap-3 py-3"
                                            >
                                                <div className="space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2 font-semibold text-[var(--crm-text)]">
                                                        <span>{om.name}</span>
                                                        <span className="font-normal text-[var(--crm-text-muted)]">
                                                            ({om.email}
                                                            {om.phone ? ` · ${om.phone}` : ''})
                                                        </span>
                                                        {om.website && (
                                                            <Badge variant="neutral">
                                                                {om.website.name}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-[var(--crm-text-muted)]">
                                                        {om.message}
                                                    </p>
                                                </div>
                                                <Link
                                                    href={
                                                        om.conversation_id
                                                            ? `/livechat/conversations?conversation=${om.conversation_id}`
                                                            : '/livechat/conversations'
                                                    }
                                                    className="rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    Reply in Inbox →
                                                </Link>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 9. SECURITY & PRIVACY */}
                    {section === 'security' &&
                        (activeWebsite ? (
                            <form
                                onSubmit={saveWebsiteGeneral}
                                className="polaris-card space-y-4 p-4 text-xs"
                            >
                                <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                                    <div className="flex items-center gap-2">
                                        <Shield className="h-4 w-4 text-emerald-600" />
                                        <div>
                                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                                Domain Allowlisting, Rate Limiting &amp; GDPR
                                                Privacy
                                            </h3>
                                            <p className="text-[var(--crm-text-muted)]">
                                                Protect <strong>{activeWebsite.name}</strong> from
                                                unauthorized embeds, spam, and unsafe attachments.
                                            </p>
                                        </div>
                                    </div>
                                    <Badge variant={activeWebsite.is_verified ? 'emerald' : 'amber'}>
                                        {activeWebsite.is_verified
                                            ? 'Domain Verified'
                                            : 'Verification Optional'}
                                    </Badge>
                                </div>

                                <div>
                                    <label className="mb-1 block font-medium">
                                        Permitted Host Domains (comma-separated, supports wildcard{' '}
                                        <code>*.example.com</code>)
                                    </label>
                                    <input
                                        value={allowedDomainsText}
                                        onChange={(e) => setAllowedDomainsText(e.target.value)}
                                        placeholder="acme.com, *.acme.com, store.acme.com"
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5 font-mono"
                                    />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                    <div>
                                        <div className="font-semibold text-[var(--crm-text)]">
                                            DNS TXT Ownership Token
                                        </div>
                                        <code className="mt-0.5 block font-mono text-[11px] text-[var(--crm-text-muted)]">
                                            {activeWebsite.verification_token}
                                        </code>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={copyVerificationToken}
                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 font-semibold"
                                        >
                                            {copiedToken ? (
                                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                            ) : (
                                                <Copy className="h-3.5 w-3.5" />
                                            )}
                                            {copiedToken ? 'Copied' : 'Copy TXT'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                router.post(
                                                    `/livechat/settings/websites/${activeWebsite.id}/verify`,
                                                    {},
                                                    { preserveScroll: true },
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1.5 font-semibold text-white"
                                        >
                                            <RefreshCw className="h-3 w-3" />
                                            Verify Domain
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Allowed File Extensions
                                        </label>
                                        <input
                                            value={allowedTypes}
                                            onChange={(e) => setAllowedTypes(e.target.value)}
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5 font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Max Upload Size (KB)
                                        </label>
                                        <input
                                            type="number"
                                            min={256}
                                            max={25600}
                                            value={maxFileKb}
                                            onChange={(e) => setMaxFileKb(Number(e.target.value))}
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Rate Limit (msgs / min)
                                        </label>
                                        <input
                                            type="number"
                                            min={5}
                                            max={200}
                                            value={rateLimit}
                                            onChange={(e) => setRateLimit(Number(e.target.value))}
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-2.5 border-t border-[var(--crm-border)] pt-3 sm:grid-cols-2">
                                    <label className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={siteTrackIp}
                                            onChange={(e) => setSiteTrackIp(e.target.checked)}
                                        />
                                        <span>Record Visitor IP &amp; Approximate Country</span>
                                    </label>
                                    <label className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={siteTrackPages}
                                            onChange={(e) => setSiteTrackPages(e.target.checked)}
                                        />
                                        <span>Track Visitor Page Journey During Session</span>
                                    </label>
                                    <label className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={captchaEnabled}
                                            onChange={(e) => setCaptchaEnabled(e.target.checked)}
                                        />
                                        <span>Enforce Strict Anti-Spam Throttling</span>
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <span className="font-medium">Data Retention (Days):</span>
                                        <input
                                            type="number"
                                            min={7}
                                            max={3650}
                                            value={siteRetention}
                                            onChange={(e) =>
                                                setSiteRetention(Number(e.target.value))
                                            }
                                            className="h-8 w-24 rounded-lg border border-[var(--crm-border-strong)] px-2"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2 border-t border-[var(--crm-border)] pt-3">
                                    <label className="flex items-center gap-2 font-medium">
                                        <input
                                            type="checkbox"
                                            checked={siteConsent}
                                            onChange={(e) => setSiteConsent(e.target.checked)}
                                        />
                                        <span>
                                            Require GDPR / Privacy Consent Checkbox Before Starting
                                            Chat
                                        </span>
                                    </label>
                                    {siteConsent && (
                                        <input
                                            value={siteConsentText}
                                            onChange={(e) => setSiteConsentText(e.target.value)}
                                            placeholder="By starting a chat, you agree to our Privacy Policy."
                                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                        />
                                    )}
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 font-semibold text-white hover:opacity-90"
                                    >
                                        Save Security &amp; Privacy
                                    </button>
                                </div>
                            </form>
                        ) : (
                            renderNoWebsiteState('Security & Privacy')
                        ))}
                </div>
            </div>

            {/* Register Website Modal */}
            <Modal
                open={wizardOpen}
                onClose={() => setWizardOpen(false)}
                title="Register Website & Generate Widget Key"
                maxWidth="md"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        router.post(
                            '/livechat/settings/websites',
                            {
                                name: newSiteName,
                                url: newSiteUrl,
                                domain: newSiteDomain || undefined,
                                default_department_id: newSiteDeptId
                                    ? Number(newSiteDeptId)
                                    : null,
                                primary_color: newSiteColor,
                                welcome_message: newSiteWelcome,
                            },
                            {
                                preserveScroll: true,
                                onSuccess: () => {
                                    setWizardOpen(false);
                                    setNewSiteName('');
                                    setNewSiteUrl('https://');
                                    setNewSiteDomain('');
                                },
                            },
                        );
                    }}
                    className="space-y-3 text-xs"
                >
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block font-medium">Website Name *</label>
                            <input
                                required
                                value={newSiteName}
                                onChange={(e) => setNewSiteName(e.target.value)}
                                placeholder="Acme Storefront"
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Website URL *</label>
                            <input
                                required
                                value={newSiteUrl}
                                onChange={(e) => setNewSiteUrl(e.target.value)}
                                placeholder="https://store.acme.com"
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block font-medium">Default Department</label>
                            <select
                                value={newSiteDeptId}
                                onChange={(e) => setNewSiteDeptId(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            >
                                <option value="">Default Department</option>
                                {departments.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Widget Brand Color</label>
                            <input
                                type="color"
                                value={newSiteColor}
                                onChange={(e) => setNewSiteColor(e.target.value)}
                                className="h-9 w-full cursor-pointer rounded border p-0.5"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">Welcome Message</label>
                        <input
                            value={newSiteWelcome}
                            onChange={(e) => setNewSiteWelcome(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setWizardOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            Create Website &amp; Generate Key
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Create / Edit Department Modal */}
            <Modal
                open={deptModalOpen}
                onClose={() => setDeptModalOpen(false)}
                title={editingDeptId ? 'Edit Support Department' : 'Create Support Department'}
                maxWidth="md"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        const payload = {
                            name: deptName,
                            description: deptDesc,
                            routing_mode: deptRouting,
                            allow_offline_assignment: deptAllowOffline,
                            agent_ids: deptAgentIds,
                        };
                        if (editingDeptId) {
                            router.put(
                                `/livechat/settings/departments/${editingDeptId}`,
                                payload,
                                {
                                    preserveScroll: true,
                                    onSuccess: () => setDeptModalOpen(false),
                                },
                            );
                        } else {
                            router.post('/livechat/settings/departments', payload, {
                                preserveScroll: true,
                                onSuccess: () => setDeptModalOpen(false),
                            });
                        }
                    }}
                    className="space-y-3 text-xs"
                >
                    <div>
                        <label className="mb-1 block font-medium">Department Name *</label>
                        <input
                            required
                            value={deptName}
                            onChange={(e) => setDeptName(e.target.value)}
                            placeholder="Sales, Technical Support, Billing..."
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block font-medium">Routing Mode</label>
                            <select
                                value={deptRouting}
                                onChange={(e) => setDeptRouting(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            >
                                <option value="round_robin">Round-Robin</option>
                                <option value="least_busy">Least Busy (Workload)</option>
                                <option value="availability">Availability-Based</option>
                                <option value="manual">Manual Pickup Only</option>
                            </select>
                        </div>
                        <div className="flex items-end pb-2">
                            <label className="flex items-center gap-2 font-medium">
                                <input
                                    type="checkbox"
                                    checked={deptAllowOffline}
                                    onChange={(e) => setDeptAllowOffline(e.target.checked)}
                                />
                                <span>Allow Offline Assignment</span>
                            </label>
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">Description</label>
                        <input
                            value={deptDesc}
                            onChange={(e) => setDeptDesc(e.target.value)}
                            placeholder="Handles incoming product & pricing inquiries"
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                        />
                    </div>
                    <div>
                        <label className="mb-1.5 block font-medium">
                            Assigned Support Agents ({deptAgentIds.length})
                        </label>
                        <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--crm-border)] p-2.5">
                            {agents.map((ag) => (
                                <label
                                    key={ag.id}
                                    className="flex items-center justify-between rounded px-1.5 py-1 hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <span className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={deptAgentIds.includes(ag.id)}
                                            onChange={() => toggleDeptAgent(ag.id)}
                                        />
                                        <span className="font-medium">{ag.name}</span>
                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                            ({ag.email})
                                        </span>
                                    </span>
                                    <Badge
                                        variant={ag.status === 'online' ? 'emerald' : 'neutral'}
                                    >
                                        {ag.status}
                                    </Badge>
                                </label>
                            ))}
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setDeptModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            {editingDeptId ? 'Update Department' : 'Create Department'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
