import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    BarChart3,
    BookOpen,
    Briefcase,
    Building2,
    CalendarDays,
    Check,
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
    LayoutTemplate,
    LifeBuoy,
    LogOut,
    Mail,
    Megaphone,
    Menu,
    MessageSquare,
    MousePointerClick,
    Package,
    Palette,
    Phone,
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
    User as UserIcon,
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
    type:
        | 'contact'
        | 'company'
        | 'lead'
        | 'deal'
        | 'project'
        | 'task'
        | 'invoice'
        | 'quote';
    id: number;
    label: string;
    autoSummarize?: boolean;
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
    /** The page draws its own header and fills the whole content area. */
    fullBleed?: boolean;
    children: React.ReactNode;
}

interface NavDropdownLink {
    label: string;
    href: string;
    exact?: boolean;
    moduleKey?: string;
    description?: string;
}

interface NavItem {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    exact?: boolean;
    moduleKey?: string;
    children?: NavDropdownLink[];
}

interface AppSuite {
    id: string;
    label: string;
    headerTitle: string;
    defaultHref: string;
    icon: React.ComponentType<{ className?: string }>;
    items: NavItem[];
}

const APP_SUITES: AppSuite[] = [
    {
        id: 'home',
        label: 'Home',
        headerTitle: 'Home',
        defaultHref: '/',
        icon: Home,
        items: [
            { label: 'Home', href: '/', icon: Home, exact: true },
            { label: 'Getting Started', href: '/onboarding', icon: BookOpen },
            {
                label: 'Calendar',
                href: '/calendar',
                icon: CalendarDays,
                moduleKey: 'calendar',
                children: [
                    { label: 'Calendar Schedule', href: '/calendar', moduleKey: 'calendar' },
                    { label: 'Booking Links', href: '/booking-pages', moduleKey: 'calendar' },
                ],
            },
            { label: 'My Tasks', href: '/tasks', icon: CheckSquare, moduleKey: 'tasks' },
            { label: 'Reports', href: '/reports', icon: BarChart3, moduleKey: 'reports' },
            { label: 'AI Insights', href: '/ai/insights', icon: Sparkles, moduleKey: 'ai_insights' },
        ],
    },
    {
        id: 'contacts',
        label: 'Contacts',
        headerTitle: 'Contacts',
        defaultHref: '/contacts',
        icon: Users,
        items: [
            { label: 'Contacts', href: '/contacts', icon: Users, moduleKey: 'contacts' },
            { label: 'Leads', href: '/leads', icon: UserPlus, moduleKey: 'contacts' },
            { label: 'Lead Forms', href: '/lead-forms', icon: ClipboardList, moduleKey: 'lead_forms' },
            {
                label: 'Calendar',
                href: '/calendar',
                icon: CalendarDays,
                moduleKey: 'calendar',
                children: [
                    { label: 'Calendar Schedule', href: '/calendar', moduleKey: 'calendar' },
                    { label: 'Booking Links', href: '/booking-pages', moduleKey: 'calendar' },
                ],
            },
            { label: 'Segments', href: '/segments', icon: Filter, moduleKey: 'segments' },
            { label: 'Import CSV', href: '/import', icon: Upload, moduleKey: 'import' },
        ],
    },
    {
        id: 'companies',
        label: 'Companies',
        headerTitle: 'Companies',
        defaultHref: '/companies',
        icon: Building2,
        items: [
            { label: 'Companies', href: '/companies', icon: Building2, moduleKey: 'companies' },
            { label: 'Contracts', href: '/contracts', icon: FileSignature, moduleKey: 'contracts' },
            { label: 'Client Portals', href: '/client-portals', icon: Globe, moduleKey: 'client_portals' },
        ],
    },
    {
        id: 'properties',
        label: 'Properties',
        headerTitle: 'Properties',
        defaultHref: '/properties',
        icon: Building2,
        items: [
            { label: 'All Properties', href: '/properties', icon: Building2, moduleKey: 'properties', exact: true },
            { label: 'For Sale', href: '/properties?section=for_sale', icon: Building2, moduleKey: 'properties' },
            { label: 'For Rent', href: '/properties?section=for_rent', icon: Building2, moduleKey: 'properties' },
            { label: 'For Lease', href: '/properties?section=for_lease', icon: Building2, moduleKey: 'properties' },
            { label: 'Occupied', href: '/properties?section=occupied', icon: Building2, moduleKey: 'properties' },
            { label: 'Available', href: '/properties?section=available', icon: Building2, moduleKey: 'properties' },
        ],
    },
    {
        id: 'sales',
        label: 'Sales',
        headerTitle: 'Sales & Billing',
        defaultHref: '/deals',
        icon: BarChart3,
        items: [
            { label: 'Deals', href: '/deals', icon: Briefcase, moduleKey: 'deals' },
            { label: 'Leads', href: '/leads', icon: UserPlus, moduleKey: 'contacts' },
            {
                label: 'Billing',
                href: '/invoices',
                icon: Receipt,
                moduleKey: 'invoices',
                children: [
                    { label: 'Invoices', href: '/invoices', moduleKey: 'invoices' },
                    { label: 'Quotes', href: '/quotes', moduleKey: 'quotes' },
                    { label: 'Subscriptions', href: '/subscriptions', moduleKey: 'subscriptions' },
                    { label: 'Credit Notes', href: '/credit-notes', moduleKey: 'credit_notes' },
                    { label: 'Expenses', href: '/expenses', moduleKey: 'expenses' },
                ],
            },
            { label: 'Products', href: '/products', icon: Package, moduleKey: 'products' },
            {
                label: 'Goals & Playbooks',
                href: '/goals',
                icon: Target,
                moduleKey: 'goals',
                children: [
                    { label: 'Revenue & Team Goals', href: '/goals', moduleKey: 'goals' },
                    { label: 'Sales Playbooks', href: '/playbooks', moduleKey: 'playbooks' },
                ],
            },
            { label: 'Reports', href: '/reports', icon: BarChart3, moduleKey: 'reports' },
        ],
    },
    {
        id: 'delivery',
        label: 'Delivery',
        headerTitle: 'Delivery & Support',
        defaultHref: '/projects',
        icon: FolderKanban,
        items: [
            { label: 'Projects', href: '/projects', icon: FolderKanban, moduleKey: 'projects' },
            { label: 'My Tasks', href: '/tasks', icon: CheckSquare, moduleKey: 'tasks' },
            { label: 'Tickets', href: '/tickets', icon: LifeBuoy, moduleKey: 'tickets' },
            { label: 'Client Portals', href: '/client-portals', icon: Globe, moduleKey: 'client_portals' },
            { label: 'Media Library', href: '/media', icon: FolderOpen, moduleKey: 'media' },
        ],
    },
    {
        id: 'chat',
        label: 'Chat',
        headerTitle: 'Chat & Live Support',
        defaultHref: '/livechat',
        icon: MessageSquare,
        items: [
            { label: 'Overview', href: '/livechat', icon: LifeBuoy, moduleKey: 'collaboration', exact: true },
            { label: 'Conversations', href: '/livechat/conversations', icon: ClipboardList, moduleKey: 'collaboration' },
            { label: 'Visitors', href: '/livechat/visitors', icon: Globe, moduleKey: 'collaboration' },
            {
                label: 'Team Chat',
                href: '/chat?mode=team',
                icon: MessageSquare,
                moduleKey: 'collaboration',
                children: [
                    { label: 'Team Channels & DMs', href: '/chat?mode=team', moduleKey: 'collaboration' },
                    { label: 'WhatsApp Client Chat', href: '/chat?mode=clients', moduleKey: 'collaboration' },
                ],
            },
            {
                label: 'Resources',
                href: '/livechat/knowledge-base',
                icon: BookOpen,
                moduleKey: 'collaboration',
                children: [
                    { label: 'Knowledge Base & Scanner', href: '/livechat/knowledge-base', moduleKey: 'collaboration' },
                    { label: 'Canned Responses', href: '/livechat/canned-responses', moduleKey: 'collaboration' },
                    { label: 'Chatbots & Automation', href: '/livechat/automations', moduleKey: 'collaboration' },
                ],
            },
            { label: 'Reports', href: '/livechat/reports', icon: BarChart3, moduleKey: 'collaboration' },
            { label: 'Settings', href: '/livechat/settings', icon: Settings, moduleKey: 'collaboration' },
        ],
    },
    {
        id: 'automation',
        label: 'Automation',
        headerTitle: 'Automation',
        defaultHref: '/automations',
        icon: Zap,
        items: [
            { label: 'Workflows', href: '/automations', icon: Zap, moduleKey: 'automations', exact: true },
            { label: 'Sequences', href: '/sequences', icon: Send, moduleKey: 'sequences' },
            { label: 'AI Insights', href: '/ai/insights', icon: Sparkles, moduleKey: 'ai_insights' },
            { label: 'Integrations', href: '/setup?section=integrations', icon: SlidersHorizontal },
        ],
    },
    {
        id: 'marketing',
        label: 'Marketing',
        headerTitle: 'Marketing',
        defaultHref: '/email-marketing',
        icon: Megaphone,
        items: [
            {
                label: 'Email Hub',
                href: '/email-marketing',
                icon: Megaphone,
                moduleKey: 'email_marketing',
                exact: true,
                children: [
                    { label: 'Email Campaigns', href: '/email-marketing', exact: true, moduleKey: 'email_marketing' },
                    { label: 'Email Templates', href: '/email-templates', moduleKey: 'email_templates' },
                ],
            },
            { label: 'SMS Marketing', href: '/sms-marketing', icon: MessageSquare, moduleKey: 'sms_marketing' },
            { label: 'Lead Forms', href: '/lead-forms', icon: ClipboardList, moduleKey: 'lead_forms' },
            { label: 'Landing Pages', href: '/landing-pages', icon: Globe, moduleKey: 'landing_pages' },
            { label: 'Page Builder', href: '/page-builder', icon: LayoutTemplate, moduleKey: 'page_builder' },
            { label: 'Ads Manager', href: '/ads', icon: MousePointerClick, moduleKey: 'ads' },
            { label: 'Segments', href: '/segments', icon: Filter, moduleKey: 'segments' },
        ],
    },
    {
        id: 'websites',
        label: 'Websites',
        headerTitle: 'Websites & Pages',
        defaultHref: '/landing-pages',
        icon: LayoutTemplate,
        items: [
            { label: 'Landing Pages', href: '/landing-pages', icon: Globe, moduleKey: 'landing_pages' },
            { label: 'Page Builder', href: '/page-builder', icon: LayoutTemplate, moduleKey: 'page_builder' },
            { label: 'Lead Forms', href: '/lead-forms', icon: ClipboardList, moduleKey: 'lead_forms' },
        ],
    },
    {
        id: 'workspace',
        label: 'Settings',
        headerTitle: 'Workspace & Setup',
        defaultHref: '/settings',
        icon: Settings,
        items: [
            { label: 'Workspace Settings', href: '/settings', icon: Settings },
            { label: 'Onboarding & Guide', href: '/onboarding', icon: BookOpen },
            { label: 'Module Setup', href: '/setup', icon: SlidersHorizontal },
            { label: 'Roles & Access', href: '/roles', icon: ShieldCheck },
            { label: 'Custom Fields', href: '/custom-fields', icon: SlidersHorizontal, moduleKey: 'custom_fields' },
        ],
    },
];

const NAV_DROPDOWN_LINKS: Record<string, NavDropdownLink[]> = {
    '/projects': [
        { label: 'All Projects', href: '/projects', exact: true },
        { label: 'Active Projects', href: '/projects?status=active' },
        { label: 'Planning', href: '/projects?status=planning' },
        { label: 'On Hold', href: '/projects?status=on_hold' },
        { label: 'Completed', href: '/projects?status=completed' },
    ],
    '/tasks': [
        { label: 'All Tasks', href: '/tasks', exact: true },
        { label: 'Assigned to Me', href: '/tasks?mine=1' },
        { label: 'In Progress', href: '/tasks?status=in_progress' },
        { label: 'In Review', href: '/tasks?status=review' },
        { label: 'Backlog', href: '/tasks?status=backlog' },
    ],
    '/tickets': [
        { label: 'All Tickets', href: '/tickets', exact: true },
        { label: 'Assigned to Me', href: '/tickets?mine=1' },
        { label: 'Open Tickets', href: '/tickets?status=open' },
        { label: 'In Progress', href: '/tickets?status=in_progress' },
        { label: 'Urgent Priority', href: '/tickets?priority=urgent' },
    ],
    '/livechat/settings': [
        { label: 'Websites & Installation', href: '/livechat/settings?section=websites' },
        { label: 'General Settings', href: '/livechat/settings?section=general' },
        { label: 'Widget Appearance', href: '/livechat/settings?section=appearance' },
        { label: 'Business Hours', href: '/livechat/settings?section=hours' },
        { label: 'Agent Availability', href: '/livechat/settings?section=agents' },
        { label: 'Routing & Departments', href: '/livechat/settings?section=routing' },
        { label: 'Automated Messages', href: '/livechat/settings?section=messages' },
        { label: 'Notifications & Offline', href: '/livechat/settings?section=notifications' },
        { label: 'Security & Privacy', href: '/livechat/settings?section=security' },
    ],
    '/leads': [
        { label: 'All Open Leads', href: '/leads', exact: true },
        { label: 'New Leads', href: '/leads?lead_status=new' },
        { label: 'Qualified Leads', href: '/leads?lead_status=qualified' },
    ],
    '/deals': [
        { label: 'Pipeline Board', href: '/deals', exact: true },
        { label: 'Proposal Stage', href: '/deals?stage=proposal' },
        { label: 'Negotiation', href: '/deals?stage=negotiation' },
        { label: 'Won Deals', href: '/deals?stage=won' },
    ],
};

export default function AppLayout({
    title,
    subtitle,
    headerIcon,
    headerActions,
    copilotContext = null,
    fullBleed = false,
    children,
}: AppLayoutProps) {
    const pageAllProps = usePage<PageProps>().props as Record<string, unknown>;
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
    const hiddenModules = Array.isArray(pageAllProps.hiddenModules)
        ? (pageAllProps.hiddenModules as string[])
        : [];
    const clientChatWhatsappHidden = hiddenModules.includes(
        'client_chat_whatsapp',
    );
    const currentUrl = usePage().url;

    const visibleSuites = useMemo(() => {
        const enabledMap = moduleSetup?.modules ?? {};
        const isModuleAllowed = (moduleKey?: string, href?: string) => {
            if (clientChatWhatsappHidden && href === '/chat?mode=clients') {
                return false;
            }
            if (moduleKey && hiddenModules.includes(moduleKey)) {
                return false;
            }
            return !moduleKey || enabledMap[moduleKey] !== false;
        };

        return APP_SUITES.map((suite) => ({
            ...suite,
            items: suite.items
                .filter((it) => isModuleAllowed(it.moduleKey, it.href))
                .map((it) => {
                    if (!it.children) return it;
                    const filteredChildren = it.children.filter((ch) =>
                        isModuleAllowed(ch.moduleKey, ch.href),
                    );
                    return {
                        ...it,
                        href: filteredChildren[0]?.href ?? it.href,
                        children: filteredChildren.length > 1 ? filteredChildren : undefined,
                    };
                }),
        })).filter((suite) => suite.items.length > 0);
    }, [moduleSetup?.modules, hiddenModules, clientChatWhatsappHidden]);

    const visibleNavGroups = useMemo(() => {
        return visibleSuites.map((suite) => ({
            label: suite.headerTitle,
            items: suite.items,
        }));
    }, [visibleSuites]);

    const isSetupOrSettings =
        currentUrl.startsWith('/setup') ||
        currentUrl.startsWith('/settings') ||
        currentUrl.startsWith('/roles');
    const [sidebarCollapsed, setSidebarCollapsed] = useState(isSetupOrSettings);
    const [todoOpen, setTodoOpen] = useState(false);
    const [todoInput, setTodoInput] = useState('');
    const [quickTodos, setQuickTodos] = useState<
        Array<{ id: string; text: string; done: boolean }>
    >(() => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = window.localStorage.getItem('modrix_quick_todos');
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.localStorage.setItem('modrix_quick_todos', JSON.stringify(quickTodos));
        }
    }, [quickTodos]);

    const handleAddQuickTodo = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = todoInput.trim();
        if (!trimmed) return;
        setQuickTodos((prev) => [
            { id: `${Date.now()}`, text: trimmed, done: false },
            ...prev,
        ]);
        setTodoInput('');
    };
    const [openSubNavDropdown, setOpenSubNavDropdown] = useState<string | null>(null);
    const [subNavMenuCoords, setSubNavMenuCoords] = useState<{ top: number; left: number } | null>(
        null,
    );
    const [titleMenuOpen, setTitleMenuOpen] = useState(false);
    const subNavDropdownRef = useRef<HTMLDivElement | null>(null);
    const titleMenuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        setOpenSubNavDropdown(null);
        setTitleMenuOpen(false);
    }, [currentUrl]);

    useEffect(() => {
        if (!openSubNavDropdown && !titleMenuOpen) return;
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                openSubNavDropdown &&
                subNavDropdownRef.current &&
                !subNavDropdownRef.current.contains(target)
            ) {
                setOpenSubNavDropdown(null);
            }
            if (titleMenuOpen && titleMenuRef.current && !titleMenuRef.current.contains(target)) {
                setTitleMenuOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpenSubNavDropdown(null);
                setTitleMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [openSubNavDropdown, titleMenuOpen]);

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
    const [chatChooserOpen, setChatChooserOpen] = useState(false);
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
    const [copilotTriggerSeq, setCopilotTriggerSeq] = useState(0);

    useEffect(() => {
        setActiveCopilotContext(copilotContext);
    }, [copilotContext]);

    useEffect(() => {
        const handler = (e: Event) => {
            const custom = e as CustomEvent<CopilotContext | null>;
            if (custom.detail !== undefined) {
                setActiveCopilotContext(custom.detail);
            }
            setCopilotTriggerSeq((n) => n + 1);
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
            const [rawCurrentPath, currentQuery = ''] = currentUrl.split('?');
            const currentPath = rawCurrentPath || '/';
            const [rawHrefPath, hrefQuery = ''] = href.split('?');
            const hrefPath = rawHrefPath || '/';

            const pathMatches = exact
                ? currentPath === hrefPath
                : currentPath === hrefPath || currentPath.startsWith(`${hrefPath}/`);

            if (!pathMatches) return false;

            if (hrefQuery) {
                const currentParams = new URLSearchParams(currentQuery);
                const hrefParams = new URLSearchParams(hrefQuery);
                for (const [key, val] of hrefParams.entries()) {
                    const currentVal = currentParams.get(key);
                    if (currentVal !== val) {
                        if (hrefPath === '/chat' && key === 'mode' && val === 'team' && !currentVal) {
                            continue;
                        }
                        return false;
                    }
                }
            }

            return true;
        },
        [currentUrl],
    );

    const isNavItemActive = useCallback(
        (item: NavItem) => {
            if (isActiveRoute(item.href, item.exact)) return true;
            if (item.children) {
                return item.children.some((ch) => isActiveRoute(ch.href, ch.exact));
            }
            return false;
        },
        [isActiveRoute],
    );

    const navigateSearch = (href: string) => {
        setSearchOpen(false);
        router.visit(href);
    };

    const matchedNavPages = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return [];
        const allItems: NavItem[] = [
            ...visibleNavGroups.flatMap((g) =>
                g.items.flatMap((it) => [
                    it,
                    ...(it.children ?? []).map((ch) => ({
                        label: ch.label,
                        href: ch.href,
                        icon: it.icon,
                    })),
                ]),
            ),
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
                    <Link
                        href="/settings?tab=profile"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <UserIcon className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Profile Settings
                    </Link>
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

    const resolveDefaultSuiteForUrl = useCallback(
        (url: string): string => {
            const path = url.split('?')[0] || '/';
            if (path === '/' || path.startsWith('/onboarding')) return 'home';
            if (path.startsWith('/chat') || path.startsWith('/livechat')) return 'chat';
            if (path.startsWith('/contacts')) return 'contacts';
            if (path.startsWith('/companies')) return 'companies';
            if (path.startsWith('/properties')) return 'properties';
            if (
                path.startsWith('/leads') ||
                path.startsWith('/deals') ||
                path.startsWith('/goals')
            ) {
                return 'sales';
            }
            if (
                path.startsWith('/tickets') ||
                path.startsWith('/projects') ||
                path.startsWith('/tasks') ||
                path.startsWith('/client-portals') ||
                path.startsWith('/media')
            ) {
                return 'delivery';
            }
            if (
                path.startsWith('/automations') ||
                path.startsWith('/sequences') ||
                path.startsWith('/ai/insights') ||
                path.startsWith('/playbooks')
            ) {
                return 'automation';
            }
            if (
                path.startsWith('/landing-pages') ||
                path.startsWith('/page-builder')
            ) {
                return 'websites';
            }
            if (
                path.startsWith('/email-marketing') ||
                path.startsWith('/sms-marketing') ||
                path.startsWith('/ads') ||
                path.startsWith('/segments') ||
                path.startsWith('/email-templates') ||
                path.startsWith('/lead-forms')
            ) {
                return 'marketing';
            }
            if (
                path.startsWith('/products') ||
                path.startsWith('/quotes') ||
                path.startsWith('/invoices') ||
                path.startsWith('/credit-notes') ||
                path.startsWith('/expenses') ||
                path.startsWith('/subscriptions') ||
                path.startsWith('/contracts')
            ) {
                return 'sales';
            }
            if (
                path.startsWith('/settings') ||
                path.startsWith('/setup') ||
                path.startsWith('/roles') ||
                path.startsWith('/custom-fields') ||
                path.startsWith('/import')
            ) {
                return 'workspace';
            }
            return 'sales';
        },
        [],
    );

    const [selectedSuiteId, setSelectedSuiteId] = useState<string>(() => {
        if (typeof window !== 'undefined') {
            const saved = window.sessionStorage.getItem('modrix_active_suite');
            if (saved) return saved;
        }
        return resolveDefaultSuiteForUrl(currentUrl);
    });

    useEffect(() => {
        const currentSuite = visibleSuites.find((s) => s.id === selectedSuiteId);
        const matchesCurrentSuite = currentSuite?.items.some((it) =>
            isNavItemActive(it),
        );
        if (!matchesCurrentSuite) {
            const inferred = resolveDefaultSuiteForUrl(currentUrl);
            setSelectedSuiteId(inferred);
            if (typeof window !== 'undefined') {
                window.sessionStorage.setItem('modrix_active_suite', inferred);
            }
        }
    }, [currentUrl, isNavItemActive, resolveDefaultSuiteForUrl, selectedSuiteId, visibleSuites]);

    const activeSuite = useMemo(() => {
        return (
            visibleSuites.find((s) => s.id === selectedSuiteId) ||
            visibleSuites.find((s) => s.id === resolveDefaultSuiteForUrl(currentUrl)) ||
            visibleSuites[0] ||
            APP_SUITES[0]
        );
    }, [currentUrl, resolveDefaultSuiteForUrl, selectedSuiteId, visibleSuites]);

    const activeNavItem = useMemo(() => {
        return (
            activeSuite.items.find((it) => isNavItemActive(it)) ||
            activeSuite.items[0]
        );
    }, [activeSuite, isNavItemActive]);

    const handleChooseChatMode = (mode: 'team' | 'livechat' | 'clients') => {
        setChatChooserOpen(false);
        setSelectedSuiteId('chat');
        if (typeof window !== 'undefined') {
            window.sessionStorage.setItem('modrix_active_suite', 'chat');
        }
        if (mode === 'livechat') {
            router.visit('/livechat');
            return;
        }
        router.visit(`/chat?mode=${mode}`);
    };

    const handleSelectSuite = (suite: AppSuite, isMobile = false) => {
        if (suite.id === 'chat') {
            if (isMobile) setMobileMenuOpen(false);
            setChatChooserOpen(true);
            return;
        }
        setSelectedSuiteId(suite.id);
        if (typeof window !== 'undefined') {
            window.sessionStorage.setItem('modrix_active_suite', suite.id);
        }
        if (isMobile) setMobileMenuOpen(false);
        const targetHref = suite.items[0]?.href || suite.defaultHref;
        router.visit(targetHref);
    };

    const renderLeftAppRail = (isMobile = false) => {
        return (
            <div className="crm-sidebar flex h-full flex-col items-center justify-between bg-[var(--crm-sidebar-bg)] py-3 text-[var(--crm-sidebar-text)] select-none">
                <div className="no-scrollbar flex w-full flex-col items-center overflow-y-auto px-1">
                    {isMobile && (
                        <div className="mb-2 flex w-full items-center justify-between px-3 py-1">
                            <span className="text-sm font-semibold text-white">
                                {platformBranding?.app_name || 'ModrixCRM'}
                            </span>
                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen(false)}
                                className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                    )}

                    {visibleSuites.map((suite) => {
                        const Icon = suite.icon;
                        const active = activeSuite.id === suite.id;
                        return (
                            <button
                                key={suite.id}
                                type="button"
                                onClick={() => handleSelectSuite(suite, isMobile)}
                                className={`group flex min-h-[77px] w-full shrink-0 flex-col items-center gap-[7px] rounded-lg px-0.5 pt-2 text-center transition ${
                                    active
                                        ? 'text-white'
                                        : 'text-white hover:bg-white/10'
                                }`}
                            >
                                <span
                                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition ${
                                        active
                                            ? 'border-2 border-white text-white'
                                            : 'border border-transparent group-hover:bg-white/10'
                                    }`}
                                >
                                    <Icon className="h-6 w-6" />
                                </span>
                                <span className="max-w-[70px] pb-1 text-center text-[10px] font-semibold leading-[15px]">
                                    {suite.label}
                                </span>
                            </button>
                        );
                    })}

                    {auth.user?.is_superadmin && (
                        <Link
                            href="/superadmin"
                            onClick={() => isMobile && setMobileMenuOpen(false)}
                            className={`group mt-1 flex w-full flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-center transition ${
                                currentUrl.startsWith('/superadmin')
                                    ? 'text-amber-300'
                                    : 'text-amber-300/80 hover:bg-white/10 hover:text-amber-200'
                            }`}
                        >
                            <span
                                className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
                                    currentUrl.startsWith('/superadmin')
                                        ? 'border-2 border-amber-300 bg-amber-400/20'
                                        : 'border border-transparent group-hover:bg-white/10'
                                }`}
                            >
                                <Shield className="h-5 w-5" />
                            </span>
                            <span className="max-w-[64px] text-center text-[10px] font-semibold leading-tight">
                                Super Admin
                            </span>
                        </Link>
                    )}
                </div>
            </div>
        );
    };

    const renderOrgSwitchDropdown = () => {
        if (!orgDropdownOpen) return null;
        return (
            <div className="absolute left-0 top-full z-50 mt-1.5 w-64 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text)] shadow-xl">
                <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                    Switch Workspace
                </div>
                <div className="max-h-52 space-y-0.5 overflow-y-auto">
                    {organizations.map((org) => {
                        const isCurrent = org.id === currentOrg?.id;
                        return (
                            <button
                                key={org.id}
                                type="button"
                                onClick={() => handleSwitchOrg(org.id)}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                                    isCurrent
                                        ? 'bg-[#EEF4FF] font-semibold text-[#102D84]'
                                        : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                }`}
                            >
                                <span className="truncate">{org.name}</span>
                                <PlanBadge plan={org.plan} />
                            </button>
                        );
                    })}
                </div>
                <div className="mt-1 border-t border-[var(--crm-border)] pt-1">
                    <button
                        type="button"
                        onClick={() => {
                            setOrgDropdownOpen(false);
                            setCreateOrgOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        New Workspace
                    </button>
                </div>
            </div>
        );
    };

    const ActiveEntityIcon = activeNavItem?.icon || activeSuite.icon;

    return (
        <div className="min-h-screen overflow-x-clip bg-[var(--crm-canvas)] text-[var(--crm-text)] lg:h-screen lg:overflow-hidden">
            {title && <Head title={title} />}

            <div className="flex min-h-screen lg:h-full">
                {/* Desktop Slim Vertical Left App Rail (75px deep navy) */}
                <aside className="hidden w-[75px] shrink-0 bg-[var(--crm-sidebar-bg)] lg:block lg:h-full">
                    {renderLeftAppRail(false)}
                </aside>

                {/* Mobile Left Rail Drawer */}
                {mobileMenuOpen && (
                    <div className="fixed inset-0 z-50 flex lg:hidden">
                        <div
                            className="fixed inset-0 bg-black/40"
                            onClick={() => setMobileMenuOpen(false)}
                        />
                        <aside className="relative z-10 h-full w-[88px] pb-16 shadow-2xl">
                            {renderLeftAppRail(true)}
                        </aside>
                    </div>
                )}

                {/* Main Content Column */}
                <div className="crm-main-canvas flex min-w-0 flex-1 flex-col bg-[var(--crm-canvas)] lg:h-full lg:overflow-y-auto">
                    {/* Top Global Header + Suite Sub-Navigation Bar */}
                    <header className="sticky top-0 z-30 border-b border-[#E5E5E5] bg-[var(--crm-surface)] shadow-[0_2px_4px_rgba(0,0,0,0.07)] dark:border-[var(--crm-border)]">
                        {/* Row 1: Brand Emblem + Global Search Pill with Ask AI + Utility Bar */}
                        <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-[50px] sm:gap-3 sm:px-4">
                            {/* Left: Mobile Menu + Brand Mark + Workspace Switcher */}
                            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setMobileMenuOpen(true)}
                                    className="shrink-0 rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] lg:hidden"
                                    aria-label="Open menu"
                                >
                                    <Menu className="h-5 w-5" />
                                </button>

                                <Link
                                    href="/"
                                    className="flex shrink-0 items-center gap-2"
                                    title={platformBranding?.app_name || 'ModrixCRM'}
                                >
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
                                            className="h-8 w-8 rounded-full object-contain"
                                        />
                                    ) : (
                                        <div
                                            className="flex h-8 w-8 items-center justify-center rounded-full text-white shadow-xs"
                                            style={{ backgroundColor: 'var(--crm-primary)' }}
                                        >
                                            <Sparkles className="h-4 w-4" />
                                        </div>
                                    )}
                                </Link>

                                <div className="relative min-w-0" ref={orgMenuRef}>
                                    <button
                                        type="button"
                                        onClick={() => setOrgDropdownOpen((o) => !o)}
                                        className="inline-flex max-w-full items-center gap-1 rounded-full border border-transparent px-2 py-1 text-xs font-semibold text-[var(--crm-text)] transition hover:border-[var(--crm-border)] hover:bg-[var(--crm-surface-muted)] sm:gap-1.5 sm:px-2.5"
                                    >
                                        <span className="max-w-[130px] truncate sm:max-w-[150px]">
                                            {currentOrg?.name || 'Workspace'}
                                        </span>
                                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                    </button>
                                    {renderOrgSwitchDropdown()}
                                </div>
                            </div>

                            {/* Center: Pill Search Bar with Embedded "✨ Ask AI <Platform>" Button (Desktop/Tablet) */}
                            <div className="hidden flex-1 items-center justify-center px-2 sm:flex sm:px-4">
                                <div className="flex h-8 w-full max-w-[592px] items-center justify-between rounded-full border border-[#5C5C5C] bg-[var(--crm-surface)] pl-4 pr-[3px] transition focus-within:border-[#0250D9] focus-within:ring-2 focus-within:ring-[#0250D9]/20">
                                    <button
                                        type="button"
                                        onClick={() => setSearchOpen(true)}
                                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13px] text-[#5C5C5C] hover:text-[var(--crm-text)] dark:text-[var(--crm-text-muted)]"
                                    >
                                        <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                                        <span className="truncate">Search...</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setActiveCopilotContext(null);
                                            setCopilotTriggerSeq((n) => n + 1);
                                            setCopilotOpen(true);
                                        }}
                                        className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border border-[#5C5C5C] bg-[var(--crm-surface)] px-4 text-[13px] font-semibold text-[#0250D9] transition hover:border-[#0250D9] hover:bg-[#EEF4FF] dark:text-[#78B0FD] dark:hover:bg-white/10"
                                        title={`Ask AI ${platformBranding?.app_name || 'Modrix Site'}`}
                                    >
                                        <Sparkles className="h-3.5 w-3.5" />
                                        <span className="whitespace-nowrap">
                                            Ask
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {/* Right: Utility Icons */}
                            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setSearchOpen(true)}
                                    title="Search"
                                    aria-label="Search"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5C5C5C] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#0250D9] dark:text-[var(--crm-text-muted)] sm:hidden"
                                >
                                    <Search className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveCopilotContext(null);
                                        setCopilotTriggerSeq((n) => n + 1);
                                        setCopilotOpen(true);
                                    }}
                                    title="Modrix AI Copilot (General Workspace)"
                                    className="hidden h-8 w-8 items-center justify-center rounded-full text-[#5C5C5C] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#0250D9] dark:text-[var(--crm-text-muted)] sm:inline-flex"
                                >
                                    <Sparkles className="h-4 w-4" />
                                </button>
                                <Link
                                    href="/import"
                                    title="Import Data (CSV)"
                                    className="hidden h-8 w-8 items-center justify-center rounded-full text-[#5C5C5C] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#0250D9] dark:text-[var(--crm-text-muted)] md:inline-flex"
                                >
                                    <Upload className="h-4 w-4" />
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => setThemeModalOpen(true)}
                                    title="Customize Theme"
                                    aria-label="Customize Theme"
                                    className="hidden h-8 w-8 items-center justify-center rounded-full text-[#5C5C5C] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#0250D9] dark:text-[var(--crm-text-muted)] sm:inline-flex"
                                >
                                    <Palette className="h-4 w-4" />
                                </button>
                                <Link
                                    href="/setup"
                                    title="Module Setup & Integrations"
                                    className="hidden h-8 w-8 items-center justify-center rounded-full text-[#5C5C5C] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#0250D9] dark:text-[var(--crm-text-muted)] sm:inline-flex"
                                >
                                    <SlidersHorizontal className="h-4 w-4" />
                                </Link>
                                <Link
                                    href="/settings"
                                    title="Workspace Settings"
                                    className="hidden h-8 w-8 items-center justify-center rounded-full text-[#5C5C5C] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#0250D9] dark:text-[var(--crm-text-muted)] sm:inline-flex"
                                >
                                    <Settings className="h-4 w-4" />
                                </Link>

                                {moduleSetup?.modules?.collaboration !== false &&
                                    !hiddenModules.includes('collaboration') && (
                                    <button
                                        type="button"
                                        onClick={() => setChatChooserOpen(true)}
                                        title="Team Chat & Live Support"
                                        aria-label="Team Chat & Collaboration"
                                        className="hidden h-8 w-8 items-center justify-center rounded-full text-[#5C5C5C] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#0250D9] dark:text-[var(--crm-text-muted)] sm:inline-flex"
                                    >
                                        <MessageSquare className="h-4 w-4" />
                                    </button>
                                )}

                                <NotificationBell placement="down-right" tone="canvas" />

                                <div className="relative" ref={userMenuRef}>
                                    <button
                                        type="button"
                                        onClick={() => setUserMenuOpen((o) => !o)}
                                        title={auth.user?.name ?? 'Account'}
                                        className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full text-[11px] font-bold text-white ring-2 ring-white transition hover:opacity-90"
                                        style={{
                                            backgroundColor:
                                                auth.user?.avatar_color || '#032D60',
                                        }}
                                    >
                                        {auth.user?.avatar_url ? (
                                            <img
                                                src={auth.user.avatar_url}
                                                alt={auth.user?.name ?? 'Account'}
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            userInitials
                                        )}
                                    </button>
                                    {renderUserDropdown('down-right')}
                                </div>
                            </div>
                        </div>

                        {/* Row 2: Contextual Suite Sub-Navigation Bar */}
                        <div className="flex h-10 items-center justify-between gap-3 bg-[var(--crm-surface)] px-3 sm:gap-4 sm:px-4">
                            <Link
                                href={activeSuite.defaultHref}
                                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--crm-text)] sm:hidden"
                            >
                                <ArrowLeft className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                <span>{activeSuite.headerTitle}</span>
                            </Link>

                            <div className="no-scrollbar hidden min-w-0 flex-1 items-center gap-6 overflow-x-auto sm:flex">
                                <span className="shrink-0 text-[20px] font-normal text-[#03234D] dark:text-[var(--crm-text)]">
                                    {activeSuite.headerTitle}
                                </span>

                                <nav
                                    aria-label={`${activeSuite.headerTitle} modules`}
                                    className="flex h-10 items-center gap-1"
                                >
                                    {activeSuite.items.slice(0, 10).map((item) => {
                                        const baseHref = item.href.split('?')[0];
                                        const active = isNavItemActive(item);
                                        const itemKey = `${activeSuite.id}-${item.label}-${item.href}`;
                                        const dropdownLinks =
                                            item.children ??
                                            NAV_DROPDOWN_LINKS[item.href] ??
                                            NAV_DROPDOWN_LINKS[baseHref];
                                        const hasDropdown = Boolean(
                                            dropdownLinks && dropdownLinks.length > 0,
                                        );
                                        const isMenuOpen =
                                            hasDropdown && openSubNavDropdown === itemKey;
                                        const activeChild = item.children?.find((ch) =>
                                            isActiveRoute(ch.href, ch.exact),
                                        );
                                        const displayLabel =
                                            activeChild && activeChild.href !== item.href
                                                ? activeChild.label
                                                : item.label;

                                        return (
                                            <div
                                                key={itemKey}
                                                className={`relative inline-flex h-10 shrink-0 items-center border-b-[3px] transition ${
                                                    active
                                                        ? 'border-[#0250D9] font-semibold text-[#0250D9] dark:text-[#78B0FD]'
                                                        : 'border-transparent font-semibold text-[#03234D] hover:border-[#0250D9]/40 hover:bg-[#F3F3F3] dark:text-slate-200 dark:hover:bg-white/5'
                                                }`}
                                            >
                                                <Link
                                                    href={item.href}
                                                    className={`inline-flex h-full items-center text-[13px] ${
                                                        hasDropdown ? 'pl-3 pr-1' : 'px-3'
                                                    }`}
                                                >
                                                    <span>{displayLabel}</span>
                                                </Link>
                                                {hasDropdown && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.preventDefault();
                                                            e.stopPropagation();
                                                            if (isMenuOpen) {
                                                                setOpenSubNavDropdown(null);
                                                                return;
                                                            }
                                                            const rect =
                                                                e.currentTarget.parentElement?.getBoundingClientRect();
                                                            if (rect) {
                                                                setSubNavMenuCoords({
                                                                    top: rect.bottom + 2,
                                                                    left: Math.min(
                                                                        rect.left,
                                                                        window.innerWidth - 224,
                                                                    ),
                                                                });
                                                            }
                                                            setOpenSubNavDropdown(itemKey);
                                                        }}
                                                        aria-label={`${item.label} quick menu`}
                                                        aria-expanded={isMenuOpen}
                                                        className="inline-flex h-full items-center pl-0.5 pr-2.5 text-current opacity-65 transition hover:opacity-100"
                                                    >
                                                        <ChevronDown
                                                            className={`h-3 w-3 transition-transform ${
                                                                isMenuOpen ? 'rotate-180' : ''
                                                            }`}
                                                        />
                                                    </button>
                                                )}

                                                {isMenuOpen && subNavMenuCoords && dropdownLinks && (
                                                    <div
                                                        ref={subNavDropdownRef}
                                                        style={{
                                                            top: `${subNavMenuCoords.top}px`,
                                                            left: `${subNavMenuCoords.left}px`,
                                                        }}
                                                        className="fixed z-50 w-52 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 shadow-xl"
                                                    >
                                                        <div className="border-b border-[var(--crm-border)] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                            {item.label}
                                                        </div>
                                                        <div className="py-1">
                                                            {dropdownLinks.map((subLink) => {
                                                                const subActive = isActiveRoute(
                                                                    subLink.href,
                                                                    subLink.exact ?? subLink.href === item.href,
                                                                );
                                                                return (
                                                                    <Link
                                                                        key={`${itemKey}-${subLink.href}-${subLink.label}`}
                                                                        href={subLink.href}
                                                                        onClick={() =>
                                                                            setOpenSubNavDropdown(
                                                                                null,
                                                                            )
                                                                        }
                                                                        className={`flex items-center justify-between px-3 py-1.5 text-[13px] transition ${
                                                                            subActive
                                                                                ? 'bg-[#EEF4FF] font-semibold text-[#102D84]'
                                                                                : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                                        }`}
                                                                    >
                                                                        <span>{subLink.label}</span>
                                                                    </Link>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}

                                    {activeSuite.items.length > 10 && (() => {
                                        const overflowItems = activeSuite.items.slice(10);
                                        const moreKey = `${activeSuite.id}-__more__`;
                                        const isMoreOpen = openSubNavDropdown === moreKey;
                                        const hasActiveOverflow = overflowItems.some((it) =>
                                            isActiveRoute(it.href, it.exact),
                                        );
                                        const activeOverflowItem = overflowItems.find((it) =>
                                            isActiveRoute(it.href, it.exact),
                                        );

                                        return (
                                            <div
                                                key={moreKey}
                                                className={`relative inline-flex h-10 shrink-0 items-center border-b-[3px] transition ${
                                                    hasActiveOverflow
                                                        ? 'border-[#0250D9] font-semibold text-[#0250D9] dark:text-[#78B0FD]'
                                                        : 'border-transparent font-semibold text-[#03234D] hover:border-[#0250D9]/40 hover:bg-[#F3F3F3] dark:text-slate-200 dark:hover:bg-white/5'
                                                }`}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        if (isMoreOpen) {
                                                            setOpenSubNavDropdown(null);
                                                            return;
                                                        }
                                                        const rect =
                                                            e.currentTarget.parentElement?.getBoundingClientRect();
                                                        if (rect) {
                                                            setSubNavMenuCoords({
                                                                top: rect.bottom + 2,
                                                                left: Math.min(
                                                                    rect.left,
                                                                    window.innerWidth - 224,
                                                                ),
                                                            });
                                                        }
                                                        setOpenSubNavDropdown(moreKey);
                                                    }}
                                                    aria-expanded={isMoreOpen}
                                                    className="inline-flex h-full items-center gap-1 px-3 text-[13px]"
                                                >
                                                    <span>
                                                        {activeOverflowItem
                                                            ? activeOverflowItem.label
                                                            : 'More'}
                                                    </span>
                                                    <ChevronDown
                                                        className={`h-3 w-3 opacity-70 transition-transform ${
                                                            isMoreOpen ? 'rotate-180' : ''
                                                        }`}
                                                    />
                                                </button>

                                                {isMoreOpen && subNavMenuCoords && (
                                                    <div
                                                        ref={subNavDropdownRef}
                                                        style={{
                                                            top: `${subNavMenuCoords.top}px`,
                                                            left: `${subNavMenuCoords.left}px`,
                                                        }}
                                                        className="fixed z-50 w-52 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 shadow-xl"
                                                    >
                                                        <div className="border-b border-[var(--crm-border)] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                            More {activeSuite.headerTitle}
                                                        </div>
                                                        <div className="py-1">
                                                            {overflowItems.map((ovItem) => {
                                                                const OvIcon = ovItem.icon;
                                                                const ovActive = isActiveRoute(
                                                                    ovItem.href,
                                                                    ovItem.exact,
                                                                );
                                                                return (
                                                                    <Link
                                                                        key={`more-${ovItem.href}-${ovItem.label}`}
                                                                        href={ovItem.href}
                                                                        onClick={() =>
                                                                            setOpenSubNavDropdown(null)
                                                                        }
                                                                        className={`flex items-center gap-2 px-3 py-1.5 text-[13px] transition ${
                                                                            ovActive
                                                                                ? 'bg-[#EEF4FF] font-semibold text-[#102D84]'
                                                                                : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                                        }`}
                                                                    >
                                                                        <OvIcon className="h-3.5 w-3.5 opacity-75" />
                                                                        <span>{ovItem.label}</span>
                                                                    </Link>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </nav>
                            </div>

                            <Link
                                href="/setup"
                                title="Customize navigation tabs"
                                className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#444444] transition hover:bg-[#F3F3F3] hover:text-[#102D84] sm:inline-flex"
                            >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                            </Link>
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

                    {/* Enterprise Record / View Header Strip */}
                    {!fullBleed && (title || headerActions) && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6">
                            <div className="flex min-w-0 items-center gap-3">
                                {title && (
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#102D84] text-white shadow-xs">
                                        {headerIcon ? (
                                            <span className="flex h-4 w-4 items-center justify-center text-white [&>svg]:text-white">
                                                {headerIcon}
                                            </span>
                                        ) : (
                                            <ActiveEntityIcon className="h-4 w-4 text-white" />
                                        )}
                                    </div>
                                )}
                                <div className="min-w-0">
                                    {title && (
                                        <h1 className="fluent-page-title truncate text-[20px] font-bold leading-tight tracking-tight text-[var(--crm-text)]">
                                            {title}
                                        </h1>
                                    )}
                                    {subtitle && (
                                        <p className="mt-0.5 truncate text-[12.5px] text-[var(--crm-text-muted)]">
                                            {subtitle}
                                        </p>
                                    )}
                                </div>
                            </div>
                            {headerActions && (
                                <div className="flex flex-wrap items-center gap-2">
                                    {headerActions}
                                </div>
                            )}
                        </div>
                    )}

                    {auth.impersonating && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                            <span>
                                <strong>Impersonation Active:</strong> You are viewing the workspace as{' '}
                                <strong>{auth.user?.name}</strong> ({auth.user?.email}).
                            </span>
                            <button
                                type="button"
                                onClick={() => router.post('/stop-impersonating')}
                                className="rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white transition hover:bg-amber-700"
                            >
                                Return to SuperAdmin
                            </button>
                        </div>
                    )}

                    {/* Page Body */}
                    <main
                        className={
                            fullBleed
                                ? 'flex flex-1 flex-col px-2 pb-24 sm:px-[17px] lg:pb-[37px]'
                                : 'flex-1 px-3 py-3 pb-24 sm:px-6 sm:py-4 lg:pb-14'
                        }
                    >
                        {children}
                    </main>
                </div>
            </div>

            {/* Bottom Utility Status Bar (Redesigned To Do List) */}
            <div className="fixed inset-x-0 bottom-0 z-30 hidden h-[37px] items-center justify-between border-t border-[#C9C9C9] bg-[var(--crm-surface)] px-1.5 text-[13px] shadow-[0_-2px_4px_rgba(0,0,0,0.08)] text-[var(--crm-text)] lg:left-[75px] lg:flex">
                <div className="relative flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => setTodoOpen((prev) => !prev)}
                        className={`inline-flex items-center gap-2 rounded-md px-2 py-1 font-semibold transition ${
                            todoOpen
                                ? 'bg-[#102D84] text-white'
                                : 'text-[#5C5C5C] dark:text-[var(--crm-text)] hover:bg-[#EEF4FF] hover:text-[#102D84]'
                        }`}
                    >
                        <CheckSquare className="h-3.5 w-3.5" />
                        <span>To Do List</span>
                        <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                                todoOpen
                                    ? 'bg-white/20 text-white'
                                    : 'bg-[#EEF4FF] text-[#102D84]'
                            }`}
                        >
                            {quickTodos.filter((t) => !t.done).length}
                        </span>
                    </button>

                    <Link
                        href="/tasks"
                        className="text-[11.5px] font-medium text-[var(--crm-text-muted)] transition hover:text-[#102D84] hover:underline"
                    >
                        Open My Tasks &rarr;
                    </Link>

                    {todoOpen && (
                        <div className="absolute bottom-11 left-0 z-50 w-80 overflow-hidden rounded-xl border border-[#D8DDE6] bg-[var(--crm-surface)] shadow-xl">
                            <div className="flex items-center justify-between border-b border-[var(--crm-border)] bg-[#F8FAFC] px-3.5 py-2.5">
                                <div className="flex items-center gap-2">
                                    <CheckSquare className="h-4 w-4 text-[#102D84]" />
                                    <span className="text-[13px] font-semibold text-[#181818]">
                                        Quick To-Do List
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Link
                                        href="/tasks"
                                        onClick={() => setTodoOpen(false)}
                                        className="text-[11px] font-semibold text-[#102D84] hover:underline"
                                    >
                                        All Tasks
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => setTodoOpen(false)}
                                        className="rounded p-0.5 text-[#747474] hover:bg-[#E5E7EB]"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>

                            <form
                                onSubmit={handleAddQuickTodo}
                                className="flex items-center gap-1.5 border-b border-[var(--crm-border)] p-2.5"
                            >
                                <input
                                    type="text"
                                    value={todoInput}
                                    onChange={(e) => setTodoInput(e.target.value)}
                                    placeholder="Add a quick to-do..."
                                    className="h-8 flex-1 rounded-lg border border-[#D8DDE6] bg-white px-2.5 text-[12.5px] text-[#181818] placeholder-[#747474] focus:border-[#102D84] focus:outline-none"
                                />
                                <button
                                    type="submit"
                                    className="inline-flex h-8 items-center rounded-lg bg-[#102D84] px-3 text-[12px] font-semibold text-white hover:bg-[#0B2060]"
                                >
                                    Add
                                </button>
                            </form>

                            <div className="max-h-60 divide-y divide-[#E5E7EB] overflow-y-auto">
                                {quickTodos.length === 0 ? (
                                    <div className="px-4 py-6 text-center text-[12px] text-[#747474]">
                                        No quick to-dos yet. Add one above or open My Tasks.
                                    </div>
                                ) : (
                                    quickTodos.map((item) => (
                                        <div
                                            key={item.id}
                                            className="flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-[#F8FAFC]"
                                        >
                                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                                <input
                                                    type="checkbox"
                                                    checked={item.done}
                                                    onChange={() =>
                                                        setQuickTodos((prev) =>
                                                            prev.map((t) =>
                                                                t.id === item.id
                                                                    ? { ...t, done: !t.done }
                                                                    : t,
                                                            ),
                                                        )
                                                    }
                                                    className="h-3.5 w-3.5 rounded border-[#D8DDE6] text-[#102D84] focus:ring-[#102D84]"
                                                />
                                                <span
                                                    className={`truncate text-[12.5px] ${
                                                        item.done
                                                            ? 'text-[#747474] line-through'
                                                            : 'text-[#181818]'
                                                    }`}
                                                >
                                                    {item.text}
                                                </span>
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setQuickTodos((prev) =>
                                                        prev.filter((t) => t.id !== item.id),
                                                    )
                                                }
                                                className="rounded p-1 text-[#747474] hover:bg-rose-50 hover:text-rose-600"
                                                title="Remove"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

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

            {/* Chat Mode Chooser Modal */}
            <Modal
                open={chatChooserOpen}
                onClose={() => setChatChooserOpen(false)}
                title="Choose Chat Workspace"
                subtitle="Who would you like to chat with?"
                maxWidth="lg"
            >
                <div className={`grid grid-cols-1 gap-3.5 ${clientChatWhatsappHidden ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                    <button
                        type="button"
                        onClick={() => handleChooseChatMode('team')}
                        className="group flex flex-col items-start rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 text-left transition hover:border-[var(--crm-primary)] hover:bg-[var(--crm-surface-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]"
                    >
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--crm-primary)]/10 text-[var(--crm-primary)] transition group-hover:bg-[var(--crm-primary)] group-hover:text-[var(--crm-primary-fg)]">
                            <MessageSquare className="h-5 w-5" />
                        </div>
                        <div className="mt-3.5 flex w-full items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Chat with Your Team
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--crm-primary)]" />
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--crm-text-muted)]">
                            Internal staff channels, direct messages, file sharing &amp; @mentions.
                        </p>
                    </button>

                    <button
                        type="button"
                        onClick={() => handleChooseChatMode('livechat')}
                        className="group flex flex-col items-start rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 text-left transition hover:border-emerald-600 hover:bg-[var(--crm-surface-muted)] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 transition group-hover:bg-emerald-600 group-hover:text-white dark:text-emerald-400">
                            <LifeBuoy className="h-5 w-5" />
                        </div>
                        <div className="mt-3.5 flex w-full items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Website Visitor Live Chat
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--crm-text-muted)]">
                            Real-time website visitor support, embeddable widgets, routing &amp; AI handover.
                        </p>
                    </button>

                    {!clientChatWhatsappHidden && (
                    <button
                        type="button"
                        onClick={() => handleChooseChatMode('clients')}
                        className="group flex flex-col items-start rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 text-left transition hover:border-emerald-600 hover:bg-[var(--crm-surface-muted)] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 transition group-hover:bg-emerald-600 group-hover:text-white dark:text-emerald-400">
                            <Phone className="h-5 w-5" />
                        </div>
                        <div className="mt-3.5 flex w-full items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Chat with Clients (WhatsApp)
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--crm-text-muted)]">
                            Message CRM clients directly via your workspace WhatsApp Business number.
                        </p>
                    </button>
                    )}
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
                autoSummarize={Boolean(activeCopilotContext?.autoSummarize)}
                triggerSeq={copilotTriggerSeq}
                onSwitchToGeneral={() => setActiveCopilotContext(null)}
            />
        </div>
    );
}
