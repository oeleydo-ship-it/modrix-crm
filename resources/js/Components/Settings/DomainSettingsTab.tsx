import React, { useEffect, useMemo, useRef, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Copy,
    ExternalLink,
    Globe,
    Loader2,
    Plus,
    RefreshCw,
    ShieldCheck,
    Star,
    Trash2,
    XCircle,
} from 'lucide-react';
import Badge, { type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { Organization } from '@/types';
import type {
    DomainConfig,
    SubdomainAvailabilityResult,
    WorkspaceDomain,
    WorkspaceDomainSslStatus,
    WorkspaceDomainStatus,
} from '@/types/domains';

export interface DomainSettingsTabProps {
    workspace?:
        | (Organization & {
              subdomain?: string | null;
              custom_domain?: string | null;
              logo_url?: string | null;
          })
        | null;
    workspaceDomains?: WorkspaceDomain[];
    domainConfig?: DomainConfig;
    isAdmin: boolean;
}

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

const STATUS_BADGE_MAP: Record<
    WorkspaceDomainStatus,
    { label: string; variant: BadgeVariant }
> = {
    pending_dns: { label: 'Pending DNS', variant: 'amber' },
    verifying: { label: 'Verifying', variant: 'sky' },
    active: { label: 'Active', variant: 'emerald' },
    failed: { label: 'Failed', variant: 'rose' },
};

const SSL_BADGE_MAP: Record<
    WorkspaceDomainSslStatus,
    { label: string; variant: BadgeVariant }
> = {
    pending: { label: 'SSL Pending', variant: 'amber' },
    active: { label: 'SSL Active', variant: 'emerald' },
    failed: { label: 'SSL Failed', variant: 'rose' },
};

const formatTimestamp = (value?: string | null): string => {
    if (!value) return 'Never';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
};

const extractCnameHostLabel = (domain: string): string => {
    const parts = domain.split('.');
    if (parts.length <= 2) return '@';
    return parts.slice(0, -2).join('.');
};

export default function DomainSettingsTab({
    workspace,
    workspaceDomains = [],
    domainConfig,
    isAdmin,
}: DomainSettingsTabProps) {
    const config: DomainConfig = {
        base_domain: domainConfig?.base_domain || 'modrixcrm.io',
        cname_target: domainConfig?.cname_target || 'customers.modrixcrm.io',
        cloudflare_enabled: domainConfig?.cloudflare_enabled ?? false,
        cloudflare_mode: domainConfig?.cloudflare_mode || 'sandbox',
    };

    const subdomainRecord = useMemo(
        () => workspaceDomains.find((d) => d.type === 'subdomain') ?? null,
        [workspaceDomains],
    );

    const customDomains = useMemo(
        () => workspaceDomains.filter((d) => d.type === 'custom_domain'),
        [workspaceDomains],
    );

    const activeSubdomainSlug =
        subdomainRecord?.subdomain_label ?? workspace?.subdomain ?? '';
    const activeSubdomainFqdn = activeSubdomainSlug
        ? subdomainRecord?.domain ||
          `${activeSubdomainSlug}.${config.base_domain}`
        : null;

    // Subdomain state
    const [subdomainInput, setSubdomainInput] = useState(activeSubdomainSlug);
    const [checkingAvailability, setCheckingAvailability] = useState(false);
    const [availability, setAvailability] =
        useState<SubdomainAvailabilityResult | null>(null);
    const [availabilityError, setAvailabilityError] = useState<string | null>(
        null,
    );
    const [savingSubdomain, setSavingSubdomain] = useState(false);
    const [subdomainError, setSubdomainError] = useState<string | null>(null);
    const [releaseConfirmOpen, setReleaseConfirmOpen] = useState(false);
    const [releasingSubdomain, setReleasingSubdomain] = useState(false);
    const checkRequestIdRef = useRef(0);

    useEffect(() => {
        setSubdomainInput(activeSubdomainSlug);
        setAvailability(null);
        setAvailabilityError(null);
    }, [activeSubdomainSlug]);

    const runAvailabilityCheck = async (slug: string) => {
        const cleaned = slug.trim().toLowerCase();
        if (!cleaned || cleaned === activeSubdomainSlug.toLowerCase()) {
            setAvailability(null);
            setAvailabilityError(null);
            setCheckingAvailability(false);
            return;
        }

        const requestId = ++checkRequestIdRef.current;
        setCheckingAvailability(true);
        setAvailabilityError(null);

        try {
            const response = await axios.get<SubdomainAvailabilityResult>(
                '/settings/domains/check-subdomain',
                { params: { subdomain: cleaned } },
            );
            if (requestId === checkRequestIdRef.current) {
                setAvailability(response.data);
            }
        } catch (err: unknown) {
            if (requestId === checkRequestIdRef.current) {
                setAvailability(null);
                if (axios.isAxiosError(err)) {
                    const msg =
                        (err.response?.data as { message?: string } | undefined)
                            ?.message ?? 'Unable to check subdomain availability.';
                    setAvailabilityError(msg);
                } else {
                    setAvailabilityError(
                        'Unable to check subdomain availability.',
                    );
                }
            }
        } finally {
            if (requestId === checkRequestIdRef.current) {
                setCheckingAvailability(false);
            }
        }
    };

    // Debounced live availability check as the user types a new subdomain
    useEffect(() => {
        const cleaned = subdomainInput.trim().toLowerCase();
        if (!cleaned || cleaned === activeSubdomainSlug.toLowerCase()) {
            setAvailability(null);
            setAvailabilityError(null);
            return;
        }

        const timer = window.setTimeout(() => {
            void runAvailabilityCheck(cleaned);
        }, 350);

        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [subdomainInput, activeSubdomainSlug]);

    const handleRegisterSubdomain = (e: React.FormEvent) => {
        e.preventDefault();
        if (!isAdmin || savingSubdomain) return;
        const cleaned = subdomainInput.trim().toLowerCase();
        if (!cleaned) return;

        setSavingSubdomain(true);
        setSubdomainError(null);

        router.post(
            '/settings/domains/subdomain',
            { subdomain: cleaned },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setAvailability(null);
                    setSubdomainError(null);
                },
                onError: (errors) => {
                    setSubdomainError(
                        errors.subdomain ?? 'Could not save subdomain.',
                    );
                },
                onFinish: () => setSavingSubdomain(false),
            },
        );
    };

    const handleReleaseSubdomain = () => {
        if (!isAdmin || releasingSubdomain) return;
        setReleasingSubdomain(true);
        router.delete('/settings/domains/subdomain', {
            preserveScroll: true,
            onSuccess: () => {
                setReleaseConfirmOpen(false);
                setSubdomainInput('');
                setAvailability(null);
            },
            onFinish: () => setReleasingSubdomain(false),
        });
    };

    // Custom domain state
    const customDomainForm = useForm({
        domain: '',
    });

    const [expandedDnsIds, setExpandedDnsIds] = useState<Record<number, boolean>>(
        () => {
            const initial: Record<number, boolean> = {};
            workspaceDomains
                .filter((d) => d.type === 'custom_domain' && d.status !== 'active')
                .forEach((d) => {
                    initial[d.id] = true;
                });
            return initial;
        },
    );
    const [verifyingId, setVerifyingId] = useState<number | null>(null);
    const [settingPrimaryId, setSettingPrimaryId] = useState<number | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<WorkspaceDomain | null>(
        null,
    );
    const [deletingDomain, setDeletingDomain] = useState(false);

    // Automatically expand DNS instructions for newly added non-active domains
    useEffect(() => {
        setExpandedDnsIds((prev) => {
            const next = { ...prev };
            let changed = false;
            customDomains.forEach((d) => {
                if (next[d.id] === undefined && d.status !== 'active') {
                    next[d.id] = true;
                    changed = true;
                }
            });
            return changed ? next : prev;
        });
    }, [customDomains]);

    const toggleDnsInstructions = (id: number) => {
        setExpandedDnsIds((prev) => ({
            ...prev,
            [id]: !prev[id],
        }));
    };

    const handleAddCustomDomain = (e: React.FormEvent) => {
        e.preventDefault();
        if (!isAdmin || customDomainForm.processing) return;

        customDomainForm.post('/settings/domains/custom', {
            preserveScroll: true,
            onSuccess: () => {
                customDomainForm.reset();
            },
        });
    };

    const handleVerifyCustomDomain = (
        domain: WorkspaceDomain,
        confirmManual = false,
    ) => {
        if (!isAdmin || verifyingId !== null) return;
        setVerifyingId(domain.id);
        router.post(
            `/settings/domains/${domain.id}/verify`,
            confirmManual ? { confirm_dns: true } : {},
            {
                preserveScroll: true,
                onFinish: () => setVerifyingId(null),
            },
        );
    };

    const handleSetPrimaryDomain = (domain: WorkspaceDomain) => {
        if (
            !isAdmin ||
            settingPrimaryId !== null ||
            domain.status !== 'active' ||
            domain.is_primary
        ) {
            return;
        }
        setSettingPrimaryId(domain.id);
        router.post(
            `/settings/domains/${domain.id}/primary`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setSettingPrimaryId(null),
            },
        );
    };

    const handleDeleteCustomDomain = () => {
        if (!isAdmin || !deleteTarget || deletingDomain) return;
        setDeletingDomain(true);
        router.delete(`/settings/domains/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleteTarget(null),
            onFinish: () => setDeletingDomain(false),
        });
    };

    // Clipboard copy feedback
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const handleCopy = async (key: string, value: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedField(key);
            window.setTimeout(() => {
                setCopiedField((curr) => (curr === key ? null : curr));
            }, 2000);
        } catch {
            // Clipboard fallback ignored
        }
    };

    const isUnchangedSubdomain =
        subdomainInput.trim().toLowerCase() ===
            activeSubdomainSlug.toLowerCase() && activeSubdomainSlug !== '';

    const canSubmitSubdomain =
        isAdmin &&
        !savingSubdomain &&
        subdomainInput.trim().length > 0 &&
        !isUnchangedSubdomain &&
        (!availability || availability.available);

    return (
        <div className="space-y-4">
            {/* Domain Routing Overview Banner */}
            <div className="polaris-card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                        <Globe className="h-5 w-5" />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                Domains &amp; SSL Routing
                            </h2>
                            <Badge variant="emerald" dot>
                                {config.cloudflare_mode === 'live'
                                    ? 'Edge SSL Active'
                                    : 'Standard DNS'}
                            </Badge>
                        </div>
                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                            Claim a dedicated{' '}
                            <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--crm-text)]">
                                *.{config.base_domain}
                            </code>{' '}
                            subdomain or connect your own custom domain with
                            automated SSL.
                        </p>
                    </div>
                </div>
                <div className="text-right text-[12px] text-[var(--crm-text-muted)]">
                    <div>CNAME Target</div>
                    <div className="mt-0.5 flex items-center justify-end gap-1.5">
                        <code className="font-mono font-medium text-[var(--crm-text)]">
                            {config.cname_target}
                        </code>
                        <button
                            type="button"
                            onClick={() =>
                                void handleCopy(
                                    'banner-cname-target',
                                    config.cname_target,
                                )
                            }
                            className="inline-flex items-center gap-1 rounded border border-[var(--crm-border)] bg-[var(--crm-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                            title="Copy CNAME target"
                        >
                            {copiedField === 'banner-cname-target' ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                                <Copy className="h-3 w-3" />
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Section 1: Workspace Subdomain Registration */}
            <div className="polaris-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-3.5">
                    <div>
                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                            Workspace Subdomain
                        </h3>
                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                            Give your team a branded URL on{' '}
                            <span className="font-medium text-[var(--crm-text)]">
                                .{config.base_domain}
                            </span>
                            .
                        </p>
                    </div>
                    {activeSubdomainFqdn && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge
                                variant={
                                    subdomainRecord
                                        ? STATUS_BADGE_MAP[
                                              subdomainRecord.status
                                          ]?.variant ?? 'emerald'
                                        : 'emerald'
                                }
                                dot
                            >
                                {subdomainRecord
                                    ? STATUS_BADGE_MAP[subdomainRecord.status]
                                          ?.label ?? 'Active'
                                    : 'Active'}
                            </Badge>
                            <Badge
                                variant={
                                    subdomainRecord
                                        ? SSL_BADGE_MAP[
                                              subdomainRecord.ssl_status
                                          ]?.variant ?? 'emerald'
                                        : 'emerald'
                                }
                            >
                                {subdomainRecord
                                    ? SSL_BADGE_MAP[subdomainRecord.ssl_status]
                                          ?.label ?? 'SSL Active'
                                    : 'SSL Active'}
                            </Badge>
                        </div>
                    )}
                </div>

                <form
                    onSubmit={handleRegisterSubdomain}
                    className="mt-4 space-y-4"
                >
                    <div>
                        <label
                            htmlFor="workspace-subdomain-input"
                            className={labelClass}
                        >
                            Subdomain Slug
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                            <div className="flex flex-1 overflow-hidden rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] focus-within:border-[var(--crm-accent)] focus-within:ring-1 focus-within:ring-[var(--crm-accent)]">
                                <input
                                    id="workspace-subdomain-input"
                                    type="text"
                                    disabled={!isAdmin || savingSubdomain}
                                    value={subdomainInput}
                                    onChange={(e) => {
                                        const cleaned = e.target.value
                                            .toLowerCase()
                                            .replace(/[^a-z0-9-]/g, '');
                                        setSubdomainInput(cleaned);
                                        setSubdomainError(null);
                                    }}
                                    placeholder="acme-corp"
                                    className="h-10 min-w-0 flex-1 bg-transparent px-3 font-mono text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:outline-none disabled:opacity-60"
                                />
                                <span className="flex shrink-0 items-center border-l border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 font-mono text-[13px] text-[var(--crm-text-muted)]">
                                    .{config.base_domain}
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={
                                        !subdomainInput.trim() ||
                                        isUnchangedSubdomain ||
                                        checkingAvailability
                                    }
                                    onClick={() =>
                                        void runAvailabilityCheck(
                                            subdomainInput,
                                        )
                                    }
                                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {checkingAvailability ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <RefreshCw className="h-3.5 w-3.5" />
                                    )}
                                    Check
                                </button>

                                {isAdmin && (
                                    <button
                                        type="submit"
                                        disabled={!canSubmitSubdomain}
                                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        {savingSubdomain ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <Check className="h-3.5 w-3.5" />
                                        )}
                                        {activeSubdomainSlug
                                            ? 'Update Subdomain'
                                            : 'Register Subdomain'}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Availability feedback & validation */}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            {checkingAvailability && (
                                <Badge variant="neutral">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Checking availability...
                                </Badge>
                            )}

                            {!checkingAvailability &&
                                isUnchangedSubdomain &&
                                activeSubdomainFqdn && (
                                    <Badge variant="indigo" dot>
                                        Active workspace subdomain
                                    </Badge>
                                )}

                            {!checkingAvailability && availability && (
                                <>
                                    <Badge
                                        variant={
                                            availability.available
                                                ? 'emerald'
                                                : 'rose'
                                        }
                                        dot
                                    >
                                        {availability.available
                                            ? 'Available'
                                            : 'Unavailable'}
                                    </Badge>
                                    <span className="text-[12px] text-[var(--crm-text-muted)]">
                                        {availability.message}
                                    </span>
                                </>
                            )}

                            {!checkingAvailability && availabilityError && (
                                <span className="inline-flex items-center gap-1 text-[12px] text-[#D72C0D] dark:text-rose-400">
                                    <XCircle className="h-3.5 w-3.5" />
                                    {availabilityError}
                                </span>
                            )}

                            {subdomainError && (
                                <span className="inline-flex items-center gap-1 text-[12px] text-[#D72C0D] dark:text-rose-400">
                                    <XCircle className="h-3.5 w-3.5" />
                                    {subdomainError}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Live URL preview & Release button */}
                    {(activeSubdomainFqdn || subdomainInput.trim()) && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3.5 py-2.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                                <Globe className="h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                                {activeSubdomainFqdn ? (
                                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                                        <span className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Live URL:
                                        </span>
                                        <a
                                            href={`https://${activeSubdomainFqdn}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 truncate font-mono text-[13px] font-semibold text-[var(--crm-accent)] hover:underline"
                                        >
                                            https://{activeSubdomainFqdn}
                                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                void handleCopy(
                                                    'live-subdomain',
                                                    `https://${activeSubdomainFqdn}`,
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                            title="Copy workspace URL"
                                        >
                                            {copiedField ===
                                            'live-subdomain' ? (
                                                <>
                                                    <Check className="h-3 w-3 text-emerald-500" />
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
                                ) : (
                                    <div className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--crm-text-muted)]">
                                        <span>Preview:</span>
                                        <code className="truncate font-mono text-[var(--crm-text)]">
                                            https://{subdomainInput.trim()}.
                                            {config.base_domain}
                                        </code>
                                    </div>
                                )}
                            </div>

                            {isAdmin && activeSubdomainFqdn && (
                                <button
                                    type="button"
                                    onClick={() => setReleaseConfirmOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5C2C7] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[#8E1F0B] hover:bg-[#FEE8EB] dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/15"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Release Subdomain
                                </button>
                            )}
                        </div>
                    )}
                </form>
            </div>

            {/* Section 2: Custom Domains & SSL */}
            <div className="polaris-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-3.5">
                    <div>
                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                            Custom Domains &amp; SSL
                        </h3>
                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                            Serve your workspace on a custom hostname like{' '}
                            <code className="rounded bg-[var(--crm-surface-muted)] px-1 py-0.5 font-mono text-[12px] text-[var(--crm-text)]">
                                crm.acme.com
                            </code>{' '}
                            with automated SSL.
                        </p>
                    </div>
                    <span className="text-[12px] text-[var(--crm-text-muted)]">
                        {customDomains.length}{' '}
                        {customDomains.length === 1 ? 'domain' : 'domains'}
                    </span>
                </div>

                {/* Add Custom Domain Form */}
                {isAdmin && (
                    <form
                        onSubmit={handleAddCustomDomain}
                        className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start"
                    >
                        <div className="flex-1">
                            <input
                                type="text"
                                value={customDomainForm.data.domain}
                                onChange={(e) =>
                                    customDomainForm.setData(
                                        'domain',
                                        e.target.value.toLowerCase().trim(),
                                    )
                                }
                                placeholder="crm.acme.com"
                                className={`${inputClass} font-mono`}
                            />
                            {customDomainForm.errors.domain && (
                                <p className="mt-1 text-[12px] text-[#D72C0D] dark:text-rose-400">
                                    {customDomainForm.errors.domain}
                                </p>
                            )}
                        </div>
                        <button
                            type="submit"
                            disabled={
                                customDomainForm.processing ||
                                !customDomainForm.data.domain.trim()
                            }
                            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {customDomainForm.processing ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Plus className="h-3.5 w-3.5" />
                            )}
                            Add Custom Domain
                        </button>
                    </form>
                )}

                {/* Custom Domains List */}
                <div className="mt-5 space-y-3">
                    {customDomains.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/50 px-4 py-8 text-center">
                            <Globe className="mx-auto h-6 w-6 text-[var(--crm-text-muted)]" />
                            <p className="mt-2 text-[13px] font-medium text-[var(--crm-text)]">
                                No custom domains connected yet
                            </p>
                            <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                Add a custom hostname above to generate CNAME
                                and TXT verification records.
                            </p>
                        </div>
                    ) : (
                        customDomains.map((domain) => {
                            const statusCfg = STATUS_BADGE_MAP[domain.status] ?? {
                                label: domain.status,
                                variant: 'neutral' as BadgeVariant,
                            };
                            const sslCfg = SSL_BADGE_MAP[domain.ssl_status] ?? {
                                label: domain.ssl_status,
                                variant: 'neutral' as BadgeVariant,
                            };
                            const isExpanded = !!expandedDnsIds[domain.id];
                            const cnameTarget =
                                domain.cname_target || config.cname_target;
                            const txtName =
                                domain.txt_name ||
                                `_modrix-verify.${domain.domain}`;
                            const txtValue =
                                domain.txt_value || 'Pending generation';
                            const hostLabel = extractCnameHostLabel(
                                domain.domain,
                            );

                            return (
                                <div
                                    key={domain.id}
                                    className="overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)]"
                                >
                                    {/* Domain Header */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                {domain.status === 'active' ? (
                                                    <>
                                                        <a
                                                            href={`https://${domain.domain}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 font-mono text-[14px] font-semibold text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            {domain.domain}
                                                            <ExternalLink className="h-3.5 w-3.5" />
                                                        </a>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                void handleCopy(
                                                                    `custom-url-${domain.id}`,
                                                                    `https://${domain.domain}`,
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 rounded border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                            title="Copy custom domain URL"
                                                        >
                                                            {copiedField ===
                                                            `custom-url-${domain.id}` ? (
                                                                <>
                                                                    <Check className="h-3 w-3 text-emerald-500" />
                                                                    Copied
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Copy className="h-3 w-3" />
                                                                    Copy
                                                                </>
                                                            )}
                                                        </button>
                                                    </>
                                                ) : (
                                                    <span className="font-mono text-[14px] font-semibold text-[var(--crm-text)]">
                                                        {domain.domain}
                                                    </span>
                                                )}
                                                <Badge
                                                    variant={statusCfg.variant}
                                                    dot
                                                >
                                                    {statusCfg.label}
                                                </Badge>
                                                <Badge variant={sslCfg.variant}>
                                                    <ShieldCheck className="h-3 w-3" />
                                                    {sslCfg.label}
                                                </Badge>
                                                {domain.is_primary && (
                                                    <Badge variant="indigo">
                                                        Primary
                                                    </Badge>
                                                )}
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--crm-text-muted)]">
                                                <span>
                                                    Last checked:{' '}
                                                    {formatTimestamp(
                                                        domain.last_checked_at,
                                                    )}
                                                </span>
                                                {domain.verified_at && (
                                                    <span>
                                                        Verified:{' '}
                                                        {formatTimestamp(
                                                            domain.verified_at,
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleDnsInstructions(
                                                        domain.id,
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                DNS Setup
                                                {isExpanded ? (
                                                    <ChevronUp className="h-3.5 w-3.5" />
                                                ) : (
                                                    <ChevronDown className="h-3.5 w-3.5" />
                                                )}
                                            </button>

                                            {isAdmin && (
                                                <>
                                                    {domain.status ===
                                                        'active' &&
                                                        !domain.is_primary && (
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    settingPrimaryId ===
                                                                    domain.id
                                                                }
                                                                onClick={() =>
                                                                    handleSetPrimaryDomain(
                                                                        domain,
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                            >
                                                                {settingPrimaryId ===
                                                                domain.id ? (
                                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                                ) : (
                                                                    <Star className="h-3.5 w-3.5" />
                                                                )}
                                                                Set as Primary
                                                            </button>
                                                        )}

                                                    <button
                                                        type="button"
                                                        disabled={
                                                            verifyingId ===
                                                            domain.id
                                                        }
                                                        onClick={() =>
                                                            handleVerifyCustomDomain(
                                                                domain,
                                                                false,
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                                    >
                                                        {verifyingId ===
                                                        domain.id ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                        )}
                                                        {verifyingId ===
                                                        domain.id
                                                            ? 'Verifying...'
                                                            : 'Verify DNS & SSL'}
                                                    </button>

                                                    {config.cloudflare_mode !==
                                                        'live' &&
                                                        domain.status !==
                                                            'active' && (
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    verifyingId ===
                                                                    domain.id
                                                                }
                                                                onClick={() =>
                                                                    handleVerifyCustomDomain(
                                                                        domain,
                                                                        true,
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-50"
                                                                title="Activate without public DNS propagation (for local testing)"
                                                            >
                                                                Confirm Manually
                                                            </button>
                                                        )}

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setDeleteTarget(
                                                                domain,
                                                            )
                                                        }
                                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                        title="Delete custom domain"
                                                        aria-label={`Delete ${domain.domain}`}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    {/* Error Banner */}
                                    {domain.error_message && (
                                        <div className="mx-4 mb-3 flex items-start gap-2 rounded-lg border border-[#F5C2C7] bg-[#FEE8EB]/70 px-3 py-2 text-[12px] text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                            <span>{domain.error_message}</span>
                                        </div>
                                    )}

                                    {/* Expandable DNS Setup Instructions */}
                                    {isExpanded && (
                                        <div className="border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4">
                                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <h4 className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                        DNS Setup Instructions
                                                    </h4>
                                                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                        Add both DNS records at
                                                        your domain registrar or
                                                        DNS provider, then click{' '}
                                                        <strong>
                                                            Verify DNS &amp; SSL
                                                        </strong>
                                                        .
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                                                {/* CNAME Record Card */}
                                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5">
                                                    <div className="mb-2.5 flex items-center justify-between">
                                                        <span className="text-[12px] font-semibold text-[var(--crm-text)]">
                                                            1. CNAME Routing
                                                            Record
                                                        </span>
                                                        <Badge variant="sky">
                                                            CNAME
                                                        </Badge>
                                                    </div>

                                                    <div className="space-y-2.5 text-[12px]">
                                                        <div>
                                                            <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-[var(--crm-text-muted)]">
                                                                Host / Name
                                                            </div>
                                                            <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5">
                                                                <code className="truncate font-mono text-[12px] text-[var(--crm-text)]">
                                                                    {
                                                                        domain.domain
                                                                    }
                                                                </code>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        void handleCopy(
                                                                            `cname-host-${domain.id}`,
                                                                            domain.domain,
                                                                        )
                                                                    }
                                                                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface)]"
                                                                >
                                                                    {copiedField ===
                                                                    `cname-host-${domain.id}` ? (
                                                                        <>
                                                                            <Check className="h-3 w-3" />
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
                                                            {hostLabel !==
                                                                '@' && (
                                                                <div className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                                                    Some DNS
                                                                    providers
                                                                    only require{' '}
                                                                    <code className="font-mono text-[var(--crm-text)]">
                                                                        {
                                                                            hostLabel
                                                                        }
                                                                    </code>
                                                                </div>
                                                            )}
                                                        </div>

                                                        <div>
                                                            <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-[var(--crm-text-muted)]">
                                                                Target / Points
                                                                to
                                                            </div>
                                                            <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5">
                                                                <code className="truncate font-mono text-[12px] text-[var(--crm-text)]">
                                                                    {
                                                                        cnameTarget
                                                                    }
                                                                </code>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        void handleCopy(
                                                                            `cname-target-${domain.id}`,
                                                                            cnameTarget,
                                                                        )
                                                                    }
                                                                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface)]"
                                                                >
                                                                    {copiedField ===
                                                                    `cname-target-${domain.id}` ? (
                                                                        <>
                                                                            <Check className="h-3 w-3" />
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

                                                {/* TXT Verification Record Card */}
                                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5">
                                                    <div className="mb-2.5 flex items-center justify-between">
                                                        <span className="text-[12px] font-semibold text-[var(--crm-text)]">
                                                            2. TXT Ownership
                                                            Verification
                                                        </span>
                                                        <Badge variant="violet">
                                                            TXT
                                                        </Badge>
                                                    </div>

                                                    <div className="space-y-2.5 text-[12px]">
                                                        <div>
                                                            <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-[var(--crm-text-muted)]">
                                                                Name / Host
                                                            </div>
                                                            <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5">
                                                                <code className="truncate font-mono text-[12px] text-[var(--crm-text)]">
                                                                    {txtName}
                                                                </code>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        void handleCopy(
                                                                            `txt-name-${domain.id}`,
                                                                            txtName,
                                                                        )
                                                                    }
                                                                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface)]"
                                                                >
                                                                    {copiedField ===
                                                                    `txt-name-${domain.id}` ? (
                                                                        <>
                                                                            <Check className="h-3 w-3" />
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

                                                        <div>
                                                            <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-[var(--crm-text-muted)]">
                                                                Value / Content
                                                            </div>
                                                            <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5">
                                                                <code className="truncate font-mono text-[12px] text-[var(--crm-text)]">
                                                                    {txtValue}
                                                                </code>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        void handleCopy(
                                                                            `txt-value-${domain.id}`,
                                                                            txtValue,
                                                                        )
                                                                    }
                                                                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface)]"
                                                                >
                                                                    {copiedField ===
                                                                    `txt-value-${domain.id}` ? (
                                                                        <>
                                                                            <Check className="h-3 w-3" />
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
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Confirm Release Subdomain Modal */}
            <Modal
                open={releaseConfirmOpen}
                onClose={() => setReleaseConfirmOpen(false)}
                title="Release Workspace Subdomain"
                subtitle="This will immediately disconnect your workspace subdomain."
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setReleaseConfirmOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={releasingSubdomain}
                            onClick={handleReleaseSubdomain}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D72C0D] px-4 py-1.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                            {releasingSubdomain && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            Release Subdomain
                        </button>
                    </>
                }
            >
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Are you sure you want to release{' '}
                    <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[var(--crm-text)]">
                        {activeSubdomainFqdn}
                    </code>
                    ? It will become available for other workspaces to claim.
                </p>
            </Modal>

            {/* Confirm Delete Custom Domain Modal */}
            <Modal
                open={deleteTarget !== null}
                onClose={() => setDeleteTarget(null)}
                title="Delete Custom Domain"
                subtitle="Remove this hostname and its SSL routing configuration."
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeleteTarget(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={deletingDomain}
                            onClick={handleDeleteCustomDomain}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D72C0D] px-4 py-1.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                            {deletingDomain && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            Delete Domain
                        </button>
                    </>
                }
            >
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Are you sure you want to remove{' '}
                    <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[var(--crm-text)]">
                        {deleteTarget?.domain}
                    </code>
                    ? Traffic to this hostname will stop routing to your
                    workspace.
                </p>
            </Modal>
        </div>
    );
}
