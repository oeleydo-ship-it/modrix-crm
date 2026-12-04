import React, { useState } from 'react';
import axios from 'axios';
import { CheckCircle2, Globe, LayoutTemplate, Save } from 'lucide-react';
import SuperAdminLayout from '@/Layouts/SuperAdminLayout';
import Badge from '@/Components/Badge';
import PageBuilderStudio, {
    type SavePagePayload,
} from '@/Components/PageBuilder/PageBuilderStudio';
import type { WebsitePageRecord } from '@/types/websites';

interface SuperAdminLandingPageProps {
    page: WebsitePageRecord;
    platformLandingEnabled: boolean;
    landingModuleEnabled: boolean;
    pageBuilderModuleEnabled: boolean;
}

export default function SuperAdminLandingPage({
    page,
    platformLandingEnabled: initialPlatformEnabled,
    landingModuleEnabled: initialLandingEnabled,
    pageBuilderModuleEnabled: initialBuilderEnabled,
}: SuperAdminLandingPageProps) {
    const [platformEnabled, setPlatformEnabled] = useState(
        initialPlatformEnabled,
    );
    const [landingModuleEnabled, setLandingModuleEnabled] = useState(
        initialLandingEnabled,
    );
    const [builderModuleEnabled, setBuilderModuleEnabled] = useState(
        initialBuilderEnabled,
    );
    const [savingToggles, setSavingToggles] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);

    const handleSaveModuleSwitches = async () => {
        setSavingToggles(true);
        setNotice(null);
        try {
            const res = await axios.put<{ message: string }>(
                '/superadmin/landing-page',
                {
                    platform_landing_enabled: platformEnabled,
                    landing_module_enabled: landingModuleEnabled,
                    page_builder_module_enabled: builderModuleEnabled,
                },
            );
            setNotice(res.data.message || 'Module controls saved.');
            setTimeout(() => setNotice(null), 3000);
        } finally {
            setSavingToggles(false);
        }
    };

    const handleSaveBuilder = async (payload: SavePagePayload) => {
        await axios.put('/superadmin/landing-page', {
            platform_landing_enabled: platformEnabled,
            landing_module_enabled: landingModuleEnabled,
            page_builder_module_enabled: builderModuleEnabled,
            title: payload.title,
            status: payload.status,
            blocks: payload.blocks,
            theme: payload.theme,
            seo: payload.seo,
        });
    };

    return (
        <SuperAdminLayout
            title="Website Landing Page & Page Builder"
            subtitle="Enable or disable the Website Landing Pages and Page Builder modules across the platform, and design the public front page."
            headerIcon={
                <LayoutTemplate className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
        >
            <div className="space-y-5">
                {/* Platform Enable / Disable Switches */}
                <div className="polaris-card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                        <div>
                            <h2 className="text-base font-semibold text-[var(--crm-text)]">
                                SuperAdmin Module &amp; Front-Page Controls
                            </h2>
                            <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                Control availability of Website Landing Pages &amp; Drag-and-Drop Page Builder for workspaces, plus the public SaaS root landing page (<code>/</code>).
                            </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                            {notice && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                                    <CheckCircle2 className="h-4 w-4" />
                                    {notice}
                                </span>
                            )}
                            <button
                                type="button"
                                disabled={savingToggles}
                                onClick={handleSaveModuleSwitches}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {savingToggles
                                    ? 'Saving...'
                                    : 'Save Enable / Disable Controls'}
                            </button>
                        </div>
                    </div>

                    <div className="mt-4 grid gap-3.5 md:grid-cols-3">
                        {/* Switch 1: Public SaaS Root Landing Page */}
                        <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <Globe className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <span className="text-[13px] font-bold text-[var(--crm-text)]">
                                        Public Front Landing Page (/)
                                    </span>
                                </div>
                                <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                    When enabled, unauthenticated visitors to <code>/</code> see your custom landing page below instead of redirecting straight to Sign In.
                                </p>
                                <div className="mt-2">
                                    <Badge
                                        variant={
                                            platformEnabled
                                                ? 'emerald'
                                                : 'neutral'
                                        }
                                        size="sm"
                                    >
                                        {platformEnabled
                                            ? 'Enabled Live'
                                            : 'Disabled (Redirects to /login)'}
                                    </Badge>
                                </div>
                            </div>
                            <input
                                type="checkbox"
                                checked={platformEnabled}
                                onChange={(e) =>
                                    setPlatformEnabled(e.target.checked)
                                }
                                className="mt-1 h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                        </label>

                        {/* Switch 2: Workspace Website Landing Pages Module */}
                        <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4">
                            <div>
                                <span className="text-[13px] font-bold text-[var(--crm-text)]">
                                    Website Landing Pages Module
                                </span>
                                <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                    Allows tenant workspaces to publish campaign landing pages (<code>/landing-pages</code> &amp; <code>/p/slug</code>) and capture leads.
                                </p>
                                <div className="mt-2">
                                    <Badge
                                        variant={
                                            landingModuleEnabled
                                                ? 'emerald'
                                                : 'amber'
                                        }
                                        size="sm"
                                    >
                                        {landingModuleEnabled
                                            ? 'Enabled for Workspaces'
                                            : 'Disabled Globally'}
                                    </Badge>
                                </div>
                            </div>
                            <input
                                type="checkbox"
                                checked={landingModuleEnabled}
                                onChange={(e) =>
                                    setLandingModuleEnabled(e.target.checked)
                                }
                                className="mt-1 h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                        </label>

                        {/* Switch 3: Workspace Website Page Builder Module */}
                        <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4">
                            <div>
                                <span className="text-[13px] font-bold text-[var(--crm-text)]">
                                    Website Page Builder Module
                                </span>
                                <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                    Allows tenant workspaces to use the visual Drag-and-Drop Block Page Builder (<code>/page-builder</code>).
                                </p>
                                <div className="mt-2">
                                    <Badge
                                        variant={
                                            builderModuleEnabled
                                                ? 'emerald'
                                                : 'amber'
                                        }
                                        size="sm"
                                    >
                                        {builderModuleEnabled
                                            ? 'Enabled for Workspaces'
                                            : 'Disabled Globally'}
                                    </Badge>
                                </div>
                            </div>
                            <input
                                type="checkbox"
                                checked={builderModuleEnabled}
                                onChange={(e) =>
                                    setBuilderModuleEnabled(e.target.checked)
                                }
                                className="mt-1 h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                        </label>
                    </div>
                </div>

                {/* Embedded Drag-and-Drop Builder for the Platform Landing Page */}
                <PageBuilderStudio
                    initialPage={page}
                    onSave={handleSaveBuilder}
                    publicUrl="/"
                    isPlatformMode
                />
            </div>
        </SuperAdminLayout>
    );
}
