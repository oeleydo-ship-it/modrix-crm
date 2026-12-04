import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    BarChart3,
    BookOpen,
    Briefcase,
    Building2,
    CalendarDays,
    CheckCircle2,
    CheckSquare,
    ChevronDown,
    ChevronsLeft,
    ChevronsRight,
    ClipboardList,
    FileMinus,
    FileSignature,
    FileText,
    Filter,
    FolderKanban,
    FolderOpen,
    Globe,
    Home,
    LifeBuoy,
    LogOut,
    Mail,
    Megaphone,
    Menu,
    MousePointerClick,
    Package,
    Palette,
    Plus,
    Receipt,
    Repeat,
    Search,
    Send,
    Settings,
    Shield,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Target,
    Upload,
    UserPlus,
    Users,
    Wallet,
    X,
    Zap,
} from 'lucide-react';
import AiCopilotDrawer from '@/Components/AiCopilotDrawer';
import { PlanBadge, RoleBadge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import NotificationBell from '@/Components/NotificationBell';
import ThemeCustomizerModal from '@/Components/ThemeCustomizerModal';
import {
    DEFAULT_ADMIN_THEME,
    applyAdminTheme,
    getLocalPreviewTheme,
    normalizeTheme,
    setLocalPreviewTheme,
} from '@/lib/themes';
import type {
    AdminTheme,
    Company,
    Contact,
    Deal,
    PageProps,
    Project,
    Task,
} from '@/types';

export interface CopilotContext {
    type: 'contact' | 'deal' | 'project';
    id: number;
    label: string;
}

export function openAiCopilot(context?: CopilotContext | null) {
    window.dispatchEvent(
        new CustomEvent('modrix:open-copilot', { detail: context ?? null }),
    );
}

interface SearchResults {
    companies: Company[];
    leads?: Array<{ id: number; name: string; email?: string | null; company_name?: string | null; role_title?: string | null; lead_status?: string | null }>;
    contacts: Contact[];
    deals: Deal[];
    products?: Array<{ id: number; name: string; sku?: string | null; unit_price?: number; currency?: string; category?: string | null }>;
    quotes?: Array<{ id: number; number: string; company?: { id: number; name: string } | null; total?: number; status?: string }>;
    invoices?: Array<{ id: number; number: string; company?: { id: number; name: string } | null; total?: number; status?: string }>;
    contracts?: Array<{ id: number; number: string; title: string; status?: string; value?: number }>;
    projects: Project[];
    tasks: Task[];
    tickets?: Array<{ id: number; number: string; subject: string; status?: string; priority?: string }>;
    campaigns?: Array<{ id: number; name: string; subject: string; status?: string }>;
}

export interface AppLayoutProps {
    title?: string;
    subtitle?: string;
    headerIcon?: React.ReactNode;
    headerActions?: React.ReactNode;
    copilotContext?: CopilotContext | null;
    children: React.ReactNode;
}

interface NavItem {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    exact?: boolean;
    moduleKey?: string;
}

interface NavGroup {
    label?: string;
    items: NavItem[];
}

const navGroups: NavGroup[] = [
    {
        items: [
            { label: 'Home', href: '/', icon: Home, exact: true },
            { label: 'Leads', href: '/leads', icon: UserPlus, moduleKey: 'contacts' },
            { label: 'Contacts', href: '/contacts', icon: Users, moduleKey: 'contacts' },
            { label: 'Companies', href: '/companies', icon: Building2, moduleKey: 'companies' },
            { label: 'Deals', href: '/deals', icon: Briefcase, moduleKey: 'deals' },
        ],
    },
    {
        label: 'Sales & Billing',
        items: [
            { label: 'Products', href: '/products', icon: Package, moduleKey: 'products' },
            { label: 'Quotes', href: '/quotes', icon: FileText, moduleKey: 'quotes' },
            { label: 'Invoices', href: '/invoices', icon: Receipt, moduleKey: 'invoices' },
            { label: 'Credit Notes', href: '/credit-notes', icon: FileMinus, moduleKey: 'credit_notes' },
            { label: 'Expenses', href: '/expenses', icon: Wallet, moduleKey: 'expenses' },
            { label: 'Subscriptions', href: '/subscriptions', icon: Repeat, moduleKey: 'subscriptions' },
            { label: 'Contracts', href: '/contracts', icon: FileSignature, moduleKey: 'contracts' },
            { label: 'Goals', href: '/goals', icon: Target, moduleKey: 'goals' },
        ],
    },
    {
        label: 'Delivery',
        items: [
            { label: 'Projects', href: '/projects', icon: FolderKanban, moduleKey: 'projects' },
            { label: 'My Tasks', href: '/tasks', icon: CheckSquare, moduleKey: 'tasks' },
            { label: 'Media Library', href: '/media', icon: FolderOpen, moduleKey: 'media' },
            { label: 'Calendar', href: '/calendar', icon: CalendarDays, moduleKey: 'calendar' },
            { label: 'Tickets', href: '/tickets', icon: LifeBuoy, moduleKey: 'tickets' },
            { label: 'Client Portals', href: '/client-portals', icon: Globe, moduleKey: 'client_portals' },
        ],
    },
    {
        label: 'Marketing',
        items: [
            { label: 'Automations', href: '/automations', icon: Zap, moduleKey: 'automations' },
            { label: 'Lead Forms', href: '/lead-forms', icon: ClipboardList, moduleKey: 'lead_forms' },
            { label: 'Email Marketing', href: '/email-marketing', icon: Megaphone, moduleKey: 'email_marketing' },
            { label: 'Ads Manager', href: '/ads', icon: MousePointerClick, moduleKey: 'ads' },
            { label: 'Sequences', href: '/sequences', icon: Send, moduleKey: 'sequences' },
            { label: 'Segments', href: '/segments', icon: Filter, moduleKey: 'segments' },
            { label: 'Templates', href: '/email-templates', icon: Mail, moduleKey: 'email_templates' },
        ],
    },
    {
        label: 'Analytics & Tools',
        items: [
            { label: 'Reports', href: '/reports', icon: BarChart3, moduleKey: 'reports' },
            { label: 'Import', href: '/import', icon: Upload, moduleKey: 'import' },
            { label: 'Playbooks', href: '/playbooks', icon: BookOpen, moduleKey: 'playbooks' },
            { label: 'AI Insights', href: '/ai/insights', icon: Sparkles, moduleKey: 'ai_insights' },
            { label: 'Custom Fields', href: '/custom-fields', icon: SlidersHorizontal, moduleKey: 'custom_fields' },
        ],
    },
];

export default function AppLayout({
    title,
    subtitle,
    headerIcon,
    headerActions,
    copilotContext = null,
    children,
}: AppLayoutProps) {
    const {
        auth,
        currentOrg,
        organizations = [],
        currentRole,
        adminTheme,
        moduleSetup,
        aiQuota,
        platformBranding,
        flash,
    } = usePage<PageProps>().props;
    const currentUrl = usePage().url;

    const visibleNavGroups = useMemo(() => {
        const enabledMap = moduleSetup?.modules ?? {};
        return navGroups
            .map((g) => ({
                ...g,
                items: g.items.filter(
                    (it) => !it.moduleKey || enabledMap[it.moduleKey] !== false,
                ),
            }))
            .filter((g) => g.items.length > 0);
    }, [moduleSetup?.modules]);

    const isSetupOrSettings =
        currentUrl.startsWith('/setup') ||
        currentUrl.startsWith('/settings') ||
        currentUrl.startsWith('/roles');
    const [sidebarCollapsed, setSidebarCollapsed] = useState(isSetupOrSettings);

    useEffect(() => {
        setSidebarCollapsed(
            currentUrl.startsWith('/setup') ||
                currentUrl.startsWith('/settings') ||
                currentUrl.startsWith('/roles'),
        );
    }, [currentUrl]);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [createOrgOpen, setCreateOrgOpen] = useState(false);
    const [themeModalOpen, setThemeModalOpen] = useState(false);
    const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
    const [hoveredTooltip, setHoveredTooltip] = useState<{
        label: string;
        top: number;
    } | null>(null);

    const tooltipHandlers = (label: string, isCollapsed: boolean) =>
        isCollapsed
            ? {
                  onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredTooltip({
                          label,
                          top: rect.top + rect.height / 2,
                      });
                  },
                  onMouseLeave: () => setHoveredTooltip(null),
              }
            : {};

    // Theme synchronization (workspace saved theme + optional local preview override)
    const savedTheme = useMemo(
        () => normalizeTheme(adminTheme ?? DEFAULT_ADMIN_THEME),
        [adminTheme],
    );
    const [previewTheme, setPreviewTheme] = useState<AdminTheme | null>(() =>
        getLocalPreviewTheme(currentOrg?.id),
    );

    useEffect(() => {
        const local = getLocalPreviewTheme(currentOrg?.id);
        setPreviewTheme(local);
        applyAdminTheme(local ?? savedTheme);
    }, [currentOrg?.id, savedTheme]);

    const activeTheme = previewTheme ?? savedTheme;
    const canManageWorkspace = currentRole === 'owner' || currentRole === 'admin';

    const handlePreviewThemeChange = (nextTheme: AdminTheme) => {
        setPreviewTheme(nextTheme);
        applyAdminTheme(nextTheme);
    };

    const handleResetThemePreview = () => {
        setLocalPreviewTheme(null, currentOrg?.id);
        setPreviewTheme(null);
        applyAdminTheme(savedTheme);
    };

    // AI Copilot Drawer
    const [copilotOpen, setCopilotOpen] = useState(false);
    const [activeCopilotContext, setActiveCopilotContext] =
        useState<CopilotContext | null>(copilotContext);

    useEffect(() => {
        setActiveCopilotContext(copilotContext);
    }, [copilotContext]);

    useEffect(() => {
        const handler = (e: Event) => {
            const custom = e as CustomEvent<CopilotContext | null>;
            if (custom.detail !== undefined) {
                setActiveCopilotContext(custom.detail);
            }
            setCopilotOpen(true);
        };
        window.addEventListener('modrix:open-copilot', handler);
        return () => window.removeEventListener('modrix:open-copilot', handler);
    }, []);

    // Flash banner
    const [dismissedFlash, setDismissedFlash] = useState<string | null>(null);
    const flashMessage = flash?.success || flash?.error || null;
    const flashType = flash?.error ? 'error' : 'success';

    useEffect(() => {
        setDismissedFlash(null);
        if (!flashMessage) return;
        const timer = setTimeout(() => {
            setDismissedFlash(flashMessage);
        }, 5000);
        return () => clearTimeout(timer);
    }, [flashMessage]);

    // Command Search (Ctrl+K / Cmd+K)
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchLoading, setSearchLoading] = useState(false);
    const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setSearchOpen((prev) => !prev);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    useEffect(() => {
        if (searchOpen) {
            setTimeout(() => searchInputRef.current?.focus(), 40);
        } else {
            setSearchQuery('');
            setSearchResults(null);
        }
    }, [searchOpen]);

    useEffect(() => {
        if (!searchOpen) return;
        const trimmed = searchQuery.trim();
        if (!trimmed) {
            setSearchResults(null);
            setSearchLoading(false);
            return;
        }

        const controller = new AbortController();
        setSearchLoading(true);
        const timeout = setTimeout(async () => {
            try {
                const res = await axios.get<SearchResults>('/search', {
                    params: { q: trimmed },
                    signal: controller.signal,
                });
                setSearchResults(res.data);
            } catch (err) {
                if (!controller.signal.aborted) {
                    setSearchResults({
                        companies: [],
                        leads: [],
                        contacts: [],
                        deals: [],
                        products: [],
                        quotes: [],
                        invoices: [],
                        contracts: [],
                        projects: [],
                        tasks: [],
                        tickets: [],
                        campaigns: [],
                    });
                }
            } finally {
                setSearchLoading(false);
            }
        }, 200);

        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [searchQuery, searchOpen]);

    // Dropdown outside-click closing
    const orgMenuRef = useRef<HTMLDivElement>(null);
    const mobileOrgMenuRef = useRef<HTMLDivElement>(null);
    const userMenuRef = useRef<HTMLDivElement>(null);
    const mobileUserMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClick = (e: MouseEvent) => {
            const target = e.target as Node;
            const insideDesktopOrg = orgMenuRef.current?.contains(target);
            const insideMobileOrg = mobileOrgMenuRef.current?.contains(target);
            if (!insideDesktopOrg && !insideMobileOrg) {
                setOrgDropdownOpen(false);
            }
            const insideDesktopUser = userMenuRef.current?.contains(target);
            const insideMobileUser = mobileUserMenuRef.current?.contains(target);
            if (!insideDesktopUser && !insideMobileUser) {
                setUserMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    // Create Organization form
    const orgForm = useForm({
        name: '',
    });

    const handleCreateOrg = (e: React.FormEvent) => {
        e.preventDefault();
        orgForm.post('/organizations', {
            onSuccess: () => {
                orgForm.reset();
                setCreateOrgOpen(false);
            },
        });
    };

    const handleSwitchOrg = (orgId: number) => {
        setOrgDropdownOpen(false);
        if (orgId === currentOrg?.id) return;
        router.post('/organizations/switch', { org_id: orgId });
    };

    const handleLogout = () => {
        setUserMenuOpen(false);
        router.post('/logout');
    };

    const isActiveRoute = useCallback(
        (href: string, exact?: boolean) => {
            const path = currentUrl.split('?')[0] || '/';
            if (exact) return path === href;
            return path === href || path.startsWith(`${href}/`);
        },
        [currentUrl],
    );

    const navigateSearch = (href: string) => {
        setSearchOpen(false);
        router.visit(href);
    };

    const matchedNavPages = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return [];
        const allItems: NavItem[] = [
            ...visibleNavGroups.flatMap((g) => g.items),
            { label: 'Module Setup', href: '/setup', icon: Settings },
            { label: 'Workspace Settings', href: '/settings', icon: Settings },
        ];
        const seen = new Set<string>();
        return allItems
            .filter((item) => {
                if (seen.has(item.href)) return false;
                seen.add(item.href);
                return (
                    item.label.toLowerCase().includes(q) ||
                    item.href.toLowerCase().includes(q)
                );
            })
            .slice(0, 6);
    }, [searchQuery, visibleNavGroups]);

    const totalSearchHits =
        matchedNavPages.length +
        (searchResults
            ? searchResults.companies.length +
              (searchResults.leads?.length ?? 0) +
              searchResults.contacts.length +
              searchResults.deals.length +
              (searchResults.products?.length ?? 0) +
              (searchResults.quotes?.length ?? 0) +
              (searchResults.invoices?.length ?? 0) +
              (searchResults.contracts?.length ?? 0) +
              searchResults.projects.length +
              searchResults.tasks.length +
              (searchResults.tickets?.length ?? 0) +
              (searchResults.campaigns?.length ?? 0)
            : 0);

    const userInitials = (auth.user?.name ?? 'U')
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    const renderUserDropdown = (placement: 'up-left' | 'down-right') => {
        if (!userMenuOpen) return null;
        const pos =
            placement === 'up-left'
                ? 'bottom-full left-0 mb-2'
                : 'right-0 top-full mt-2';

        return (
            <div
                className={`absolute z-50 w-60 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2 text-[var(--crm-text)] shadow-xl ${pos}`}
            >
                <div className="border-b border-[var(--crm-border)] px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold text-[var(--crm-text)]">
                            {auth.user?.name}
                        </span>
                        <RoleBadge role={currentRole} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--crm-text-muted)]">
                        {auth.user?.email}
                    </p>
                </div>
                <div className="mt-1.5 space-y-0.5">
                    {auth.user?.is_superadmin && (
                        <Link
                            href="/superadmin"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-amber-700 transition hover:bg-[#FFF1D0] dark:text-amber-300 dark:hover:bg-amber-500/10"
                        >
                            <span className="flex items-center gap-2">
                                <Shield className="h-3.5 w-3.5" />
                                Super Admin
                            </span>
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px]">
                                Console
                            </span>
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            setUserMenuOpen(false);
                            setThemeModalOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Palette className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Customize Theme
                    </button>
                    <Link
                        href="/setup"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Module Setup
                    </Link>
                    <Link
                        href="/settings"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Settings className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Workspace Settings
                    </Link>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#8E1F0B] transition hover:bg-[#FEE8EB] dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                    </button>
                </div>
            </div>
        );
    };

    const renderSidebarContent = (isMobile = false) => {
        const collapsed = !isMobile && sidebarCollapsed;
        const settingsActive = isActiveRoute('/settings');
        const setupActive = isActiveRoute('/setup');

        return (
            <div className="crm-sidebar flex h-full flex-col bg-[var(--crm-sidebar-bg)] text-[var(--crm-sidebar-text)]">
                {/* Brand Row */}
                <div className="flex h-11 shrink-0 items-center justify-between px-3">
                    <Link
                        href="/"
                        onClick={() => isMobile && setMobileMenuOpen(false)}
                        className={`flex items-center gap-2.5 overflow-hidden px-1 ${
                            collapsed ? 'mx-auto' : ''
                        }`}
                    >
                        {currentOrg?.logo_url ||
                        platformBranding?.dark_logo_url ||
                        platformBranding?.logo_url ? (
                            <img
                                src={
                                    (currentOrg?.logo_url ||
                                        platformBranding?.dark_logo_url ||
                                        platformBranding?.logo_url) as string
                                }
                                alt={
                                    currentOrg?.name ||
                                    platformBranding?.app_name ||
                                    'ModrixCRM'
                                }
                                className="h-7 w-7 shrink-0 rounded-lg object-contain"
                            />
                        ) : (
                            <div
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
                                style={{ backgroundColor: 'var(--crm-accent)' }}
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                            </div>
                        )}
                        {!collapsed && (
                            <span className="truncate text-[15px] font-semibold tracking-tight text-[var(--crm-sidebar-text)]">
                                {platformBranding?.app_name || 'ModrixCRM'}
                            </span>
                        )}
                    </Link>

                    {isMobile ? (
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen(false)}
                            className="rounded-lg p-1.5 text-[var(--crm-sidebar-muted)] transition hover:bg-[var(--crm-sidebar-surface)] hover:text-[var(--crm-sidebar-text)]"
                            aria-label="Close menu"
                        >
                            <X className="h-5 w-5" />
                        </button>
                    ) : (
                        !collapsed && (
                            <button
                                type="button"
                                onClick={() => setSidebarCollapsed(true)}
                                className="hidden rounded-lg p-1.5 text-[var(--crm-sidebar-muted)] transition hover:bg-[var(--crm-sidebar-surface)] hover:text-[var(--crm-sidebar-text)] lg:inline-flex"
                                title="Collapse sidebar"
                            >
                                <ChevronsLeft className="h-4 w-4" />
                            </button>
                        )
                    )}
                </div>

                {/* Expand button when collapsed */}
                {collapsed && (
                    <div className="flex justify-center pb-1">
                        <button
                            type="button"
                            onClick={() => {
                                setHoveredTooltip(null);
                                setSidebarCollapsed(false);
                            }}
                            {...tooltipHandlers('Expand sidebar', collapsed)}
                            className="rounded-lg p-1.5 text-[var(--crm-sidebar-muted)] transition hover:bg-[var(--crm-sidebar-surface)] hover:text-[var(--crm-sidebar-text)]"
                            title="Expand sidebar"
                        >
                            <ChevronsRight className="h-4 w-4" />
                        </button>
                    </div>
                )}

                {/* Embedded Search Bar (Ctrl K) */}
                <div className="px-3 pb-2">
                    <button
                        type="button"
                        onClick={() => {
                            if (isMobile) setMobileMenuOpen(false);
                            setSearchOpen(true);
                        }}
                        {...tooltipHandlers('Search (Ctrl K)', collapsed)}
                        title="Search (Ctrl K)"
                        className={`flex w-full items-center rounded-lg bg-[var(--crm-sidebar-surface)] text-[13.5px] text-[var(--crm-sidebar-muted)] ring-1 ring-white/10 transition hover:text-[var(--crm-sidebar-text)] hover:ring-white/20 ${
                            collapsed
                                ? 'justify-center p-2'
                                : 'justify-between px-2.5 py-1'
                        }`}
                    >
                        <span className="flex items-center gap-2 truncate">
                            <Search className="h-4 w-4 shrink-0" />
                            {!collapsed && <span className="truncate">Search</span>}
                        </span>
                        {!collapsed && (
                            <kbd className="rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-sidebar-muted)]">
                                Ctrl K
                            </kbd>
                        )}
                    </button>
                </div>

                {/* Compact Grouped Navigation */}
                <nav className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-0.5">
                    {visibleNavGroups.map((group, groupIdx) => {
                        const hasActiveItem = group.items.some((item) =>
                            isActiveRoute(item.href, item.exact),
                        );
                        const isGroupCollapsed =
                            !collapsed &&
                            Boolean(group.label) &&
                            Boolean(collapsedGroups[group.label!]) &&
                            !hasActiveItem;

                        return (
                        <div key={group.label ?? groupIdx} className="space-y-0.5">
                            {!collapsed && group.label && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        setCollapsedGroups((prev) => ({
                                            ...prev,
                                            [group.label!]: !prev[group.label!],
                                        }))
                                    }
                                    className="flex w-full items-center justify-between px-2.5 pb-0.5 pt-1 text-[11.5px] font-medium text-[var(--crm-sidebar-muted)] opacity-75 transition hover:opacity-100"
                                >
                                    <span>{group.label}</span>
                                    <ChevronDown
                                        className={`h-3 w-3 transition-transform ${
                                            isGroupCollapsed ? '-rotate-90' : ''
                                        }`}
                                    />
                                </button>
                            )}
                            {!isGroupCollapsed && group.items.map((item) => {
                                const Icon = item.icon;
                                const active = isActiveRoute(item.href, item.exact);
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => {
                                            setHoveredTooltip(null);
                                            setMobileMenuOpen(false);
                                        }}
                                        {...tooltipHandlers(item.label, collapsed)}
                                        title={collapsed ? item.label : undefined}
                                        className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-[3.5px] text-[13.5px] leading-5 transition ${
                                            active
                                                ? 'bg-[var(--crm-sidebar-surface)] font-semibold text-[var(--crm-sidebar-text)]'
                                                : 'font-medium text-[var(--crm-sidebar-muted)] hover:bg-[var(--crm-sidebar-surface)]/55 hover:text-[var(--crm-sidebar-text)]'
                                        } ${collapsed ? 'justify-center px-2 py-1.5' : ''}`}
                                    >
                                        <Icon
                                            className={`h-4 w-4 shrink-0 transition ${
                                                active
                                                    ? 'text-[var(--crm-sidebar-text)]'
                                                    : 'text-[var(--crm-sidebar-muted)] group-hover:text-[var(--crm-sidebar-text)]'
                                            }`}
                                        />
                                        {!collapsed && (
                                            <span className="truncate">{item.label}</span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                        );
                    })}
                </nav>

                {/* Bottom Footer: Super Admin + Settings + Workspace Switcher + Bell / Theme / User */}
                <div className="mt-auto space-y-1.5 border-t border-white/10 p-2">
                    {auth.user?.is_superadmin && (
                        <Link
                            href="/superadmin"
                            onClick={() => {
                                setHoveredTooltip(null);
                                setMobileMenuOpen(false);
                            }}
                            {...tooltipHandlers('Super Admin', collapsed)}
                            title={collapsed ? 'Super Admin' : undefined}
                            className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-1 text-[13.5px] leading-5 font-medium text-amber-300 transition hover:bg-[var(--crm-sidebar-surface)]/75 hover:text-amber-200 ${
                                collapsed ? 'justify-center px-2 py-1.5' : ''
                            }`}
                        >
                            <Shield className="h-4 w-4 shrink-0" />
                            {!collapsed && (
                                <span className="flex flex-1 items-center justify-between">
                                    <span>Super Admin</span>
                                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                        SaaS
                                    </span>
                                </span>
                            )}
                        </Link>
                    )}

                    <Link
                        href="/settings"
                        onClick={() => {
                            setHoveredTooltip(null);
                            setMobileMenuOpen(false);
                        }}
                        {...tooltipHandlers('Settings', collapsed)}
                        title={collapsed ? 'Settings' : undefined}
                        className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-1 text-[13.5px] leading-5 transition ${
                            settingsActive || setupActive || currentUrl.startsWith('/roles')
                                ? 'bg-[var(--crm-sidebar-surface)] font-semibold text-[var(--crm-sidebar-text)]'
                                : 'font-medium text-[var(--crm-sidebar-muted)] hover:bg-[var(--crm-sidebar-surface)]/55 hover:text-[var(--crm-sidebar-text)]'
                        } ${collapsed ? 'justify-center px-2 py-1.5' : ''}`}
                    >
                        <Settings className="h-4 w-4 shrink-0" />
                        {!collapsed && <span>Settings</span>}
                    </Link>

                    {/* Org Workspace Switcher */}
                    <div
                        className="relative"
                        ref={isMobile ? mobileOrgMenuRef : orgMenuRef}
                    >
                        <button
                            type="button"
                            onClick={() => setOrgDropdownOpen((o) => !o)}
                            {...tooltipHandlers(
                                currentOrg?.name ?? 'Select Workspace',
                                collapsed,
                            )}
                            title={currentOrg?.name ?? 'Select Workspace'}
                            className={`flex w-full items-center gap-2 rounded-lg bg-[var(--crm-sidebar-surface)]/75 px-2 py-1.5 text-left transition hover:bg-[var(--crm-sidebar-surface)] ${
                                collapsed ? 'justify-center px-1.5' : 'justify-between'
                            }`}
                        >
                            <div className="flex min-w-0 items-center gap-2">
                                {currentOrg?.logo_url ? (
                                    <img
                                        src={currentOrg.logo_url}
                                        alt={currentOrg.name}
                                        className="h-6 w-6 shrink-0 rounded-md object-contain bg-white/10"
                                    />
                                ) : (
                                    <div
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold text-white"
                                        style={{ backgroundColor: 'var(--crm-accent)' }}
                                    >
                                        {(currentOrg?.name ?? 'W')[0]?.toUpperCase()}
                                    </div>
                                )}
                                {!collapsed && (
                                    <div className="min-w-0">
                                        <div className="truncate text-xs font-medium text-[var(--crm-sidebar-text)]">
                                            {currentOrg?.name ?? 'Workspace'}
                                        </div>
                                        <div className="text-[10px] capitalize text-[var(--crm-sidebar-muted)]">
                                            {currentOrg?.plan ?? 'free'} plan
                                        </div>
                                    </div>
                                )}
                            </div>
                            {!collapsed && (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--crm-sidebar-muted)]" />
                            )}
                        </button>

                        {orgDropdownOpen && (
                            <div className="absolute bottom-full left-0 z-50 mb-2 min-w-[228px] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text)] shadow-xl">
                                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Workspaces
                                </div>
                                <div className="max-h-56 space-y-0.5 overflow-y-auto">
                                    {organizations.map((org) => {
                                        const active = org.id === currentOrg?.id;
                                        return (
                                            <button
                                                key={org.id}
                                                type="button"
                                                onClick={() => handleSwitchOrg(org.id)}
                                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                                                    active
                                                        ? 'bg-[var(--crm-surface-muted)] font-semibold text-[var(--crm-text)]'
                                                        : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                }`}
                                            >
                                                <span className="truncate">{org.name}</span>
                                                <PlanBadge plan={org.plan} />
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="mt-1.5 border-t border-[var(--crm-border)] pt-1.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setOrgDropdownOpen(false);
                                            setCreateOrgOpen(true);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--crm-accent)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Create Organization
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Utility Controls Row: NotificationBell + Theme Customizer + User Avatar */}
                    <div
                        className={`flex items-center pt-0.5 ${
                            collapsed ? 'flex-col gap-1.5' : 'justify-between gap-1'
                        }`}
                    >
                        <div className="flex items-center gap-1">
                            <NotificationBell placement="up-left" tone="sidebar" />
                            <button
                                type="button"
                                onClick={() => {
                                    if (isMobile) setMobileMenuOpen(false);
                                    setThemeModalOpen(true);
                                }}
                                title="Customize Theme"
                                aria-label="Customize Theme"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--crm-sidebar-muted)] transition hover:bg-[var(--crm-sidebar-surface)] hover:text-[var(--crm-sidebar-text)]"
                            >
                                <Palette className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="relative" ref={isMobile ? mobileUserMenuRef : userMenuRef}>
                            <button
                                type="button"
                                onClick={() => setUserMenuOpen((o) => !o)}
                                title={auth.user?.name ?? 'Account'}
                                className="flex items-center gap-1.5 rounded-lg p-1 text-left transition hover:bg-[var(--crm-sidebar-surface)]"
                            >
                                <div
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold text-white"
                                    style={{
                                        backgroundColor:
                                            auth.user?.avatar_color || '#008060',
                                    }}
                                >
                                    {userInitials}
                                </div>
                                {!collapsed && (
                                    <span className="max-w-[92px] truncate text-xs font-medium text-[var(--crm-sidebar-text)]">
                                        {auth.user?.name}
                                    </span>
                                )}
                            </button>
                            {renderUserDropdown('up-left')}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen overflow-x-clip bg-[var(--crm-canvas)] text-[var(--crm-text)] lg:h-screen lg:overflow-hidden">
            {title && <Head title={title} />}

            <div className="flex min-h-screen lg:h-full">
                {/* Desktop Left Sidebar */}
                <aside
                    className={`hidden shrink-0 bg-[var(--crm-sidebar-bg)] transition-all duration-200 lg:block lg:h-full ${
                        sidebarCollapsed ? 'w-[64px]' : 'w-[240px]'
                    }`}
                >
                    <div className="h-full">
                        {renderSidebarContent(false)}
                    </div>
                </aside>

                {/* Mobile Full-Width Sidebar Drawer */}
                {mobileMenuOpen && (
                    <div className="fixed inset-0 z-50 flex lg:hidden">
                        <aside className="relative z-10 h-full w-full pb-16">
                            {renderSidebarContent(true)}
                        </aside>
                    </div>
                )}

                {/* Main Canvas Column */}
                <div className="crm-main-canvas flex min-w-0 flex-1 flex-col bg-[var(--crm-canvas)] lg:h-full lg:overflow-y-auto">
                    {/* Mobile Compact Topbar */}
                    <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 lg:hidden">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen(true)}
                                className="rounded-lg p-2 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                aria-label="Open menu"
                            >
                                <Menu className="h-5 w-5" />
                            </button>
                            <Link href="/" className="flex items-center gap-2">
                                {currentOrg?.logo_url ||
                                platformBranding?.logo_url ||
                                platformBranding?.dark_logo_url ? (
                                    <img
                                        src={
                                            (currentOrg?.logo_url ||
                                                platformBranding?.logo_url ||
                                                platformBranding?.dark_logo_url) as string
                                        }
                                        alt={platformBranding?.app_name || 'ModrixCRM'}
                                        className="h-6 w-6 rounded-md object-contain"
                                    />
                                ) : (
                                    <div
                                        className="flex h-6 w-6 items-center justify-center rounded-md text-white"
                                        style={{ backgroundColor: 'var(--crm-accent)' }}
                                    >
                                        <Sparkles className="h-3.5 w-3.5" />
                                    </div>
                                )}
                                <span className="text-sm font-semibold text-[var(--crm-text)]">
                                    {platformBranding?.app_name || 'ModrixCRM'}
                                </span>
                            </Link>
                        </div>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setThemeModalOpen(true)}
                                aria-label="Customize Theme"
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            >
                                <Palette className="h-4 w-4" />
                            </button>
                            <NotificationBell placement="down-right" tone="canvas" />
                            <div className="relative" ref={mobileUserMenuRef}>
                                <button
                                    type="button"
                                    onClick={() => setUserMenuOpen((o) => !o)}
                                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[11px] font-semibold text-white"
                                    style={{
                                        backgroundColor:
                                            auth.user?.avatar_color || '#008060',
                                    }}
                                >
                                    {userInitials}
                                </button>
                                {renderUserDropdown('down-right')}
                            </div>
                        </div>
                    </header>

                    {/* Flash Banner */}
                    {flashMessage && dismissedFlash !== flashMessage && (
                        <div className="px-4 pt-4 sm:px-6">
                            <div
                                className={`flex items-center justify-between gap-3 rounded-[var(--crm-radius)] border px-4 py-2.5 text-[13px] ${
                                    flashType === 'error'
                                        ? 'border-[#FBC7CE] bg-[#FEE8EB] text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                                        : 'border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                                }`}
                            >
                                <div className="flex items-center gap-2">
                                    {flashType === 'error' ? (
                                        <AlertCircle className="h-4 w-4 shrink-0" />
                                    ) : (
                                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                                    )}
                                    <span className="font-medium">{flashMessage}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setDismissedFlash(flashMessage)}
                                    className="rounded-lg p-1 opacity-70 transition hover:opacity-100"
                                    aria-label="Dismiss notification"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Polaris Page Header (20px semibold + 18px icon + pill actions) */}
                    {(title || headerActions) && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-5 sm:px-6">
                            <div className="min-w-0">
                                {title && (
                                    <div className="flex items-center gap-2">
                                        {headerIcon && (
                                            <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-[var(--crm-text)]">
                                                {headerIcon}
                                            </span>
                                        )}
                                        <h1 className="truncate text-[22px] font-semibold leading-tight tracking-tight text-[var(--crm-text)]">
                                            {title}
                                        </h1>
                                    </div>
                                )}
                                {subtitle && (
                                    <p className="mt-0.5 text-[14px] text-[var(--crm-text-muted)]">
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                            {headerActions && (
                                <div className="flex flex-wrap items-center gap-2">
                                    {headerActions}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Page Body */}
                    <main className="flex-1 px-4 py-5 pb-28 sm:px-6 lg:pb-20">
                        {children}
                    </main>
                </div>
            </div>

            {/* Floating Bottom "Work with Modrix AI" Pill */}
            <button
                type="button"
                onClick={() => {
                    setActiveCopilotContext(copilotContext);
                    setCopilotOpen(true);
                }}
                className="fixed bottom-20 right-4 z-30 inline-flex items-center gap-2 rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--crm-text)] shadow-lg transition hover:border-[var(--crm-accent)] hover:shadow-xl lg:bottom-5 lg:right-6"
            >
                <span
                    className="flex h-5 w-5 items-center justify-center rounded-md text-white"
                    style={{ backgroundColor: 'var(--crm-accent)' }}
                >
                    <Sparkles className="h-3 w-3" />
                </span>
                <span>Work with Modrix AI</span>
                {aiQuota && (
                    <span className="hidden rounded-full bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--crm-text-muted)] sm:inline-flex">
                        {aiQuota.remaining} left
                    </span>
                )}
            </button>

            {/* Collapsed Sidebar Floating Tooltip */}
            {sidebarCollapsed && hoveredTooltip && (
                <div
                    className="pointer-events-none fixed left-[72px] z-[60] hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#1A1A1A] px-2.5 py-1.5 text-[12px] font-semibold text-white shadow-lg ring-1 ring-white/15 lg:block"
                    style={{ top: hoveredTooltip.top }}
                >
                    {hoveredTooltip.label}
                </div>
            )}

            {/* Mobile Sticky 4-Column Bottom Navigation Bar */}
            <nav
                aria-label="Mobile navigation"
                className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--crm-border)] bg-[var(--crm-surface)]/95 backdrop-blur-md lg:hidden"
            >
                <div className="grid h-16 grid-cols-4">
                    <button
                        type="button"
                        onClick={() => setMobileMenuOpen((open) => !open)}
                        className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                            mobileMenuOpen
                                ? 'text-[var(--crm-accent)]'
                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        {mobileMenuOpen ? (
                            <X className="h-5 w-5" />
                        ) : (
                            <Menu className="h-5 w-5" />
                        )}
                        <span>Menu</span>
                    </button>

                    <Link
                        href="/deals"
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                            isActiveRoute('/deals')
                                ? 'text-[var(--crm-accent)]'
                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        <Briefcase className="h-5 w-5" />
                        <span>Deals</span>
                    </Link>

                    <button
                        type="button"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            setSearchOpen(true);
                        }}
                        className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                            searchOpen
                                ? 'text-[var(--crm-accent)]'
                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        <Search className="h-5 w-5" />
                        <span>Search</span>
                    </button>

                    <Link
                        href="/tasks"
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                            isActiveRoute('/tasks')
                                ? 'text-[var(--crm-accent)]'
                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        <CheckSquare className="h-5 w-5" />
                        <span>Tasks</span>
                    </Link>
                </div>
            </nav>

            {/* Create Organization Modal */}
            <Modal
                open={createOrgOpen}
                onClose={() => setCreateOrgOpen(false)}
                title="Create New Organization"
                subtitle="Launch a separate multi-tenant workspace on the Free plan."
                maxWidth="md"
            >
                <form onSubmit={handleCreateOrg} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Organization Name
                        </label>
                        <input
                            type="text"
                            required
                            value={orgForm.data.name}
                            onChange={(e) => orgForm.setData('name', e.target.value)}
                            placeholder="e.g. Horizon Ventures"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                        {orgForm.errors.name && (
                            <p className="mt-1 text-xs text-[#8E1F0B] dark:text-rose-400">
                                {orgForm.errors.name}
                            </p>
                        )}
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setCreateOrgOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={orgForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {orgForm.processing ? 'Creating...' : 'Create Workspace'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Command Search Modal */}
            <Modal
                open={searchOpen}
                onClose={() => setSearchOpen(false)}
                maxWidth="xl"
            >
                <div className="-mx-6 -my-5">
                    <div className="flex items-center gap-3 border-b border-[var(--crm-border)] px-5 py-3.5">
                        <Search className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        <input
                            ref={searchInputRef}
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && matchedNavPages.length > 0) {
                                    e.preventDefault();
                                    navigateSearch(matchedNavPages[0].href);
                                }
                            }}
                            placeholder="Search pages, companies, leads, contacts, deals, products, invoices..."
                            className="flex-1 bg-transparent text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:outline-none"
                        />
                        <button
                            type="button"
                            onClick={() => setSearchOpen(false)}
                            className="rounded border border-[var(--crm-border)] px-1.5 py-0.5 text-[10px] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                        >
                            ESC
                        </button>
                    </div>

                    <div className="max-h-[420px] overflow-y-auto p-3">
                        {!searchQuery.trim() && (
                            <div className="py-10 text-center text-xs text-[var(--crm-text-muted)]">
                                Start typing to search across your{' '}
                                <span className="font-medium text-[var(--crm-text)]">
                                    {currentOrg?.name}
                                </span>{' '}
                                workspace.
                            </div>
                        )}

                        {searchLoading && matchedNavPages.length === 0 && (
                            <div className="py-8 text-center text-xs text-[var(--crm-text-muted)]">
                                Searching...
                            </div>
                        )}

                        {!searchLoading &&
                            searchQuery.trim() &&
                            searchResults &&
                            totalSearchHits === 0 && (
                                <div className="py-10 text-center text-xs text-[var(--crm-text-muted)]">
                                    No matching pages or records found for &ldquo;
                                    {searchQuery}&rdquo;.
                                </div>
                            )}

                        {searchQuery.trim() && totalSearchHits > 0 && (
                            <div className="space-y-4">
                                {matchedNavPages.length > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Pages &amp; Modules
                                        </div>
                                        {matchedNavPages.map((item) => {
                                            const Icon = item.icon;
                                            return (
                                                <button
                                                    key={`page-${item.href}`}
                                                    type="button"
                                                    onClick={() => navigateSearch(item.href)}
                                                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <span className="flex items-center gap-2.5">
                                                        <Icon className="h-4 w-4 text-[var(--crm-accent)]" />
                                                        <span className="font-medium">{item.label}</span>
                                                    </span>
                                                    <span className="font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                        {item.href}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {(searchResults?.leads?.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Leads
                                        </div>
                                        {searchResults!.leads!.map((l) => (
                                            <button
                                                key={`lead-${l.id}`}
                                                type="button"
                                                onClick={() => navigateSearch('/leads')}
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <UserPlus className="h-4 w-4 text-[var(--crm-accent)]" />
                                                    <span className="font-medium">{l.name}</span>
                                                </span>
                                                <span className="text-xs text-[var(--crm-text-muted)]">
                                                    {l.company_name || l.email || l.lead_status}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.contacts.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Contacts
                                        </div>
                                        {searchResults!.contacts.map((c) => (
                                            <button
                                                key={`contact-${c.id}`}
                                                type="button"
                                                onClick={() =>
                                                    navigateSearch(`/contacts/${c.id}`)
                                                }
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <Users className="h-4 w-4 text-[var(--crm-accent)]" />
                                                    <span className="font-medium">{c.name}</span>
                                                </span>
                                                <span className="text-xs text-[var(--crm-text-muted)]">
                                                    {c.email || c.role_title}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.companies.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Companies
                                        </div>
                                        {searchResults!.companies.map((co) => (
                                            <button
                                                key={`company-${co.id}`}
                                                type="button"
                                                onClick={() =>
                                                    navigateSearch(`/companies/${co.id}`)
                                                }
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <Building2 className="h-4 w-4 text-[#1E40AF] dark:text-sky-400" />
                                                    <span className="font-medium">{co.name}</span>
                                                </span>
                                                <span className="text-xs text-[var(--crm-text-muted)]">
                                                    {co.industry || co.domain}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.deals.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Deals
                                        </div>
                                        {searchResults!.deals.map((d) => (
                                            <button
                                                key={`deal-${d.id}`}
                                                type="button"
                                                onClick={() => navigateSearch('/deals')}
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <Briefcase className="h-4 w-4 text-[#0C5132] dark:text-emerald-400" />
                                                    <span className="font-medium">{d.title}</span>
                                                </span>
                                                <span className="text-xs capitalize text-[var(--crm-text-muted)]">
                                                    {d.stage} · $
                                                    {Number(d.value).toLocaleString()}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.products?.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Products
                                        </div>
                                        {searchResults!.products!.map((prod) => (
                                            <button
                                                key={`product-${prod.id}`}
                                                type="button"
                                                onClick={() => navigateSearch('/products')}
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <Package className="h-4 w-4 text-[var(--crm-accent)]" />
                                                    <span className="font-medium">{prod.name}</span>
                                                </span>
                                                <span className="text-xs text-[var(--crm-text-muted)]">
                                                    {prod.sku ? `${prod.sku} · ` : ''}
                                                    {prod.currency || 'USD'}{' '}
                                                    {Number(prod.unit_price ?? 0).toLocaleString()}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.quotes?.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Quotes
                                        </div>
                                        {searchResults!.quotes!.map((q) => (
                                            <button
                                                key={`quote-${q.id}`}
                                                type="button"
                                                onClick={() => navigateSearch(`/quotes/${q.id}`)}
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <FileText className="h-4 w-4 text-[#1E40AF] dark:text-sky-400" />
                                                    <span className="font-medium">
                                                        {q.number}
                                                        {q.company?.name ? ` — ${q.company.name}` : ''}
                                                    </span>
                                                </span>
                                                <span className="text-xs capitalize text-[var(--crm-text-muted)]">
                                                    {q.status}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.invoices?.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Invoices
                                        </div>
                                        {searchResults!.invoices!.map((inv) => (
                                            <button
                                                key={`invoice-${inv.id}`}
                                                type="button"
                                                onClick={() => navigateSearch(`/invoices/${inv.id}`)}
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <Receipt className="h-4 w-4 text-[#0C5132] dark:text-emerald-400" />
                                                    <span className="font-medium">
                                                        {inv.number}
                                                        {inv.company?.name ? ` — ${inv.company.name}` : ''}
                                                    </span>
                                                </span>
                                                <span className="text-xs capitalize text-[var(--crm-text-muted)]">
                                                    {inv.status}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.contracts?.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Contracts
                                        </div>
                                        {searchResults!.contracts!.map((c) => (
                                            <button
                                                key={`contract-${c.id}`}
                                                type="button"
                                                onClick={() => navigateSearch(`/contracts/${c.id}`)}
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <FileSignature className="h-4 w-4 text-[#6B21A8] dark:text-violet-400" />
                                                    <span className="font-medium">
                                                        {c.number} — {c.title}
                                                    </span>
                                                </span>
                                                <span className="text-xs capitalize text-[var(--crm-text-muted)]">
                                                    {c.status}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.projects.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Projects
                                        </div>
                                        {searchResults!.projects.map((p) => (
                                            <button
                                                key={`project-${p.id}`}
                                                type="button"
                                                onClick={() =>
                                                    navigateSearch(`/projects/${p.id}`)
                                                }
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <FolderKanban className="h-4 w-4 text-[#6B21A8] dark:text-violet-400" />
                                                    <span className="font-medium">{p.name}</span>
                                                </span>
                                                <span className="text-xs capitalize text-[var(--crm-text-muted)]">
                                                    {p.status.replace('_', ' ')}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.tasks.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Tasks
                                        </div>
                                        {searchResults!.tasks.map((t) => (
                                            <button
                                                key={`task-${t.id}`}
                                                type="button"
                                                onClick={() =>
                                                    navigateSearch(
                                                        t.project_id
                                                            ? `/projects/${t.project_id}`
                                                            : '/tasks',
                                                    )
                                                }
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <CheckSquare className="h-4 w-4 text-[#66460D] dark:text-amber-400" />
                                                    <span className="font-medium">{t.title}</span>
                                                </span>
                                                <span className="text-xs capitalize text-[var(--crm-text-muted)]">
                                                    {t.status.replace('_', ' ')}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.tickets?.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Tickets
                                        </div>
                                        {searchResults!.tickets!.map((tk) => (
                                            <button
                                                key={`ticket-${tk.id}`}
                                                type="button"
                                                onClick={() => navigateSearch(`/tickets/${tk.id}`)}
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <LifeBuoy className="h-4 w-4 text-rose-500" />
                                                    <span className="font-medium">
                                                        {tk.number} — {tk.subject}
                                                    </span>
                                                </span>
                                                <span className="text-xs capitalize text-[var(--crm-text-muted)]">
                                                    {tk.status}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {(searchResults?.campaigns?.length ?? 0) > 0 && (
                                    <div>
                                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Email Campaigns
                                        </div>
                                        {searchResults!.campaigns!.map((camp) => (
                                            <button
                                                key={`camp-${camp.id}`}
                                                type="button"
                                                onClick={() =>
                                                    navigateSearch(
                                                        `/email-marketing/campaigns/${camp.id}/edit`,
                                                    )
                                                }
                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <Megaphone className="h-4 w-4 text-[var(--crm-accent)]" />
                                                    <span className="font-medium">{camp.name}</span>
                                                </span>
                                                <span className="text-xs capitalize text-[var(--crm-text-muted)]">
                                                    {camp.status}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </Modal>

            {/* Theme Customizer Drawer */}
            <ThemeCustomizerModal
                open={themeModalOpen}
                onClose={() => setThemeModalOpen(false)}
                savedTheme={savedTheme}
                activeTheme={activeTheme}
                orgId={currentOrg?.id}
                canManageWorkspace={canManageWorkspace}
                onPreviewChange={handlePreviewThemeChange}
                onResetPreview={handleResetThemePreview}
            />

            {/* AI Copilot Slide-over */}
            <AiCopilotDrawer
                open={copilotOpen}
                onClose={() => setCopilotOpen(false)}
                contextType={activeCopilotContext?.type ?? null}
                contextId={activeCopilotContext?.id ?? null}
                contextLabel={activeCopilotContext?.label ?? null}
            />
        </div>
    );
}
