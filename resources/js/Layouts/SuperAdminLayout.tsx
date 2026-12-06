import React, { useEffect, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertCircle,
    ArrowLeft,
    Building2,
    CheckCircle2,
    Cloud,
    CreditCard,
    Globe,
    Layers,
    LayoutDashboard,
    LayoutTemplate,
    LogOut,
    Mail,
    Menu,
    PackageCheck,
    Settings,
    ShieldAlert,
    Sparkles,
    Users,
    X,
} from 'lucide-react';
import Badge from '@/Components/Badge';
import type { PageProps } from '@/types';

export interface SuperAdminLayoutProps {
    title?: string;
    subtitle?: string;
    headerIcon?: React.ReactNode;
    headerActions?: React.ReactNode;
    activeSettingsTab?: string;
    children: React.ReactNode;
}

interface NavItem {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    match: (path: string, tab: string | null) => boolean;
}

const navGroups: Array<{ label: string; items: NavItem[] }> = [
    {
        label: 'Platform',
        items: [
            {
                label: 'Overview',
                href: '/superadmin',
                icon: LayoutDashboard,
                match: (path) => path === '/superadmin',
            },
            {
                label: 'Workspaces',
                href: '/superadmin/workspaces',
                icon: Building2,
                match: (path) => path.startsWith('/superadmin/workspaces'),
            },
            {
                label: 'Users',
                href: '/superadmin/users',
                icon: Users,
                match: (path) => path.startsWith('/superadmin/users'),
            },
            {
                label: 'Audit & System Health',
                href: '/superadmin/audit',
                icon: Activity,
                match: (path) => path.startsWith('/superadmin/audit'),
            },
            {
                label: 'System & Updates',
                href: '/superadmin/system',
                icon: PackageCheck,
                match: (path) => path.startsWith('/superadmin/system'),
            },
            {
                label: 'Website & Page Builder',
                href: '/superadmin/landing-page',
                icon: LayoutTemplate,
                match: (path) => path.startsWith('/superadmin/landing-page'),
            },
        ],
    },
    {
        label: 'Configuration',
        items: [
            {
                label: 'General & Logo',
                href: '/superadmin/settings?tab=general',
                icon: Settings,
                match: (path, tab) =>
                    path.startsWith('/superadmin/settings') &&
                    (!tab || tab === 'general' || tab === 'branding'),
            },
            {
                label: 'SMTP Mail',
                href: '/superadmin/settings?tab=smtp',
                icon: Mail,
                match: (path, tab) =>
                    path.startsWith('/superadmin/settings') && tab === 'smtp',
            },
            {
                label: 'Payment Gateways',
                href: '/superadmin/settings?tab=payment',
                icon: CreditCard,
                match: (path, tab) =>
                    path.startsWith('/superadmin/settings') && tab === 'payment',
            },
            {
                label: 'Plans & Pricing',
                href: '/superadmin/settings?tab=plans',
                icon: Layers,
                match: (path, tab) =>
                    path.startsWith('/superadmin/settings') && tab === 'plans',
            },
            {
                label: 'Cloudflare & Domains',
                href: '/superadmin/settings?tab=cloudflare',
                icon: Cloud,
                match: (path, tab) =>
                    path.startsWith('/superadmin/settings') && tab === 'cloudflare',
            },
            {
                label: 'Modules & Visibility',
                href: '/superadmin/settings?tab=modules',
                icon: Globe,
                match: (path, tab) =>
                    path.startsWith('/superadmin/settings') && tab === 'modules',
            },
        ],
    },
];

export default function SuperAdminLayout({
    title,
    subtitle,
    headerIcon,
    headerActions,
    activeSettingsTab,
    children,
}: SuperAdminLayoutProps) {
    const { auth, flash, platformBranding, appVersion } = usePage<PageProps>().props;
    const currentUrl = usePage().url;

    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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

    const [path, queryString = ''] = currentUrl.split('?');
    const searchParams = new URLSearchParams(queryString);
    const currentTab = activeSettingsTab ?? searchParams.get('tab');

    const platformName = platformBranding?.app_name || 'ModrixCRM';
    const sidebarLogo =
        platformBranding?.dark_logo_url || platformBranding?.logo_url || null;
    const topbarLogo =
        platformBranding?.logo_url || platformBranding?.dark_logo_url || null;

    const userInitials = (auth.user?.name ?? 'SA')
        .split(' ')
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    const handleLogout = () => {
        router.post('/logout');
    };

    const renderSidebar = (isMobile = false) => (
        <div className="crm-sidebar flex h-full flex-col bg-[var(--crm-sidebar-bg)] text-[var(--crm-sidebar-text)]">
            {/* Brand */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4">
                <Link
                    href="/superadmin"
                    onClick={() => isMobile && setMobileMenuOpen(false)}
                    className="flex min-w-0 items-center gap-2.5"
                >
                    {sidebarLogo ? (
                        <img
                            src={sidebarLogo}
                            alt={platformName}
                            className="h-7 max-w-[130px] shrink-0 rounded-md object-contain"
                        />
                    ) : (
                        <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
                            style={{ backgroundColor: 'var(--crm-accent)' }}
                        >
                            <Sparkles className="h-4 w-4" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <div className="truncate text-[14px] font-semibold tracking-tight text-[var(--crm-sidebar-text)]">
                            {platformName}
                        </div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                            Super Admin
                        </div>
                    </div>
                </Link>

                {isMobile && (
                    <button
                        type="button"
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-lg p-1.5 text-[var(--crm-sidebar-muted)] transition hover:bg-[var(--crm-sidebar-surface)] hover:text-[var(--crm-sidebar-text)]"
                        aria-label="Close menu"
                    >
                        <X className="h-5 w-5" />
                    </button>
                )}
            </div>

            {/* Navigation */}
            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
                {navGroups.map((group) => (
                    <div key={group.label} className="space-y-1">
                        <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-sidebar-muted)] opacity-75">
                            {group.label}
                        </div>
                        {group.items.map((item) => {
                            const Icon = item.icon;
                            const active = item.match(path || '/superadmin', currentTab);
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => isMobile && setMobileMenuOpen(false)}
                                    className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition ${
                                        active
                                            ? 'bg-[var(--crm-sidebar-surface)] font-semibold text-[var(--crm-sidebar-text)]'
                                            : 'font-medium text-[var(--crm-sidebar-muted)] hover:bg-[var(--crm-sidebar-surface)]/55 hover:text-[var(--crm-sidebar-text)]'
                                    }`}
                                >
                                    <Icon
                                        className={`h-4 w-4 shrink-0 ${
                                            active
                                                ? 'text-[var(--crm-sidebar-text)]'
                                                : 'text-[var(--crm-sidebar-muted)] group-hover:text-[var(--crm-sidebar-text)]'
                                        }`}
                                    />
                                    <span className="truncate">{item.label}</span>
                                    {item.href === '/superadmin/system' && appVersion?.update_pending && (
                                        <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-amber-950">
                                            Update
                                        </span>
                                    )}
                                </Link>
                            );
                        })}
                    </div>
                ))}
            </nav>

            {/* Footer */}
            <div className="mt-auto space-y-2 border-t border-white/10 p-3">
                {appVersion?.version && (
                    <Link
                        href="/superadmin/system"
                        className="block px-2 text-[11.5px] text-[var(--crm-sidebar-muted)] hover:text-[var(--crm-sidebar-text)]"
                    >
                        Version {appVersion.version}
                    </Link>
                )}
                <Link
                    href="/"
                    onClick={() => isMobile && setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg bg-[var(--crm-sidebar-surface)]/80 px-3 py-2 text-xs font-medium text-[var(--crm-sidebar-text)] transition hover:bg-[var(--crm-sidebar-surface)]"
                >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                    <span>Back to CRM Workspace</span>
                </Link>

                <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                        <div
                            className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md text-[11px] font-semibold text-white"
                            style={{
                                backgroundColor: auth.user?.avatar_color || '#6366F1',
                            }}
                        >
                            {auth.user?.avatar_url ? (
                                <img
                                    src={auth.user.avatar_url}
                                    alt={auth.user?.name ?? 'Superadmin'}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                userInitials
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-[var(--crm-sidebar-text)]">
                                {auth.user?.name}
                            </div>
                            <div className="truncate text-[10px] text-[var(--crm-sidebar-muted)]">
                                {auth.user?.email}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        title="Sign Out"
                        className="rounded-lg p-1.5 text-[var(--crm-sidebar-muted)] transition hover:bg-[var(--crm-sidebar-surface)] hover:text-rose-400"
                    >
                        <LogOut className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen overflow-x-clip bg-[var(--crm-canvas)] text-[var(--crm-text)] lg:h-screen lg:overflow-hidden">
            {title && <Head title={`${title} — Super Admin`} />}

            <div className="flex min-h-screen lg:h-full">
                {/* Desktop Sidebar */}
                <aside className="hidden w-[250px] shrink-0 bg-[var(--crm-sidebar-bg)] lg:block lg:h-full">
                    {renderSidebar(false)}
                </aside>

                {/* Mobile Sidebar Drawer */}
                {mobileMenuOpen && (
                    <div className="fixed inset-0 z-50 flex lg:hidden">
                        <div
                            className="fixed inset-0 bg-black/50"
                            onClick={() => setMobileMenuOpen(false)}
                        />
                        <aside className="relative z-10 h-full w-72 max-w-[85vw]">
                            {renderSidebar(true)}
                        </aside>
                    </div>
                )}

                {/* Main Content Area */}
                <div className="crm-main-canvas flex min-w-0 flex-1 flex-col bg-[var(--crm-canvas)] lg:h-full lg:overflow-y-auto">
                    {/* Top Bar */}
                    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 sm:px-6">
                        <div className="flex min-w-0 items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen(true)}
                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] lg:hidden"
                                aria-label="Open menu"
                            >
                                <Menu className="h-5 w-5" />
                            </button>

                            <Link
                                href="/superadmin"
                                className="flex items-center gap-2 lg:hidden"
                            >
                                {topbarLogo ? (
                                    <img
                                        src={topbarLogo}
                                        alt={platformName}
                                        className="h-6 max-w-[110px] rounded object-contain"
                                    />
                                ) : (
                                    <span className="text-sm font-semibold text-[var(--crm-text)]">
                                        {platformName}
                                    </span>
                                )}
                            </Link>

                            <div className="hidden items-center gap-2 sm:flex">
                                <Badge variant="amber" size="md" dot>
                                    <ShieldAlert className="h-3 w-3" />
                                    Platform Control Plane
                                </Badge>
                                {platformBranding?.base_domain && (
                                    <span className="text-xs text-[var(--crm-text-muted)]">
                                        Base domain:{' '}
                                        <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--crm-text)]">
                                            {platformBranding.base_domain}
                                        </code>
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                            <Link
                                href="/"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Back to CRM Workspace</span>
                                <span className="sm:hidden">CRM</span>
                            </Link>

                            <div className="hidden items-center gap-2 border-l border-[var(--crm-border)] pl-3 sm:flex">
                                <div
                                    className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-md text-[11px] font-semibold text-white"
                                    style={{
                                        backgroundColor: auth.user?.avatar_color || '#6366F1',
                                    }}
                                >
                                    {auth.user?.avatar_url ? (
                                        <img
                                            src={auth.user.avatar_url}
                                            alt={auth.user?.name ?? 'Superadmin'}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        userInitials
                                    )}
                                </div>
                                <div className="text-xs leading-tight">
                                    <div className="font-medium text-[var(--crm-text)]">
                                        {auth.user?.name}
                                    </div>
                                    <div className="text-[10px] text-[var(--crm-text-muted)]">
                                        Superadmin
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className="ml-1 rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                                    title="Sign Out"
                                >
                                    <LogOut className="h-4 w-4" />
                                </button>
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

                    {/* Page Header */}
                    {(title || headerActions) && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-5 sm:px-6">
                            <div className="min-w-0">
                                {title && (
                                    <div className="flex items-center gap-2">
                                        {headerIcon && (
                                            <span className="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--crm-text)]">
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

                    {/* Main Content */}
                    <main className="flex-1 px-4 py-5 pb-12 sm:px-6">
                        {children}
                    </main>
                </div>
            </div>
        </div>
    );
}
