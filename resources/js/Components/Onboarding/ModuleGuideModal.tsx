import React, { useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import {
    ArrowRight,
    BookOpen,
    Check,
    CheckCircle2,
    ExternalLink,
    Lightbulb,
    Lock,
    Search,
    Sparkles,
    X,
} from 'lucide-react';
import {
    MODULE_GUIDE_CATALOG,
    MODULE_SUITES,
    getModuleCatalogItem,
    type ModuleCatalogItem,
    type ModuleKey,
    type ModuleSuiteId,
} from '@/lib/moduleGuideCatalog';

interface ModuleGuideModalProps {
    show: boolean;
    onClose: () => void;
    initialModuleKey?: string | null;
    enabledModules?: Record<string, boolean>;
    onToggleModule?: (key: ModuleKey, next: boolean) => void;
    canToggle?: boolean;
    planGates?: Record<string, boolean>;
    hiddenModules?: string[];
}

export default function ModuleGuideModal({
    show,
    onClose,
    initialModuleKey,
    enabledModules = {},
    onToggleModule,
    canToggle = false,
    planGates = {},
    hiddenModules = [],
}: ModuleGuideModalProps) {
    const [search, setSearch] = useState('');
    const [suiteFilter, setSuiteFilter] = useState<'all' | ModuleSuiteId>('all');
    const [selectedKey, setSelectedKey] = useState<ModuleKey>(
        (initialModuleKey as ModuleKey) || 'contacts',
    );

    React.useEffect(() => {
        if (show && initialModuleKey) {
            const exists = MODULE_GUIDE_CATALOG.some((m) => m.key === initialModuleKey);
            if (exists) {
                setSelectedKey(initialModuleKey as ModuleKey);
            }
        }
    }, [show, initialModuleKey]);

    const visibleModules = useMemo(() => {
        return MODULE_GUIDE_CATALOG.filter((m) => !hiddenModules.includes(m.key));
    }, [hiddenModules]);

    const filteredModules = useMemo(() => {
        const q = search.trim().toLowerCase();
        return visibleModules.filter((m) => {
            if (suiteFilter !== 'all' && m.suite !== suiteFilter) return false;
            if (!q) return true;
            return (
                m.name.toLowerCase().includes(q) ||
                m.tagline.toLowerCase().includes(q) ||
                m.bestFor.some((b) => b.toLowerCase().includes(q)) ||
                m.keyFeatures.some((f) => f.toLowerCase().includes(q))
            );
        });
    }, [visibleModules, suiteFilter, search]);

    const activeModule: ModuleCatalogItem =
        visibleModules.find((m) => m.key === selectedKey) ??
        filteredModules[0] ??
        MODULE_GUIDE_CATALOG[0];

    if (!show || !activeModule) return null;

    const isLockedByPlan = Boolean(
        activeModule.planGateKey &&
            Object.prototype.hasOwnProperty.call(planGates, activeModule.planGateKey) &&
            planGates[activeModule.planGateKey] === false,
    );
    const isEnabled = Boolean(enabledModules[activeModule.key]) && !isLockedByPlan;
    const ActiveIcon = activeModule.icon;

    return (
        <div
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-3 backdrop-blur-[5px] sm:p-6"
            onClick={onClose}
        >
            <div
                className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Top Header */}
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]">
                            <BookOpen className="h-4 w-4" />
                        </span>
                        <div>
                            <h2 className="text-[15px] font-bold text-[var(--crm-text)]">
                                ModrixCRM Interactive Module Guide & Tour
                            </h2>
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                Explore what each module does, step-by-step workflows, connected features, and quick-launch links.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        aria-label="Close module guide"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Body Split Pane */}
                <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
                    {/* Left Module Directory */}
                    <div className="flex min-h-0 flex-col border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 md:col-span-4 md:border-r md:border-b-0">
                        <div className="space-y-2.5 border-b border-[var(--crm-border)] p-3">
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search modules, workflows..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pr-3 pl-8 text-[12.5px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>
                            <div className="flex flex-wrap gap-1">
                                <button
                                    type="button"
                                    onClick={() => setSuiteFilter('all')}
                                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                                        suiteFilter === 'all'
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    All ({visibleModules.length})
                                </button>
                                {MODULE_SUITES.map((s) => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => setSuiteFilter(s.id)}
                                        className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                                            suiteFilter === s.id
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        {s.label.split(',')[0]}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
                            {filteredModules.map((mod) => {
                                const Icon = mod.icon;
                                const selected = mod.key === activeModule.key;
                                const locked = Boolean(
                                    mod.planGateKey &&
                                        Object.prototype.hasOwnProperty.call(planGates, mod.planGateKey) &&
                                        planGates[mod.planGateKey] === false,
                                );
                                const on = Boolean(enabledModules[mod.key]) && !locked;

                                return (
                                    <button
                                        key={mod.key}
                                        type="button"
                                        onClick={() => setSelectedKey(mod.key)}
                                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                                            selected
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                                : 'hover:bg-[var(--crm-surface)] text-[var(--crm-text)]'
                                        }`}
                                    >
                                        <span className="flex min-w-0 items-center gap-2.5">
                                            <span
                                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                                                    selected
                                                        ? 'bg-white/15 text-white'
                                                        : mod.accentClass
                                                }`}
                                            >
                                                <Icon className="h-3.5 w-3.5" />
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

                                        {locked ? (
                                            <Lock
                                                className={`h-3.5 w-3.5 shrink-0 ${
                                                    selected ? 'text-amber-200' : 'text-amber-500'
                                                }`}
                                            />
                                        ) : on ? (
                                            <span
                                                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                    selected
                                                        ? 'bg-emerald-400/25 text-white'
                                                        : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                                                }`}
                                            >
                                                <Check className="h-2.5 w-2.5" />
                                                Active
                                            </span>
                                        ) : (
                                            <span
                                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                                    selected
                                                        ? 'bg-white/15 text-white/80'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                Off
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                            {filteredModules.length === 0 && (
                                <div className="p-6 text-center text-[12.5px] text-[var(--crm-text-muted)]">
                                    No modules matched &ldquo;{search}&rdquo;.
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Detailed Guide View */}
                    <div className="min-h-0 overflow-y-auto p-5 sm:p-6 md:col-span-8">
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--crm-border)] pb-5">
                            <div className="flex items-start gap-3.5">
                                <span
                                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${activeModule.accentClass}`}
                                >
                                    <ActiveIcon className="h-6 w-6" />
                                </span>
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="rounded-md bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                            {activeModule.suiteLabel}
                                        </span>
                                        {activeModule.coreEssential && (
                                            <span className="rounded-md bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                                Core Essential
                                            </span>
                                        )}
                                        {isLockedByPlan && (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                                <Lock className="h-3 w-3" />
                                                Plan Upgrade Required
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="mt-1 text-xl font-bold text-[var(--crm-text)]">
                                        {activeModule.name}
                                    </h3>
                                    <p className="mt-0.5 text-[13.5px] text-[var(--crm-text-muted)]">
                                        {activeModule.tagline}
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {canToggle && onToggleModule && !isLockedByPlan && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            onToggleModule(activeModule.key, !isEnabled)
                                        }
                                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition ${
                                            isEnabled
                                                ? 'border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                                                : 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] hover:opacity-90'
                                        }`}
                                    >
                                        <CheckCircle2 className="h-4 w-4" />
                                        {isEnabled ? 'Enabled in Workspace' : 'Enable This Module'}
                                    </button>
                                )}
                                {isEnabled && (
                                    <Link
                                        href={activeModule.href}
                                        onClick={onClose}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Open Module
                                        <ExternalLink className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    </Link>
                                )}
                            </div>
                        </div>

                        {/* Overview & Best For */}
                        <div className="mt-5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/45 p-4">
                            <div className="text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                What This Module Does
                            </div>
                            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--crm-text)]">
                                {activeModule.overview}
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                <span className="text-[11.5px] font-semibold text-[var(--crm-text-muted)]">
                                    Ideal for:
                                </span>
                                {activeModule.bestFor.map((tag) => (
                                    <span
                                        key={tag}
                                        className="rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--crm-text)]"
                                    >
                                        {tag}
                                    </span>
                                ))}
                            </div>
                        </div>

                        {/* Key Features */}
                        <div className="mt-5">
                            <h4 className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--crm-text)]">
                                <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                                Key Capabilities Included
                            </h4>
                            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {activeModule.keyFeatures.map((feat) => (
                                    <div
                                        key={feat}
                                        className="flex items-start gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3"
                                    >
                                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                        <span className="text-[12.5px] leading-snug text-[var(--crm-text)]">
                                            {feat}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Step-by-Step How to Use Guide */}
                        <div className="mt-6">
                            <h4 className="text-[13px] font-bold text-[var(--crm-text)]">
                                Step-by-Step Quick-Start Guide
                            </h4>
                            <div className="mt-2.5 space-y-2.5">
                                {activeModule.howItWorks.map((step, idx) => (
                                    <div
                                        key={step.title}
                                        className="flex items-start gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5"
                                    >
                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--crm-primary)] text-[11.5px] font-bold text-[var(--crm-primary-fg)]">
                                            {idx + 1}
                                        </span>
                                        <div>
                                            <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                {step.title}
                                            </div>
                                            <p className="mt-0.5 text-[12.5px] text-[var(--crm-text-muted)]">
                                                {step.detail}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Pro Tip */}
                        <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 p-3.5">
                            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                            <div className="text-[12.5px] text-[var(--crm-text)]">
                                <span className="font-bold">Pro Tip: </span>
                                {activeModule.proTip}
                            </div>
                        </div>

                        {/* Connected Modules */}
                        {activeModule.connectedModules.length > 0 && (
                            <div className="mt-5 border-t border-[var(--crm-border)] pt-4">
                                <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Works Seamlessly With
                                </div>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {activeModule.connectedModules.map((connKey) => {
                                        const conn = getModuleCatalogItem(connKey);
                                        if (!conn || hiddenModules.includes(conn.key)) return null;
                                        const ConnIcon = conn.icon;
                                        return (
                                            <button
                                                key={conn.key}
                                                type="button"
                                                onClick={() => setSelectedKey(conn.key)}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <ConnIcon className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                {conn.name}
                                                <ArrowRight className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
