import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Briefcase,
    Check,
    CheckCircle2,
    ChevronRight,
    ClipboardList,
    Compass,
    ExternalLink,
    Eye,
    Filter,
    FolderKanban,
    Globe,
    Home,
    Layers,
    LayoutGrid,
    LifeBuoy,
    Lightbulb,
    Lock,
    Receipt,
    Rocket,
    Search,
    SlidersHorizontal,
    Sparkles,
    Users,
} from 'lucide-react';
import { AdminOnlyBadge } from '@/Components/AdminOnly';
import AppLayout from '@/Layouts/AppLayout';
import ModuleGuideModal from '@/Components/Onboarding/ModuleGuideModal';
import { CURRENCY_OPTIONS } from '@/lib/currencies';
import {
    CORE_ESSENTIAL_MODULE_KEYS,
    MODULE_GUIDE_CATALOG,
    MODULE_SUITES,
    ONBOARDING_FOCUS_BUNDLES,
    computeModulesForBundles,
    getModuleCatalogItem,
    type ModuleCatalogItem,
    type ModuleKey,
    type ModuleSuiteId,
} from '@/lib/moduleGuideCatalog';
import type { OrgSettings, PageProps } from '@/types';
import type { ModuleSetupConfig } from '@/types/setup';

interface OnboardingIndexProps {
    setup: ModuleSetupConfig;
    defaults: ModuleSetupConfig;
    orgSettings: OrgSettings;
    planConfig?: {
        name?: string;
        gates?: Record<string, boolean>;
    };
    hiddenModules?: string[];
    initialStep?: number;
    initialModuleGuide?: string;
}

const INDUSTRY_PRESETS = [
    'B2B SaaS & Technology',
    'Agency & Creative Studio',
    'Consulting & Professional Services',
    'Real Estate & Property Management',
    'E-Commerce & Retail',
    'Financial & Legal Services',
    'Construction & Field Operations',
    'Healthcare & Education',
    'General Business',
];

function FeatureToggleRow({
    title,
    description,
    checked,
    onChange,
    disabled = false,
    badge,
}: {
    title: string;
    description: string;
    checked: boolean;
    onChange: (next: boolean) => void;
    disabled?: boolean;
    badge?: string;
}) {
    return (
        <label
            className={`flex items-start justify-between gap-4 rounded-xl border p-3.5 transition ${
                checked
                    ? 'border-[var(--crm-accent)]/40 bg-[var(--crm-surface)] shadow-2xs'
                    : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 hover:bg-[var(--crm-surface)]'
            } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
        >
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                        {title}
                    </span>
                    {badge && (
                        <span className="rounded-md bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--crm-text-muted)]">
                            {badge}
                        </span>
                    )}
                </div>
                <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--crm-text-muted)]">
                    {description}
                </p>
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                disabled={disabled}
                onClick={(e) => {
                    e.preventDefault();
                    if (!disabled) onChange(!checked);
                }}
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    checked
                        ? 'bg-[var(--crm-primary)]'
                        : 'bg-slate-300 dark:bg-slate-600'
                }`}
            >
                <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        checked ? 'translate-x-6' : 'translate-x-1'
                    }`}
                />
            </button>
        </label>
    );
}

export default function OnboardingIndex({
    setup,
    orgSettings,
    planConfig,
    hiddenModules: propHiddenModules = [],
    initialStep = 1,
    initialModuleGuide = '',
}: OnboardingIndexProps) {
    const pageProps = usePage<PageProps>().props;
    const { auth, currentOrg, currentRole } = pageProps;
    const isAdmin = currentRole === 'owner' || currentRole === 'admin';
    const isFirstTimeOnboarding = orgSettings?.onboarding_completed === false;

    const hiddenModules = useMemo(() => {
        const shared = Array.isArray(pageProps.hiddenModules)
            ? (pageProps.hiddenModules as string[])
            : [];
        return Array.from(new Set([...propHiddenModules, ...shared]));
    }, [propHiddenModules, pageProps.hiddenModules]);

    const planGates = useMemo<Record<string, boolean>>(() => {
        if (planConfig?.gates && typeof planConfig.gates === 'object') {
            return planConfig.gates;
        }
        if (pageProps.planGates && typeof pageProps.planGates === 'object') {
            return pageProps.planGates as Record<string, boolean>;
        }
        return {};
    }, [planConfig?.gates, pageProps.planGates]);

    const isModuleLockedByPlan = (mod: ModuleCatalogItem): boolean => {
        if (!mod.planGateKey) return false;
        return (
            Object.prototype.hasOwnProperty.call(planGates, mod.planGateKey) &&
            planGates[mod.planGateKey] === false
        );
    };

    const isModuleAvailable = (mod: ModuleCatalogItem): boolean => {
        return !hiddenModules.includes(mod.key) && !isModuleLockedByPlan(mod);
    };

    const visibleCatalog = useMemo(
        () => MODULE_GUIDE_CATALOG.filter((m) => !hiddenModules.includes(m.key)),
        [hiddenModules],
    );

    const availableCatalog = useMemo(
        () => visibleCatalog.filter((m) => !isModuleLockedByPlan(m)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [visibleCatalog, planGates],
    );

    // Step state (1..4)
    const [step, setStep] = useState<number>(
        initialStep >= 1 && initialStep <= 4 ? initialStep : 1,
    );

    // Display mode: 'tailored' (select only what they need) vs 'all' (display all modules)
    const [displayMode, setDisplayMode] = useState<'tailored' | 'all'>(
        isFirstTimeOnboarding
            ? 'tailored'
            : orgSettings?.onboarding_display_mode === 'tailored'
              ? 'tailored'
              : 'all',
    );

    const [selectedBundles, setSelectedBundles] = useState<string[]>(() => {
        if (
            Array.isArray(orgSettings?.onboarding_focus_areas) &&
            orgSettings.onboarding_focus_areas.length > 0
        ) {
            return orgSettings.onboarding_focus_areas;
        }
        return ['crm_sales', 'billing_finance'];
    });

    // Module enable/disable map
    const [modules, setModules] = useState<Record<string, boolean>>(() => {
        if (isFirstTimeOnboarding) {
            return computeModulesForBundles(
                ['crm_sales', 'billing_finance'],
                isModuleAvailable,
            );
        }
        const initial: Record<string, boolean> = {};
        for (const item of MODULE_GUIDE_CATALOG) {
            initial[item.key] =
                isModuleAvailable(item) && Boolean(setup.modules?.[item.key]);
        }
        return initial;
    });

    // Feature-level configuration state (Step 3)
    const [sections, setSections] = useState<Omit<ModuleSetupConfig, 'modules'>>({
        companies: { ...setup.companies },
        contacts: { ...setup.contacts },
        deals: { ...setup.deals },
        properties: { ...setup.properties },
        sales: { ...setup.sales },
        projects: { ...setup.projects },
        tasks: { ...setup.tasks },
        support: { ...setup.support },
        collaboration: { ...setup.collaboration },
        lead_forms: { ...setup.lead_forms },
        integrations: { ...setup.integrations },
    });

    const [industry, setIndustry] = useState<string>(orgSettings?.industry || '');
    const [currency, setCurrency] = useState<string>(
        orgSettings?.default_currency || setup.sales?.default_currency || 'USD',
    );
    const [taxRate, setTaxRate] = useState<number>(
        Number(orgSettings?.default_tax_rate ?? setup.sales?.default_tax_rate ?? 0),
    );
    const [aiAutoScore, setAiAutoScore] = useState<boolean>(
        Boolean(orgSettings?.ai_auto_score_deals ?? setup.deals?.ai_auto_score_deals ?? true),
    );
    const [aiWeeklyDigest, setAiWeeklyDigest] = useState<boolean>(
        Boolean(orgSettings?.ai_weekly_digest ?? true),
    );

    // Step 2 filters
    const [moduleSearch, setModuleSearch] = useState('');
    const [moduleFilter, setModuleFilter] = useState<
        'all' | 'enabled' | 'disabled' | ModuleSuiteId
    >('all');

    // Step 3 show all feature groups toggle
    const [showAllFeatureGroups, setShowAllFeatureGroups] = useState(false);

    // Step 4 interactive guide explorer state
    const [tourShowDisabled, setTourShowDisabled] = useState(false);
    const [tourSelectedModule, setTourSelectedModule] = useState<ModuleKey>('contacts');

    // Global Module Guide Modal state
    const [guideModalKey, setGuideModalKey] = useState<string | null>(
        initialModuleGuide ? initialModuleGuide : null,
    );
    const [saving, setSaving] = useState(false);

    const enabledCount = useMemo(
        () => availableCatalog.filter((m) => Boolean(modules[m.key])).length,
        [availableCatalog, modules],
    );

    const allAvailableEnabled =
        availableCatalog.length > 0 && enabledCount === availableCatalog.length;

    const handleEnableDisplayAll = () => {
        if (!isAdmin) return;
        const next: Record<string, boolean> = {};
        for (const item of MODULE_GUIDE_CATALOG) {
            next[item.key] = isModuleAvailable(item);
        }
        setDisplayMode('all');
        setModules(next);
    };

    const handleSelectCoreEssentialsOnly = () => {
        if (!isAdmin) return;
        const next: Record<string, boolean> = {};
        for (const item of MODULE_GUIDE_CATALOG) {
            next[item.key] =
                isModuleAvailable(item) &&
                CORE_ESSENTIAL_MODULE_KEYS.includes(item.key);
        }
        setDisplayMode('tailored');
        setSelectedBundles(['crm_sales']);
        setModules(next);
    };

    const handleToggleBundle = (bundleId: string) => {
        if (!isAdmin) return;
        const exists = selectedBundles.includes(bundleId);
        const nextBundles = exists
            ? selectedBundles.filter((id) => id !== bundleId)
            : [...selectedBundles, bundleId];

        setDisplayMode('tailored');
        setSelectedBundles(nextBundles);
        setModules(computeModulesForBundles(nextBundles, isModuleAvailable));

        if (!exists && !industry) {
            const found = ONBOARDING_FOCUS_BUNDLES.find((b) => b.id === bundleId);
            if (found?.recommendedIndustry) {
                setIndustry(found.recommendedIndustry);
            }
        }
    };

    const handleToggleModule = (key: ModuleKey, nextVal?: boolean) => {
        if (!isAdmin) return;
        const item = getModuleCatalogItem(key);
        if (!item || !isModuleAvailable(item)) return;
        const resolved = typeof nextVal === 'boolean' ? nextVal : !modules[key];
        setModules((prev) => {
            const updated = { ...prev, [key]: resolved };
            const totalOn = availableCatalog.filter((m) => Boolean(updated[m.key])).length;
            setDisplayMode(totalOn === availableCatalog.length ? 'all' : 'tailored');
            return updated;
        });
    };

    const handleToggleSuite = (suiteId: ModuleSuiteId, enable: boolean) => {
        if (!isAdmin) return;
        setModules((prev) => {
            const updated = { ...prev };
            for (const item of availableCatalog) {
                if (item.suite === suiteId) {
                    updated[item.key] = enable;
                }
            }
            const totalOn = availableCatalog.filter((m) => Boolean(updated[m.key])).length;
            setDisplayMode(totalOn === availableCatalog.length ? 'all' : 'tailored');
            return updated;
        });
    };

    const handleSaveOnboarding = (redirectTo = '/') => {
        if (!isAdmin) {
            router.visit(redirectTo);
            return;
        }
        setSaving(true);
        router.post(
            '/onboarding',
            {
                modules,
                sections: {
                    ...sections,
                    deals: {
                        ...sections.deals,
                        ai_auto_score_deals: aiAutoScore,
                    },
                    sales: {
                        ...sections.sales,
                        default_currency: currency,
                        default_tax_rate: taxRate,
                    },
                    properties: {
                        ...sections.properties,
                        default_currency: currency,
                    },
                },
                workspace: {
                    industry,
                    default_currency: currency,
                    default_tax_rate: taxRate,
                    ai_auto_score_deals: aiAutoScore,
                    ai_weekly_digest: aiWeeklyDigest,
                    onboarding_focus_areas: selectedBundles,
                    onboarding_display_mode: allAvailableEnabled ? 'all' : displayMode,
                },
                complete: true,
                redirect_to: redirectTo,
            } as unknown as Record<string, never>,
            {
                onFinish: () => setSaving(false),
            },
        );
    };

    // Filtered modules for Step 2
    const filteredStep2Modules = useMemo(() => {
        const q = moduleSearch.trim().toLowerCase();
        return visibleCatalog.filter((m) => {
            if (moduleFilter === 'enabled' && !modules[m.key]) return false;
            if (moduleFilter === 'disabled' && modules[m.key]) return false;
            if (
                moduleFilter !== 'all' &&
                moduleFilter !== 'enabled' &&
                moduleFilter !== 'disabled' &&
                m.suite !== moduleFilter
            ) {
                return false;
            }
            if (!q) return true;
            return (
                m.name.toLowerCase().includes(q) ||
                m.tagline.toLowerCase().includes(q) ||
                m.suiteLabel.toLowerCase().includes(q) ||
                m.bestFor.some((b) => b.toLowerCase().includes(q))
            );
        });
    }, [visibleCatalog, moduleFilter, moduleSearch, modules]);

    // Modules shown in Step 4 interactive guide
    const tourModules = useMemo(() => {
        const list = tourShowDisabled
            ? visibleCatalog
            : visibleCatalog.filter((m) => Boolean(modules[m.key]));
        return list.length > 0 ? list : visibleCatalog;
    }, [visibleCatalog, modules, tourShowDisabled]);

    const activeTourModule: ModuleCatalogItem =
        tourModules.find((m) => m.key === tourSelectedModule) ?? tourModules[0];

    const firstName = auth.user?.name?.split(' ')[0] ?? 'there';

    const STEPS = [
        {
            num: 1,
            title: 'Your Needs or Display All',
            subtitle: 'Pick focus bundles or enable everything',
            icon: Compass,
        },
        {
            num: 2,
            title: 'Enable & Disable Modules',
            subtitle: `${enabledCount} of ${availableCatalog.length} active`,
            icon: Layers,
        },
        {
            num: 3,
            title: 'Features You Need',
            subtitle: 'Tailor rules, billing & portals',
            icon: SlidersHorizontal,
        },
        {
            num: 4,
            title: 'Module Tour & Guide',
            subtitle: 'How each module works + launch',
            icon: BookOpen,
        },
    ];

    const hasCrmGroup =
        showAllFeatureGroups ||
        Boolean(modules.contacts || modules.companies || modules.deals);
    const hasSalesGroup =
        showAllFeatureGroups ||
        Boolean(
            modules.quotes ||
                modules.invoices ||
                modules.products ||
                modules.subscriptions ||
                modules.contracts,
        );
    const hasRealEstateGroup = showAllFeatureGroups || Boolean(modules.properties);
    const hasDeliveryGroup =
        showAllFeatureGroups ||
        Boolean(modules.projects || modules.tasks || modules.client_portals);
    const hasSupportChatGroup =
        showAllFeatureGroups || Boolean(modules.tickets || modules.collaboration);
    const hasWebMarketingAiGroup =
        showAllFeatureGroups ||
        Boolean(
            modules.lead_forms ||
                modules.page_builder ||
                modules.landing_pages ||
                modules.calendar ||
                modules.ai_insights,
        );

    const lifecycleStages: Array<{
        label: string;
        sub: string;
        keys: ModuleKey[];
        icon: React.ComponentType<{ className?: string }>;
    }> = [
        {
            label: '1. Attract & Capture',
            sub: 'Page Builder, Landing Pages & Lead Forms',
            keys: ['page_builder', 'landing_pages', 'lead_forms', 'ads'],
            icon: Globe,
        },
        {
            label: '2. Nurture & Qualify',
            sub: 'Contacts, Leads, Segments & Sequences',
            keys: ['contacts', 'companies', 'segments', 'sequences'],
            icon: Users,
        },
        {
            label: '3. Win Pipeline Deals',
            sub: 'Kanban Deals, Properties & Playbooks',
            keys: ['deals', 'properties', 'playbooks', 'ai_insights'],
            icon: Briefcase,
        },
        {
            label: '4. Quote, Sign & Bill',
            sub: 'Quotes, Contracts, Invoices & Subscriptions',
            keys: ['quotes', 'contracts', 'invoices', 'subscriptions'],
            icon: Receipt,
        },
        {
            label: '5. Deliver & Support',
            sub: 'Projects, Tasks, Client Portals, Tickets & Chat',
            keys: ['projects', 'tasks', 'client_portals', 'tickets', 'collaboration'],
            icon: FolderKanban,
        },
    ];

    return (
        <AppLayout
            title={
                isFirstTimeOnboarding
                    ? `Welcome, ${firstName}! Let's Set Up ${currentOrg?.name ?? 'Your Workspace'}`
                    : 'Workspace Onboarding & Module Guide'
            }
            subtitle="Choose only the modules and features your team needs for a clean, focused workspace — or display all 33 modules at once."
            headerIcon={<Rocket className="h-5 w-5 text-[var(--crm-accent)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setGuideModalKey(activeTourModule?.key ?? 'contacts')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <BookOpen className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        Browse All Module Guides
                    </button>
                    {!isAdmin && <AdminOnlyBadge withChange />}
                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveOnboarding('/')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {saving ? 'Saving...' : isAdmin ? 'Save & Open Dashboard' : 'Open Dashboard'}
                    </button>
                </div>
            }
        >
            <div className="space-y-5">
                {/* Top Summary & Instant Mode Bar */}
                <section className="polaris-card overflow-hidden p-4 sm:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--crm-primary)]/10 px-2.5 py-0.5 text-[11.5px] font-bold text-[var(--crm-primary)] dark:bg-sky-400/15 dark:text-sky-300">
                                    <Sparkles className="h-3.5 w-3.5" />
                                    {enabledCount} of {availableCatalog.length} Modules Enabled
                                </span>
                                <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                    Plan: {planConfig?.name ?? currentOrg?.plan?.toUpperCase() ?? 'PRO'}
                                </span>
                                {allAvailableEnabled ? (
                                    <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                        Displaying All Modules
                                    </span>
                                ) : (
                                    <span className="rounded-full bg-blue-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                                        Tailored Navigation Mode
                                    </span>
                                )}
                            </div>
                            <p className="text-[13px] text-[var(--crm-text-muted)]">
                                Disabled modules stay safely tucked away so your sidebar stays clean—you can re-enable any module anytime without losing data.
                            </p>
                        </div>

                        {isAdmin && (
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleEnableDisplayAll}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition ${
                                        allAvailableEnabled
                                            ? 'bg-emerald-600 text-white shadow-xs'
                                            : 'border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    <LayoutGrid className="h-3.5 w-3.5" />
                                    Display All Modules ({availableCatalog.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setDisplayMode('tailored');
                                        setModules(
                                            computeModulesForBundles(
                                                selectedBundles,
                                                isModuleAvailable,
                                            ),
                                        );
                                    }}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition ${
                                        !allAvailableEnabled &&
                                        enabledCount > CORE_ESSENTIAL_MODULE_KEYS.length
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                            : 'border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    <Filter className="h-3.5 w-3.5" />
                                    Only My Selected Needs
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSelectCoreEssentialsOnly}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    Lean Starter ({CORE_ESSENTIAL_MODULE_KEYS.length})
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Interactive 4-Step Progress Bar */}
                    <div className="mt-5 grid grid-cols-1 gap-2 border-t border-[var(--crm-border)] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                        {STEPS.map((s) => {
                            const Icon = s.icon;
                            const active = step === s.num;
                            const completed = step > s.num;
                            return (
                                <button
                                    key={s.num}
                                    type="button"
                                    onClick={() => setStep(s.num)}
                                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                                        active
                                            ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                            : completed
                                              ? 'border-emerald-500/35 bg-emerald-500/8 text-[var(--crm-text)] hover:bg-emerald-500/12'
                                              : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 text-[var(--crm-text)] hover:bg-[var(--crm-surface)]'
                                    }`}
                                >
                                    <span
                                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold ${
                                            active
                                                ? 'bg-white/20 text-white'
                                                : completed
                                                  ? 'bg-emerald-600 text-white'
                                                  : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)]'
                                        }`}
                                    >
                                        {completed ? (
                                            <Check className="h-4 w-4" />
                                        ) : (
                                            <Icon className="h-4 w-4" />
                                        )}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block truncate text-[12.5px] font-bold">
                                            {s.num}. {s.title}
                                        </span>
                                        <span
                                            className={`block truncate text-[11px] ${
                                                active
                                                    ? 'text-white/80'
                                                    : 'text-[var(--crm-text-muted)]'
                                            }`}
                                        >
                                            {s.subtitle}
                                        </span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* ==================== STEP 1: CHOOSE NEEDS OR DISPLAY ALL ==================== */}
                {step === 1 && (
                    <div className="space-y-5">
                        {/* Mode Choice Cards */}
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setDisplayMode('tailored');
                                    setModules(
                                        computeModulesForBundles(
                                            selectedBundles,
                                            isModuleAvailable,
                                        ),
                                    );
                                }}
                                className={`flex items-start gap-4 rounded-2xl border-2 p-5 text-left transition ${
                                    !allAvailableEnabled
                                        ? 'border-[var(--crm-primary)] bg-[var(--crm-surface)] shadow-sm'
                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)]/75 hover:border-[var(--crm-border-strong)]'
                                }`}
                            >
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400">
                                    <SlidersHorizontal className="h-5 w-5" />
                                </span>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[15px] font-bold text-[var(--crm-text)]">
                                            Enable Only What We Need
                                        </span>
                                        <span className="rounded-full bg-blue-500/12 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:text-blue-300">
                                            Recommended
                                        </span>
                                    </div>
                                    <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--crm-text-muted)]">
                                        Pick your business workflows below and ModrixCRM will turn on only the relevant modules—keeping your left sidebar fast and distraction-free.
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={handleEnableDisplayAll}
                                className={`flex items-start gap-4 rounded-2xl border-2 p-5 text-left transition ${
                                    allAvailableEnabled
                                        ? 'border-emerald-600 bg-[var(--crm-surface)] shadow-sm'
                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)]/75 hover:border-[var(--crm-border-strong)]'
                                }`}
                            >
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                                    <LayoutGrid className="h-5 w-5" />
                                </span>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[15px] font-bold text-[var(--crm-text)]">
                                            Display All Modules ({availableCatalog.length})
                                        </span>
                                        {allAvailableEnabled && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                                <Check className="h-3 w-3" />
                                                Selected
                                            </span>
                                        )}
                                    </div>
                                    <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--crm-text-muted)]">
                                        Want the full all-in-one ERP + CRM experience immediately? Enable every available module across Sales, Real Estate, Projects, Websites, Marketing, Chat & AI.
                                    </p>
                                </div>
                            </button>
                        </div>

                        {/* Business Need Bundles Grid */}
                        <section className="polaris-card p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-[15px] font-bold text-[var(--crm-text)]">
                                        Which workflows does your business need? (Select one or more)
                                    </h2>
                                    <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                                        Click any card to add or remove its modules. You can fine-tune individual modules in the next step.
                                    </p>
                                </div>
                                <span className="text-[12px] font-semibold text-[var(--crm-text-muted)]">
                                    {selectedBundles.length} workflow bundle{selectedBundles.length === 1 ? '' : 's'} selected
                                </span>
                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                                {ONBOARDING_FOCUS_BUNDLES.map((bundle) => {
                                    const Icon = bundle.icon;
                                    const selected =
                                        !allAvailableEnabled &&
                                        selectedBundles.includes(bundle.id);
                                    return (
                                        <div
                                            key={bundle.id}
                                            onClick={() => handleToggleBundle(bundle.id)}
                                            role="button"
                                            tabIndex={0}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    handleToggleBundle(bundle.id);
                                                }
                                            }}
                                            className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 transition ${
                                                selected
                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-surface)] ring-2 ring-[var(--crm-primary)]/15'
                                                    : allAvailableEnabled
                                                      ? 'border-emerald-500/35 bg-emerald-500/5 hover:border-emerald-500/60'
                                                      : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface)]'
                                            }`}
                                        >
                                            <div>
                                                <div className="flex items-start justify-between gap-2">
                                                    <span
                                                        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${bundle.accentClass}`}
                                                    >
                                                        <Icon className="h-5 w-5" />
                                                    </span>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="rounded-md bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--crm-text-muted)]">
                                                            {bundle.badge}
                                                        </span>
                                                        <span
                                                            className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                                                                selected || allAvailableEnabled
                                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-white'
                                                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)]'
                                                            }`}
                                                        >
                                                            {(selected || allAvailableEnabled) && (
                                                                <Check className="h-3 w-3" />
                                                            )}
                                                        </span>
                                                    </div>
                                                </div>

                                                <h3 className="mt-3 text-[14px] font-bold text-[var(--crm-text)]">
                                                    {bundle.title}
                                                </h3>
                                                <p className="mt-1 text-[12px] leading-relaxed text-[var(--crm-text-muted)]">
                                                    {bundle.subtitle}
                                                </p>

                                                <ul className="mt-3 space-y-1">
                                                    {bundle.highlights.map((h) => (
                                                        <li
                                                            key={h}
                                                            className="flex items-center gap-1.5 text-[11.5px] text-[var(--crm-text)]"
                                                        >
                                                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                                            <span>{h}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>

                                            <div className="mt-3.5 flex flex-wrap gap-1 border-t border-[var(--crm-border)] pt-3">
                                                {bundle.modules.slice(0, 6).map((mk) => {
                                                    const m = getModuleCatalogItem(mk);
                                                    if (!m) return null;
                                                    return (
                                                        <span
                                                            key={mk}
                                                            className="rounded-md bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--crm-text-muted)]"
                                                        >
                                                            {m.name}
                                                        </span>
                                                    );
                                                })}
                                                {bundle.modules.length > 6 && (
                                                    <span className="rounded-md bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--crm-text-muted)]">
                                                        +{bundle.modules.length - 6} more
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>

                        {/* Quick Workspace Basics (Industry & Currency) */}
                        <section className="polaris-card p-5">
                            <h3 className="text-[14px] font-bold text-[var(--crm-text)]">
                                Workspace Defaults
                            </h3>
                            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                                        Primary Industry
                                    </label>
                                    <select
                                        value={industry}
                                        onChange={(e) => setIndustry(e.target.value)}
                                        disabled={!isAdmin}
                                        className="mt-1 w-full rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    >
                                        <option value="">Select your industry...</option>
                                        {INDUSTRY_PRESETS.map((ind) => (
                                            <option key={ind} value={ind}>
                                                {ind}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                                        Default Workspace Currency
                                    </label>
                                    <select
                                        value={currency}
                                        onChange={(e) => setCurrency(e.target.value)}
                                        disabled={!isAdmin}
                                        className="mt-1 w-full rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    >
                                        {CURRENCY_OPTIONS.map((c) => (
                                            <option key={c.value} value={c.value}>
                                                {c.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </section>
                    </div>
                )}

                {/* ==================== STEP 2: ENABLE / DISABLE ALL 33 MODULES ==================== */}
                {step === 2 && (
                    <div className="space-y-5">
                        {/* Filter & Search Toolbar */}
                        <section className="polaris-card p-4">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div className="relative flex-1">
                                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                    <input
                                        type="text"
                                        value={moduleSearch}
                                        onChange={(e) => setModuleSearch(e.target.value)}
                                        placeholder="Search all modules by name, use case, or capability..."
                                        className="w-full rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-2 pr-3 pl-9 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    />
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                    {(
                                        [
                                            { id: 'all', label: `All (${visibleCatalog.length})` },
                                            { id: 'enabled', label: `Enabled (${enabledCount})` },
                                            {
                                                id: 'disabled',
                                                label: `Disabled (${visibleCatalog.length - enabledCount})`,
                                            },
                                        ] as const
                                    ).map((tab) => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setModuleFilter(tab.id)}
                                            className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${
                                                moduleFilter === tab.id
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--crm-border)] pt-3">
                                {MODULE_SUITES.map((s) => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        onClick={() =>
                                            setModuleFilter(
                                                moduleFilter === s.id ? 'all' : s.id,
                                            )
                                        }
                                        className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition ${
                                            moduleFilter === s.id
                                                ? 'bg-[var(--crm-accent)] text-white'
                                                : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                        </section>

                        {/* Suite Sections */}
                        {MODULE_SUITES.map((suite) => {
                            const suiteItems = filteredStep2Modules.filter(
                                (m) => m.suite === suite.id,
                            );
                            if (suiteItems.length === 0) return null;

                            const SuiteIcon = suite.icon;
                            const suiteAvailable = availableCatalog.filter(
                                (m) => m.suite === suite.id,
                            );
                            const suiteEnabledCount = suiteAvailable.filter((m) =>
                                Boolean(modules[m.key]),
                            ).length;
                            const allSuiteOn =
                                suiteAvailable.length > 0 &&
                                suiteEnabledCount === suiteAvailable.length;

                            return (
                                <section key={suite.id} className="polaris-card p-5">
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-3.5">
                                        <div className="flex items-center gap-3">
                                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                                <SuiteIcon className="h-4 w-4" />
                                            </span>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="text-[14.5px] font-bold text-[var(--crm-text)]">
                                                        {suite.label}
                                                    </h3>
                                                    <span className="rounded-full bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                                        {suiteEnabledCount}/{suiteAvailable.length} on
                                                    </span>
                                                </div>
                                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                    {suite.description}
                                                </p>
                                            </div>
                                        </div>

                                        {isAdmin && suiteAvailable.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleToggleSuite(suite.id, !allSuiteOn)
                                                }
                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                {allSuiteOn
                                                    ? 'Disable Suite'
                                                    : 'Enable All in Suite'}
                                            </button>
                                        )}
                                    </div>

                                    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                                        {suiteItems.map((mod) => {
                                            const Icon = mod.icon;
                                            const locked = isModuleLockedByPlan(mod);
                                            const enabled = Boolean(modules[mod.key]) && !locked;

                                            return (
                                                <div
                                                    key={mod.key}
                                                    className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                                                        locked
                                                            ? 'border-amber-500/25 bg-amber-500/5 opacity-80'
                                                            : enabled
                                                              ? 'border-[var(--crm-accent)]/40 bg-[var(--crm-surface)] shadow-2xs'
                                                              : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 opacity-85 hover:opacity-100'
                                                    }`}
                                                >
                                                    <div>
                                                        <div className="flex items-start justify-between gap-3">
                                                            <div className="flex items-center gap-2.5">
                                                                <span
                                                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${mod.accentClass}`}
                                                                >
                                                                    <Icon className="h-4 w-4" />
                                                                </span>
                                                                <div>
                                                                    <h4 className="text-[13.5px] font-bold text-[var(--crm-text)]">
                                                                        {mod.name}
                                                                    </h4>
                                                                    <div className="flex flex-wrap items-center gap-1">
                                                                        {mod.coreEssential && (
                                                                            <span className="text-[10.5px] font-semibold text-blue-600 dark:text-blue-400">
                                                                                Core
                                                                            </span>
                                                                        )}
                                                                        {locked && (
                                                                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-600 dark:text-amber-400">
                                                                                <Lock className="h-2.5 w-2.5" />
                                                                                Plan Upgrade
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* Toggle Switch */}
                                                            <button
                                                                type="button"
                                                                role="switch"
                                                                aria-checked={enabled}
                                                                disabled={!isAdmin || locked}
                                                                onClick={() =>
                                                                    handleToggleModule(
                                                                        mod.key,
                                                                        !enabled,
                                                                    )
                                                                }
                                                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                                                                    enabled
                                                                        ? 'bg-[var(--crm-primary)]'
                                                                        : 'bg-slate-300 dark:bg-slate-600'
                                                                } ${!isAdmin || locked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                                                                title={
                                                                    locked
                                                                        ? 'Upgrade workspace plan to enable this module'
                                                                        : enabled
                                                                          ? `Disable ${mod.name}`
                                                                          : `Enable ${mod.name}`
                                                                }
                                                            >
                                                                <span
                                                                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                                                        enabled
                                                                            ? 'translate-x-6'
                                                                            : 'translate-x-1'
                                                                    }`}
                                                                />
                                                            </button>
                                                        </div>

                                                        <p className="mt-2.5 text-[12px] leading-relaxed text-[var(--crm-text-muted)]">
                                                            {mod.tagline}
                                                        </p>
                                                    </div>

                                                    <div className="mt-3.5 flex items-center justify-between border-t border-[var(--crm-border)] pt-2.5">
                                                        <span
                                                            className={`text-[11px] font-semibold ${
                                                                enabled
                                                                    ? 'text-emerald-600 dark:text-emerald-400'
                                                                    : 'text-[var(--crm-text-muted)]'
                                                            }`}
                                                        >
                                                            {locked
                                                                ? 'Locked on current plan'
                                                                : enabled
                                                                  ? 'Shown in workspace'
                                                                  : 'Hidden from menus'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setGuideModalKey(mod.key)
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-semibold text-[var(--crm-accent)] transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <Eye className="h-3.5 w-3.5" />
                                                            Module Guide
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>
                            );
                        })}

                        {filteredStep2Modules.length === 0 && (
                            <div className="polaris-card p-10 text-center">
                                <p className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                    No modules match your current filter.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setModuleSearch('');
                                        setModuleFilter('all');
                                    }}
                                    className="mt-2 text-[12.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                >
                                    Reset module filters
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* ==================== STEP 3: WHICH FEATURES YOU NEED ==================== */}
                {step === 3 && (
                    <div className="space-y-5">
                        <section className="polaris-card flex flex-wrap items-center justify-between gap-3 p-4">
                            <div>
                                <h2 className="text-[15px] font-bold text-[var(--crm-text)]">
                                    Configure the Specific Features You Need
                                </h2>
                                <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                                    Showing feature controls tailored to your {enabledCount} enabled modules. You can refine advanced settings anytime in Module Setup.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAllFeatureGroups((v) => !v)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                {showAllFeatureGroups
                                    ? 'Show Only Enabled Module Features'
                                    : 'Show All Feature Groups'}
                            </button>
                        </section>

                        {/* 1. CRM & Pipeline Features */}
                        {hasCrmGroup && (
                            <section className="polaris-card p-5">
                                <div className="flex items-center gap-2.5 border-b border-[var(--crm-border)] pb-3">
                                    <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    <h3 className="text-[14px] font-bold text-[var(--crm-text)]">
                                        CRM, Lead Qualification & Pipeline Rules
                                    </h3>
                                </div>
                                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <FeatureToggleRow
                                        title="Prevent Duplicate Contact Emails"
                                        description="Block duplicate contacts sharing the same email address inside your workspace."
                                        badge="Contacts"
                                        checked={Boolean(sections.contacts.prevent_duplicate_email)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                contacts: {
                                                    ...prev.contacts,
                                                    prevent_duplicate_email: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Auto-Create Deal When Lead Is Qualified"
                                        description="Automatically open a sales pipeline Deal whenever a lead's status changes to Qualified."
                                        badge="Leads → Deals"
                                        checked={Boolean(
                                            sections.contacts.auto_create_deal_on_qualified,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                contacts: {
                                                    ...prev.contacts,
                                                    auto_create_deal_on_qualified: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="AI Auto-Score Deals"
                                        description="Automatically score win likelihood on pipeline opportunities based on stage, value, and momentum."
                                        badge="AI Pipeline"
                                        checked={aiAutoScore}
                                        disabled={!isAdmin}
                                        onChange={setAiAutoScore}
                                    />
                                    <FeatureToggleRow
                                        title="Require Expected Close Date on Deals"
                                        description="Ensure reps always enter a target close date for accurate monthly revenue forecasting."
                                        badge="Forecasting"
                                        checked={Boolean(
                                            sections.deals.require_expected_close_date,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                deals: {
                                                    ...prev.deals,
                                                    require_expected_close_date: val,
                                                },
                                            }))
                                        }
                                    />
                                </div>
                            </section>
                        )}

                        {/* 2. Sales, Quotes & Billing Features */}
                        {hasSalesGroup && (
                            <section className="polaris-card p-5">
                                <div className="flex items-center gap-2.5 border-b border-[var(--crm-border)] pb-3">
                                    <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    <h3 className="text-[14px] font-bold text-[var(--crm-text)]">
                                        Quotes, Invoicing, Tax & Document Features
                                    </h3>
                                </div>

                                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    <div>
                                        <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                                            Default Currency
                                        </label>
                                        <select
                                            value={currency}
                                            onChange={(e) => setCurrency(e.target.value)}
                                            disabled={!isAdmin}
                                            className="mt-1 w-full rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                                        >
                                            {CURRENCY_OPTIONS.map((c) => (
                                                <option key={c.value} value={c.value}>
                                                    {c.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                                            Default Tax / VAT Rate (%)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            max={100}
                                            step="0.01"
                                            value={taxRate}
                                            disabled={!isAdmin}
                                            onChange={(e) =>
                                                setTaxRate(
                                                    Math.max(0, Number(e.target.value || 0)),
                                                )
                                            }
                                            className="mt-1 w-full rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                                            Invoice Payment Terms (Days)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            max={365}
                                            value={sections.sales.invoice_payment_terms}
                                            disabled={!isAdmin}
                                            onChange={(e) =>
                                                setSections((prev) => ({
                                                    ...prev,
                                                    sales: {
                                                        ...prev.sales,
                                                        invoice_payment_terms: Math.max(
                                                            0,
                                                            Number(e.target.value || 0),
                                                        ),
                                                    },
                                                }))
                                            }
                                            className="mt-1 w-full rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                                        />
                                    </div>
                                </div>

                                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <FeatureToggleRow
                                        title="Auto-Convert Accepted Quotes to Invoices"
                                        description="Generate a draft/open invoice automatically as soon as a client accepts a quote."
                                        badge="Quote-to-Cash"
                                        checked={Boolean(
                                            sections.sales.auto_convert_accepted_quote,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    auto_convert_accepted_quote: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Allow Partial Payments on Invoices"
                                        description="Let clients pay deposits or milestones across multiple installments."
                                        badge="Payments"
                                        checked={Boolean(sections.sales.allow_partial_payments)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    allow_partial_payments: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Lock Paid Invoices from Edits"
                                        description="Enforce accounting immutability once an invoice is marked Paid in full."
                                        badge="Compliance"
                                        checked={Boolean(sections.sales.lock_paid_invoices)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    lock_paid_invoices: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Show Signature & QR Blocks on A4 PDFs"
                                        description="Include authorized signature lines and verification QR codes on printed Quotes & Invoices."
                                        badge="A4 Branding"
                                        checked={Boolean(sections.sales.document_show_signatures)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    document_show_signatures: val,
                                                    document_show_qr_code: val,
                                                },
                                            }))
                                        }
                                    />
                                </div>
                            </section>
                        )}

                        {/* 3. Real Estate & Property Features */}
                        {hasRealEstateGroup && (
                            <section className="polaris-card p-5">
                                <div className="flex items-center gap-2.5 border-b border-[var(--crm-border)] pb-3">
                                    <Home className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                    <h3 className="text-[14px] font-bold text-[var(--crm-text)]">
                                        Real Estate & Property Management Features
                                    </h3>
                                </div>
                                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <FeatureToggleRow
                                        title="Property Sales & Buyer Offers"
                                        description="Enable For-Sale inventory listings, buyer offers, and sale commission tracking."
                                        badge="Sales"
                                        checked={Boolean(
                                            sections.properties.enable_sales ??
                                                sections.properties.enable_for_sale,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                properties: {
                                                    ...prev.properties,
                                                    enable_sales: val,
                                                    enable_for_sale: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Rentals, Leasing & Renewal Reminders"
                                        description="Track For-Rent / Lease agreements, tenant payments, and automated lease expiry alerts."
                                        badge="Leasing"
                                        checked={Boolean(
                                            sections.properties.enable_rentals ??
                                                sections.properties.enable_for_rent,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                properties: {
                                                    ...prev.properties,
                                                    enable_rentals: val,
                                                    enable_for_rent: val,
                                                    enable_leasing: val,
                                                    enable_renewals: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Property Viewings & Maintenance Orders"
                                        description="Schedule prospect property tours and track unit maintenance requests."
                                        badge="Operations"
                                        checked={Boolean(
                                            sections.properties.enable_maintenance ??
                                                sections.properties.enable_viewings_maintenance,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                properties: {
                                                    ...prev.properties,
                                                    enable_maintenance: val,
                                                    enable_viewings_maintenance: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="1-Click Property → Pipeline Deal"
                                        description="Convert any property inquiry or offer into a tracked CRM Deal in one click."
                                        badge="CRM Sync"
                                        checked={Boolean(sections.properties.enable_one_click_deal)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                properties: {
                                                    ...prev.properties,
                                                    enable_one_click_deal: val,
                                                },
                                            }))
                                        }
                                    />
                                </div>
                            </section>
                        )}

                        {/* 4. Projects, Tasks & Client Portal Features */}
                        {hasDeliveryGroup && (
                            <section className="polaris-card p-5">
                                <div className="flex items-center gap-2.5 border-b border-[var(--crm-border)] pb-3">
                                    <FolderKanban className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                                    <h3 className="text-[14px] font-bold text-[var(--crm-text)]">
                                        Projects, Tasks & Client Portal Visibility
                                    </h3>
                                </div>

                                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <FeatureToggleRow
                                        title="Auto-Create Standard Kickoff Milestones"
                                        description="Pre-populate Discovery, Implementation, and Go-Live phases on new projects."
                                        badge="Projects"
                                        checked={Boolean(
                                            sections.projects.auto_create_default_milestones,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    auto_create_default_milestones: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Enable Task Subtasks & Checklists"
                                        description="Allow breaking tasks into granular checklist items and auto-completing milestones."
                                        badge="Tasks"
                                        checked={Boolean(sections.tasks.allow_subtasks)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                tasks: {
                                                    ...prev.tasks,
                                                    allow_subtasks: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Client Portal: Show Project Progress & Files"
                                        description="Let clients view milestones, tasks, and shared deliverables in their portal."
                                        badge="Client Portal"
                                        checked={Boolean(sections.projects.portal_show_milestones)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    portal_show_milestones: val,
                                                    portal_show_tasks: val,
                                                    portal_show_files: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Client Portal: Online Quote Approval & Tickets"
                                        description="Allow clients to accept quotes in 1 click and submit support tickets from their portal."
                                        badge="Self-Service"
                                        checked={Boolean(
                                            sections.projects.portal_allow_quote_acceptance,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    portal_allow_quote_acceptance: val,
                                                    portal_allow_ticket_creation: val,
                                                },
                                            }))
                                        }
                                    />
                                </div>
                            </section>
                        )}

                        {/* 5. Support & Collaboration Features */}
                        {hasSupportChatGroup && (
                            <section className="polaris-card p-5">
                                <div className="flex items-center gap-2.5 border-b border-[var(--crm-border)] pb-3">
                                    <LifeBuoy className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                                    <h3 className="text-[14px] font-bold text-[var(--crm-text)]">
                                        Helpdesk SLAs, Live Chat & Team Messaging
                                    </h3>
                                </div>
                                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <FeatureToggleRow
                                        title="Auto-Assign Priority SLA Timers"
                                        description="Automatically apply Urgent (4h), High (8h), Medium (24h), and Low (48h) SLA targets."
                                        badge="Tickets"
                                        checked={Boolean(sections.support.auto_assign_sla)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                support: {
                                                    ...prev.support,
                                                    auto_assign_sla: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Require Resolution Note When Closing Tickets"
                                        description="Ensure agents record how an issue was solved before marking a ticket Resolved."
                                        badge="Quality"
                                        checked={Boolean(
                                            sections.support.require_resolution_on_resolved,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                support: {
                                                    ...prev.support,
                                                    require_resolution_on_resolved: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Team Private Channels & Direct Messages"
                                        description="Allow team members to create private channels and 1:1 DMs inside Collaboration."
                                        badge="Team Chat"
                                        checked={Boolean(
                                            sections.collaboration.allow_private_channels,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                collaboration: {
                                                    ...prev.collaboration,
                                                    allow_private_channels: val,
                                                    allow_direct_messages: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Chat File Attachments & Message Reactions"
                                        description="Support file uploads, emoji reactions, and pinned announcements in chat."
                                        badge="Collaboration"
                                        checked={Boolean(
                                            sections.collaboration.allow_file_attachments,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                collaboration: {
                                                    ...prev.collaboration,
                                                    allow_file_attachments: val,
                                                    allow_reactions: val,
                                                },
                                            }))
                                        }
                                    />
                                </div>
                            </section>
                        )}

                        {/* 6. Websites, Lead Forms, Email Sync & AI Digest */}
                        {hasWebMarketingAiGroup && (
                            <section className="polaris-card p-5">
                                <div className="flex items-center gap-2.5 border-b border-[var(--crm-border)] pb-3">
                                    <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                    <h3 className="text-[14px] font-bold text-[var(--crm-text)]">
                                        Websites, Lead Capture, Sync & AI Copilot
                                    </h3>
                                </div>
                                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <FeatureToggleRow
                                        title="Auto-Create Deal from Web-to-Lead Forms"
                                        description="Automatically open a Deal in your pipeline whenever a visitor submits a Lead Form."
                                        badge="Lead Forms"
                                        checked={Boolean(sections.lead_forms.default_create_deal)}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                lead_forms: {
                                                    ...prev.lead_forms,
                                                    default_create_deal: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Instant Rep Notification on New Form Lead"
                                        description="Alert the assigned owner immediately when an inbound website lead arrives."
                                        badge="Speed-to-Lead"
                                        checked={Boolean(
                                            sections.lead_forms.default_notify_assignee,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                lead_forms: {
                                                    ...prev.lead_forms,
                                                    default_notify_assignee: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="Auto-Log Synced Emails to Contact Timelines"
                                        description="Automatically match connected Gmail/Outlook conversations to CRM contact records."
                                        badge="Email Sync"
                                        checked={Boolean(
                                            sections.integrations.email_auto_log_to_contacts,
                                        )}
                                        disabled={!isAdmin}
                                        onChange={(val) =>
                                            setSections((prev) => ({
                                                ...prev,
                                                integrations: {
                                                    ...prev.integrations,
                                                    email_auto_log_to_contacts: val,
                                                },
                                            }))
                                        }
                                    />
                                    <FeatureToggleRow
                                        title="AI Weekly Executive Digest"
                                        description="Generate weekly AI pipeline summaries and action highlights for your workspace."
                                        badge="AI Copilot"
                                        checked={aiWeeklyDigest}
                                        disabled={!isAdmin}
                                        onChange={setAiWeeklyDigest}
                                    />
                                </div>
                            </section>
                        )}
                    </div>
                )}

                {/* ==================== STEP 4: INTERACTIVE MODULE SHOWCASE & GUIDE ==================== */}
                {step === 4 && activeTourModule && (
                    <div className="space-y-5">
                        {/* Visual End-to-End Lifecycle Flow */}
                        <section className="polaris-card p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-[15px] font-bold text-[var(--crm-text)]">
                                        How Your Enabled Modules Work Together
                                    </h2>
                                    <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                                        Click any stage or module below to inspect its step-by-step workflow guide before entering your workspace.
                                    </p>
                                </div>
                                <span className="rounded-full bg-emerald-500/12 px-3 py-1 text-[12px] font-bold text-emerald-700 dark:text-emerald-300">
                                    Ready to Launch ({enabledCount} Active Modules)
                                </span>
                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-5">
                                {lifecycleStages.map((stage, idx) => {
                                    const StageIcon = stage.icon;
                                    const activeInStage = stage.keys.filter((k) =>
                                        Boolean(modules[k]),
                                    );
                                    const firstActiveKey =
                                        activeInStage[0] ?? stage.keys[0];

                                    return (
                                        <button
                                            key={stage.label}
                                            type="button"
                                            onClick={() => {
                                                if (!modules[firstActiveKey]) {
                                                    setTourShowDisabled(true);
                                                }
                                                setTourSelectedModule(firstActiveKey);
                                            }}
                                            className={`relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition hover:border-[var(--crm-accent)] ${
                                                activeInStage.length > 0
                                                    ? 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)]'
                                                    : 'border-dashed border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 opacity-70'
                                            }`}
                                        >
                                            <div>
                                                <div className="flex items-center justify-between">
                                                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--crm-primary)]/10 text-[var(--crm-primary)] dark:bg-sky-400/15 dark:text-sky-300">
                                                        <StageIcon className="h-4 w-4" />
                                                    </span>
                                                    {idx < lifecycleStages.length - 1 && (
                                                        <ChevronRight className="hidden h-4 w-4 text-[var(--crm-text-muted)] md:block" />
                                                    )}
                                                </div>
                                                <div className="mt-2.5 text-[12.5px] font-bold text-[var(--crm-text)]">
                                                    {stage.label}
                                                </div>
                                                <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                    {stage.sub}
                                                </p>
                                            </div>
                                            <div className="mt-2.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                                {activeInStage.length} module
                                                {activeInStage.length === 1 ? '' : 's'} enabled
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        {/* Interactive Split Module Guide Explorer */}
                        <section className="polaris-card overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-5 py-3.5">
                                <div className="flex items-center gap-2">
                                    <BookOpen className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <span className="text-[14px] font-bold text-[var(--crm-text)]">
                                        Interactive Module Guide & Quick-Start Walkthrough
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setTourShowDisabled((v) => !v)}
                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    {tourShowDisabled
                                        ? `Showing All ${visibleCatalog.length} Modules`
                                        : `Also Show Disabled Modules (${visibleCatalog.length - enabledCount})`}
                                </button>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-12">
                                {/* Left Module Picker */}
                                <div className="max-h-[540px] space-y-1 overflow-y-auto border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/25 p-3 lg:col-span-4 lg:border-r lg:border-b-0">
                                    {tourModules.map((mod) => {
                                        const Icon = mod.icon;
                                        const selected = mod.key === activeTourModule.key;
                                        const enabled =
                                            Boolean(modules[mod.key]) &&
                                            !isModuleLockedByPlan(mod);
                                        return (
                                            <button
                                                key={mod.key}
                                                type="button"
                                                onClick={() => setTourSelectedModule(mod.key)}
                                                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                                                    selected
                                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                                        : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface)]'
                                                }`}
                                            >
                                                <span className="flex min-w-0 items-center gap-2.5">
                                                    <span
                                                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                                            selected
                                                                ? 'bg-white/20 text-white'
                                                                : mod.accentClass
                                                        }`}
                                                    >
                                                        <Icon className="h-4 w-4" />
                                                    </span>
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-[12.5px] font-semibold">
                                                            {mod.name}
                                                        </span>
                                                        <span
                                                            className={`block truncate text-[11px] ${
                                                                selected
                                                                    ? 'text-white/75'
                                                                    : 'text-[var(--crm-text-muted)]'
                                                            }`}
                                                        >
                                                            {mod.suiteLabel}
                                                        </span>
                                                    </span>
                                                </span>
                                                <span
                                                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                        enabled
                                                            ? selected
                                                                ? 'bg-emerald-400/25 text-white'
                                                                : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                                                            : selected
                                                              ? 'bg-white/15 text-white/80'
                                                              : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                    }`}
                                                >
                                                    {enabled ? 'Enabled' : 'Off'}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Right Module Walkthrough */}
                                <div className="p-5 sm:p-6 lg:col-span-8">
                                    {(() => {
                                        const ActiveIcon = activeTourModule.icon;
                                        const locked = isModuleLockedByPlan(activeTourModule);
                                        const isOn =
                                            Boolean(modules[activeTourModule.key]) && !locked;

                                        return (
                                            <div>
                                                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--crm-border)] pb-4">
                                                    <div className="flex items-start gap-3.5">
                                                        <span
                                                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${activeTourModule.accentClass}`}
                                                        >
                                                            <ActiveIcon className="h-6 w-6" />
                                                        </span>
                                                        <div>
                                                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                                {activeTourModule.suiteLabel}
                                                            </span>
                                                            <h3 className="text-lg font-bold text-[var(--crm-text)]">
                                                                {activeTourModule.name}
                                                            </h3>
                                                            <p className="text-[13px] text-[var(--crm-text-muted)]">
                                                                {activeTourModule.tagline}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {isAdmin && !locked && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleToggleModule(
                                                                        activeTourModule.key,
                                                                        !isOn,
                                                                    )
                                                                }
                                                                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold transition ${
                                                                    isOn
                                                                        ? 'border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                                                        : 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                                }`}
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                                {isOn
                                                                    ? 'Enabled'
                                                                    : 'Enable Module'}
                                                            </button>
                                                        )}
                                                        {isOn && (
                                                            <button
                                                                type="button"
                                                                disabled={saving}
                                                                onClick={() =>
                                                                    handleSaveOnboarding(
                                                                        activeTourModule.href,
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                Save & Go to {activeTourModule.name}
                                                                <ExternalLink className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                <p className="mt-4 text-[13px] leading-relaxed text-[var(--crm-text)]">
                                                    {activeTourModule.overview}
                                                </p>

                                                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                    {activeTourModule.keyFeatures.map((feat) => (
                                                        <div
                                                            key={feat}
                                                            className="flex items-start gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3"
                                                        >
                                                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                                            <span className="text-[12px] text-[var(--crm-text)]">
                                                                {feat}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>

                                                <div className="mt-5">
                                                    <div className="text-[12.5px] font-bold text-[var(--crm-text)]">
                                                        How to Get Started in 3 Steps
                                                    </div>
                                                    <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-3">
                                                        {activeTourModule.howItWorks.map(
                                                            (hw, i) => (
                                                                <div
                                                                    key={hw.title}
                                                                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5"
                                                                >
                                                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--crm-primary)] text-[11px] font-bold text-[var(--crm-primary-fg)]">
                                                                        {i + 1}
                                                                    </span>
                                                                    <div className="mt-2 text-[12.5px] font-bold text-[var(--crm-text)]">
                                                                        {hw.title}
                                                                    </div>
                                                                    <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--crm-text-muted)]">
                                                                        {hw.detail}
                                                                    </p>
                                                                </div>
                                                            ),
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/8 p-3">
                                                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                                                    <p className="text-[12px] text-[var(--crm-text)]">
                                                        <span className="font-bold">
                                                            Pro Tip:{' '}
                                                        </span>
                                                        {activeTourModule.proTip}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>
                        </section>
                    </div>
                )}

                {/* Sticky / Bottom Wizard Navigation Bar */}
                <section className="polaris-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="flex items-center gap-2">
                        {step > 1 ? (
                            <button
                                type="button"
                                onClick={() => setStep((s) => Math.max(1, s - 1))}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                Previous Step
                            </button>
                        ) : (
                            <Link
                                href="/setup"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--crm-text-muted)] transition hover:text-[var(--crm-text)]"
                            >
                                <ClipboardList className="h-3.5 w-3.5" />
                                Advanced Module Setup
                            </Link>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {isAdmin && !allAvailableEnabled && (
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => {
                                    const allOn: Record<string, boolean> = {};
                                    for (const item of MODULE_GUIDE_CATALOG) {
                                        allOn[item.key] = isModuleAvailable(item);
                                    }
                                    setDisplayMode('all');
                                    setModules(allOn);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <LayoutGrid className="h-3.5 w-3.5 text-emerald-600" />
                                Enable & Display All ({availableCatalog.length})
                            </button>
                        )}

                        {step < 4 ? (
                            <button
                                type="button"
                                onClick={() => setStep((s) => Math.min(4, s + 1))}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--crm-primary)] px-5 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] shadow-xs transition hover:opacity-90"
                            >
                                Continue to {STEPS[step].title}
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        ) : (
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleSaveOnboarding('/')}
                                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-[13.5px] font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                                <Rocket className="h-4 w-4" />
                                {saving
                                    ? 'Applying Workspace Setup...'
                                    : `Finish Onboarding & Launch Workspace (${enabledCount} Modules)`}
                            </button>
                        )}
                    </div>
                </section>
            </div>

            {/* Full Interactive Module Guide Modal */}
            <ModuleGuideModal
                show={Boolean(guideModalKey)}
                onClose={() => setGuideModalKey(null)}
                initialModuleKey={guideModalKey}
                enabledModules={modules}
                onToggleModule={handleToggleModule}
                canToggle={isAdmin}
                planGates={planGates}
                hiddenModules={hiddenModules}
            />
        </AppLayout>
    );
}
