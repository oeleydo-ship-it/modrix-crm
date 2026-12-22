import { useEffect, useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { Check, CheckCircle2, Lightbulb, Lock, Search } from 'lucide-react';
import Modal from '@/Components/Modal';
import { FormSection, recordButtonClass, recordInputClass } from '@/Components/RecordForm';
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

const secondaryButton = `${recordButtonClass} border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] hover:bg-[var(--list-hover)]`;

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
    const [selectedKey, setSelectedKey] = useState<ModuleKey>((initialModuleKey as ModuleKey) || 'contacts');

    useEffect(() => {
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
        visibleModules.find((m) => m.key === selectedKey) ?? filteredModules[0] ?? MODULE_GUIDE_CATALOG[0];

    if (!show || !activeModule) return null;

    const isLocked = (module: ModuleCatalogItem) =>
        Boolean(module.planGateKey && planGates[module.planGateKey] === false);
    const isOn = (module: ModuleCatalogItem) => Boolean(enabledModules[module.key]) && !isLocked(module);

    const locked = isLocked(activeModule);
    const enabled = isOn(activeModule);
    const ActiveIcon = activeModule.icon;
    const connected = activeModule.connectedModules
        .map((key) => getModuleCatalogItem(key))
        .filter((module): module is ModuleCatalogItem => Boolean(module && !hiddenModules.includes(module.key)));

    const statusOf = (module: ModuleCatalogItem) =>
        isLocked(module) ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-[#8C4B02] dark:text-amber-300">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Upgrade
            </span>
        ) : isOn(module) ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-[#2E844A] dark:text-emerald-400">
                <Check className="h-3 w-3" aria-hidden="true" />
                Active
            </span>
        ) : (
            <span className="shrink-0 text-[12px] text-[var(--list-muted)]">Off</span>
        );

    const suites = MODULE_SUITES.map((suite) => ({
        ...suite,
        modules: filteredModules.filter((module) => module.suite === suite.id),
    })).filter((suite) => suite.modules.length > 0);

    return (
        <Modal
            open
            onClose={onClose}
            title="Module Guide"
            maxWidth="wide"
            flush
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Close
                    </button>
                    {canToggle && onToggleModule && !locked && (
                        <button
                            type="button"
                            onClick={() => onToggleModule(activeModule.key, !enabled)}
                            className={secondaryButton}
                        >
                            {enabled ? 'Turn Off' : 'Turn On'}
                        </button>
                    )}
                    {enabled && (
                        <Link
                            href={activeModule.href}
                            onClick={onClose}
                            className={`${recordButtonClass} border-transparent bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] hover:opacity-90`}
                        >
                            Open Module
                        </Link>
                    )}
                </>
            }
        >
            <div className="flex h-[74vh] min-h-0 flex-col md:flex-row">
                {/* On a phone the list of modules is one select, so the guide keeps the room. */}
                <div className="border-b border-[var(--crm-border)] p-3 md:hidden">
                    <select
                        aria-label="Module"
                        value={activeModule.key}
                        onChange={(e) => setSelectedKey(e.target.value as ModuleKey)}
                        className={recordInputClass}
                    >
                        {MODULE_SUITES.map((suite) => (
                            <optgroup key={suite.id} label={suite.label}>
                                {visibleModules
                                    .filter((module) => module.suite === suite.id)
                                    .map((module) => (
                                        <option key={module.key} value={module.key}>
                                            {module.name}
                                        </option>
                                    ))}
                            </optgroup>
                        ))}
                    </select>
                </div>

                <div className="hidden w-[340px] shrink-0 flex-col border-r border-[var(--crm-border)] md:flex">
                    <div className="space-y-2 border-b border-[var(--crm-border)] p-4">
                        <div className="relative">
                            <Search
                                className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--list-muted)]"
                                aria-hidden="true"
                            />
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                aria-label="Search modules"
                                placeholder="Search modules..."
                                className={`${recordInputClass} !pl-8`}
                            />
                        </div>
                        <select
                            aria-label="Area"
                            value={suiteFilter}
                            onChange={(e) => setSuiteFilter(e.target.value as 'all' | ModuleSuiteId)}
                            className={recordInputClass}
                        >
                            <option value="all">{`All areas (${visibleModules.length})`}</option>
                            {MODULE_SUITES.map((suite) => (
                                <option key={suite.id} value={suite.id}>
                                    {suite.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto pb-3">
                        {suites.map((suite) => (
                            <section key={suite.id}>
                                <h3 className="px-4 pb-1 pt-4 text-[13px] font-semibold text-[var(--list-ink)]">
                                    {suite.label}
                                </h3>
                                <ul>
                                    {suite.modules.map((module) => {
                                        const Icon = module.icon;
                                        const selected = module.key === activeModule.key;
                                        return (
                                            <li key={module.key}>
                                                <button
                                                    type="button"
                                                    aria-current={selected || undefined}
                                                    onClick={() => setSelectedKey(module.key)}
                                                    className={`flex w-full items-center gap-2.5 border-l-[3px] py-1.5 pl-[13px] pr-4 text-left text-[13px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--list-link)] ${
                                                        selected
                                                            ? 'border-[var(--list-link)] bg-[var(--list-hover)] font-semibold text-[var(--crm-text)]'
                                                            : 'border-transparent text-[var(--list-link)] hover:bg-[var(--list-hover)]'
                                                    }`}
                                                >
                                                    <span
                                                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded ${module.accentClass}`}
                                                    >
                                                        <Icon className="h-3.5 w-3.5" />
                                                    </span>
                                                    <span className="min-w-0 flex-1 truncate">{module.name}</span>
                                                    <span className="font-normal">{statusOf(module)}</span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        ))}
                        {suites.length === 0 && (
                            <p className="p-6 text-center text-[13px] text-[var(--list-muted)]">
                                No modules match your search.
                            </p>
                        )}
                    </div>
                </div>

                {/* Keyed, so another module starts at the top. */}
                <div
                    key={activeModule.key}
                    className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4 text-[13px] leading-5 text-[var(--crm-text)] sm:px-6"
                >
                    <div className="flex items-center gap-3 pb-1">
                        <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${activeModule.accentClass}`}
                        >
                            <ActiveIcon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <p className="text-[13px] text-[var(--list-muted)]">{activeModule.suiteLabel}</p>
                            <h3 className="text-[24px] font-normal leading-8 text-[var(--list-ink)]">
                                {activeModule.name}
                            </h3>
                        </div>
                        <span className="ml-auto">{statusOf(activeModule)}</span>
                    </div>

                    <FormSection title="About">
                        <p>{activeModule.overview}</p>
                        {locked && (
                            <p className="font-semibold">Your plan does not include this module. Upgrade to use it.</p>
                        )}
                        <div>
                            <p className="mb-1 font-medium">Best For</p>
                            <ul className="flex flex-wrap gap-2">
                                {activeModule.bestFor.map((tag) => (
                                    <li key={tag} className="rounded-full border border-[var(--list-line)] px-3 py-0.5">
                                        {tag}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </FormSection>

                    <FormSection title="What You Can Do">
                        <ul className="grid gap-3 lg:grid-cols-2">
                            {activeModule.keyFeatures.map((feature) => (
                                <li
                                    key={feature}
                                    className="flex items-start gap-2.5 rounded-lg border border-[var(--list-line)] p-3"
                                >
                                    <CheckCircle2
                                        className="mt-0.5 h-4 w-4 shrink-0 text-[#2E844A] dark:text-emerald-400"
                                        aria-hidden="true"
                                    />
                                    {feature}
                                </li>
                            ))}
                        </ul>
                    </FormSection>

                    <FormSection title="How to Start">
                        <ol className="divide-y divide-[var(--list-line)] rounded-lg border border-[var(--list-line)]">
                            {activeModule.howItWorks.map((step, index) => (
                                <li key={step.title} className="flex items-start gap-3 p-3">
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--crm-primary)] text-[12px] font-semibold text-[var(--crm-primary-fg)]">
                                        {index + 1}
                                    </span>
                                    <div>
                                        <p className="font-semibold">{step.title}</p>
                                        <p className="text-[var(--list-muted)]">{step.detail}</p>
                                    </div>
                                </li>
                            ))}
                        </ol>
                        <p className="flex items-start gap-2.5">
                            <Lightbulb
                                className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4B02] dark:text-amber-300"
                                aria-hidden="true"
                            />
                            <span>
                                <span className="font-semibold">Tip: </span>
                                {activeModule.proTip}
                            </span>
                        </p>
                    </FormSection>

                    {connected.length > 0 && (
                        <FormSection title="Works With">
                            <div className="flex flex-wrap gap-2">
                                {connected.map((module) => (
                                    <button
                                        key={module.key}
                                        type="button"
                                        onClick={() => setSelectedKey(module.key)}
                                        className={secondaryButton}
                                    >
                                        {module.name}
                                    </button>
                                ))}
                            </div>
                        </FormSection>
                    )}
                </div>
            </div>
        </Modal>
    );
}
