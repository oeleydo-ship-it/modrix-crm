import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    Check,
    Monitor,
    Moon,
    Palette,
    RotateCcw,
    Save,
    Sun,
    X,
} from 'lucide-react';
import {
    DEFAULT_ADMIN_THEME,
    FONT_FAMILY_STACKS,
    THEME_PRESETS,
    normalizeTheme,
    setLocalPreviewTheme,
} from '@/lib/themes';
import type {
    AdminTheme,
    AdminThemeDensity,
    AdminThemeFontFamily,
    AdminThemeFontSize,
    AdminThemeMode,
    AdminThemeRadius,
} from '@/types';

export interface ThemeCustomizerModalProps {
    open: boolean;
    onClose: () => void;
    savedTheme: AdminTheme;
    activeTheme: AdminTheme;
    orgId?: number | null;
    canManageWorkspace: boolean;
    onPreviewChange: (theme: AdminTheme) => void;
    onResetPreview: () => void;
}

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
    { value: '8', label: '8px' },
    { value: '10', label: '10px' },
    { value: '12', label: '12px' },
    { value: '14', label: '14px' },
];

const DENSITY_OPTIONS: Array<{ value: AdminThemeDensity; label: string; hint: string }> = [
    { value: 'compact', label: 'Compact', hint: '13px dense rows' },
    { value: 'comfortable', label: 'Comfortable', hint: 'Extra breathing room' },
];

const FONT_FAMILY_OPTIONS: Array<{
    value: AdminThemeFontFamily;
    label: string;
    hint: string;
}> = [
    { value: 'inter', label: 'Inter', hint: 'Clean SaaS standard' },
    { value: 'plus_jakarta', label: 'Plus Jakarta', hint: 'Modern geometric' },
    { value: 'dm_sans', label: 'DM Sans', hint: 'Crisp & friendly' },
    { value: 'ibm_plex', label: 'IBM Plex', hint: 'Enterprise neutral' },
    { value: 'system', label: 'System UI', hint: 'Native OS font' },
    { value: 'jetbrains_mono', label: 'JetBrains Mono', hint: 'Technical monospace' },
];

const FONT_SIZE_OPTIONS: Array<{
    value: AdminThemeFontSize;
    label: string;
    hint: string;
}> = [
    { value: '13', label: '13px', hint: 'Compact' },
    { value: '14', label: '14px', hint: 'Default' },
    { value: '15', label: '15px', hint: 'Medium' },
    { value: '16', label: '16px', hint: 'Large' },
];

export default function ThemeCustomizerModal({
    open,
    onClose,
    savedTheme,
    activeTheme,
    orgId,
    canManageWorkspace,
    onPreviewChange,
    onResetPreview,
}: ThemeCustomizerModalProps) {
    const [draft, setDraft] = useState<AdminTheme>(() => normalizeTheme(activeTheme));
    const [saving, setSaving] = useState(false);
    const [savedLocalNotice, setSavedLocalNotice] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (open) {
            setDraft(normalizeTheme(activeTheme));
            setSavedLocalNotice(false);
            setSaveError(null);
        }
    }, [open, activeTheme]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    const updateDraft = (patch: Partial<AdminTheme>) => {
        const next: AdminTheme = { ...draft, ...patch };
        setDraft(next);
        setSavedLocalNotice(false);
        onPreviewChange(next);
    };

    const handleSelectPreset = (presetTheme: AdminTheme) => {
        const next = normalizeTheme(presetTheme);
        setDraft(next);
        setSavedLocalNotice(false);
        onPreviewChange(next);
    };

    const handleModeToggle = (mode: AdminThemeMode) => {
        if (mode === draft.mode) return;
        const patch: Partial<AdminTheme> =
            mode === 'dark'
                ? {
                      mode: 'dark',
                      canvasBg:
                          draft.canvasBg === '#F1F1F1' || draft.canvasBg === '#F2F5F3' || draft.canvasBg === '#F3F5F8' || draft.canvasBg === '#F4F5FA'
                              ? '#0B0D11'
                              : draft.canvasBg,
                      cardBg:
                          draft.cardBg.toUpperCase() === '#FFFFFF'
                              ? '#151820'
                              : draft.cardBg,
                      primaryColor:
                          draft.primaryColor.toUpperCase() === '#303030'
                              ? '#6366F1'
                              : draft.primaryColor,
                  }
                : {
                      mode: 'light',
                      canvasBg:
                          draft.canvasBg.toUpperCase() === '#0B0D11'
                              ? '#F1F1F1'
                              : draft.canvasBg,
                      cardBg:
                          draft.cardBg.toUpperCase() === '#151820'
                              ? '#FFFFFF'
                              : draft.cardBg,
                      primaryColor:
                          draft.primaryColor.toUpperCase() === '#6366F1'
                              ? '#303030'
                              : draft.primaryColor,
                  };
        updateDraft(patch);
    };

    const handleReset = () => {
        const base = normalizeTheme(savedTheme ?? DEFAULT_ADMIN_THEME);
        setDraft(base);
        setSavedLocalNotice(false);
        onResetPreview();
    };

    const handleSaveWorkspace = () => {
        if (!canManageWorkspace || saving) return;
        setSaving(true);
        setSaveError(null);
        router.patch(
            '/settings/theme',
            {
                ...draft,
                fontFamily: draft.fontFamily ?? 'inter',
                fontSize: draft.fontSize ?? '14',
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setLocalPreviewTheme(null, orgId);
                    onClose();
                },
                onError: (errors) => {
                    const first = Object.values(errors ?? {})[0];
                    setSaveError(
                        typeof first === 'string'
                            ? first
                            : 'Failed to save workspace theme. Please check your values.',
                    );
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    const handlePreviewLocally = () => {
        setLocalPreviewTheme(draft, orgId);
        onPreviewChange(draft);
        setSavedLocalNotice(true);
    };

    return (
        <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="Theme Customizer"
        >
            <div
                className="fixed inset-0 bg-black/35 backdrop-blur-[1px] transition-opacity"
                onClick={onClose}
                aria-hidden="true"
            />

            <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-5 py-4">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                            <Palette className="h-4 w-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                Admin Theme Studio
                            </h2>
                            <p className="text-[11px] text-[var(--crm-text-muted)]">
                                Live preview across sidebar, canvas & cards
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        aria-label="Close theme customizer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                    {/* Presets Grid */}
                    <div>
                        <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-semibold text-[var(--crm-text)]">
                                Theme Presets
                            </span>
                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                5 curated styles
                            </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                            {THEME_PRESETS.map((preset) => {
                                const selected = draft.preset === preset.id;
                                return (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => handleSelectPreset(preset.theme)}
                                        className={`flex items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition ${
                                            selected
                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                        }`}
                                    >
                                        <div className="flex min-w-0 items-center gap-3">
                                            {/* Mini swatch */}
                                            <div
                                                className="flex h-9 w-12 shrink-0 overflow-hidden rounded-lg border border-black/10 shadow-xs"
                                                style={{ backgroundColor: preset.theme.canvasBg }}
                                            >
                                                <div
                                                    className="h-full w-4"
                                                    style={{ backgroundColor: preset.theme.sidebarBg }}
                                                />
                                                <div className="flex flex-1 flex-col justify-between p-1">
                                                    <div
                                                        className="h-2.5 w-full rounded-xs"
                                                        style={{ backgroundColor: preset.theme.cardBg }}
                                                    />
                                                    <div className="flex gap-0.5">
                                                        <span
                                                            className="h-1.5 w-3 rounded-full"
                                                            style={{ backgroundColor: preset.theme.primaryColor }}
                                                        />
                                                        <span
                                                            className="h-1.5 w-1.5 rounded-full"
                                                            style={{ backgroundColor: preset.theme.accentColor }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--crm-text)]">
                                                    <span className="truncate">{preset.name}</span>
                                                    {preset.theme.mode === 'dark' && (
                                                        <span className="rounded bg-black/10 px-1 py-0.5 text-[9px] uppercase tracking-wider text-[var(--crm-text-muted)] dark:bg-white/10">
                                                            Dark
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                    {preset.description}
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

                    {/* Appearance Mode */}
                    <div>
                        <span className="mb-2 block text-xs font-semibold text-[var(--crm-text)]">
                            Appearance Mode
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => handleModeToggle('light')}
                                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                                    draft.mode === 'light'
                                        ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)] ring-1 ring-[var(--crm-accent)]'
                                        : 'border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:border-[var(--crm-border-strong)]'
                                }`}
                            >
                                <Sun className="h-3.5 w-3.5" />
                                Light
                            </button>
                            <button
                                type="button"
                                onClick={() => handleModeToggle('dark')}
                                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                                    draft.mode === 'dark'
                                        ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)] ring-1 ring-[var(--crm-accent)]'
                                        : 'border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:border-[var(--crm-border-strong)]'
                                }`}
                            >
                                <Moon className="h-3.5 w-3.5" />
                                Dark
                            </button>
                        </div>
                    </div>

                    {/* Color Tokens */}
                    <div>
                        <span className="mb-2 block text-xs font-semibold text-[var(--crm-text)]">
                            Custom Colors
                        </span>
                        <div className="grid grid-cols-2 gap-2.5">
                            {COLOR_FIELDS.map((field) => {
                                const value = draft[field.key];
                                return (
                                    <label
                                        key={field.key}
                                        className="flex flex-col gap-1 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-2"
                                    >
                                        <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                            {field.label}
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="color"
                                                value={
                                                    /^#[0-9A-Fa-f]{6}$/.test(value)
                                                        ? value
                                                        : '#303030'
                                                }
                                                onChange={(e) =>
                                                    updateDraft({
                                                        preset: 'custom',
                                                        [field.key]: e.target.value.toUpperCase(),
                                                    })
                                                }
                                                className="h-6 w-7 cursor-pointer rounded border border-[var(--crm-border)] bg-transparent p-0"
                                            />
                                            <input
                                                type="text"
                                                value={value}
                                                maxLength={7}
                                                onChange={(e) => {
                                                    const nextVal = e.target.value.toUpperCase();
                                                    setDraft((prev) => ({
                                                        ...prev,
                                                        preset: 'custom',
                                                        [field.key]: nextVal,
                                                    }));
                                                    if (/^#[0-9A-Fa-f]{6}$/.test(nextVal)) {
                                                        onPreviewChange({
                                                            ...draft,
                                                            preset: 'custom',
                                                            [field.key]: nextVal,
                                                        });
                                                    }
                                                }}
                                                className="w-full bg-transparent font-mono text-xs text-[var(--crm-text)] focus:outline-none"
                                            />
                                        </div>
                                    </label>
                                );
                            })}
                        </div>
                    </div>

                    {/* Density */}
                    <div>
                        <span className="mb-2 block text-xs font-semibold text-[var(--crm-text)]">
                            Layout Density
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                            {DENSITY_OPTIONS.map((opt) => {
                                const active = draft.density === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => updateDraft({ density: opt.value })}
                                        className={`rounded-xl border px-3 py-2 text-left transition ${
                                            active
                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                                : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                                        }`}
                                    >
                                        <div className="text-xs font-semibold text-[var(--crm-text)]">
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

                    {/* Border Radius */}
                    <div>
                        <span className="mb-2 block text-xs font-semibold text-[var(--crm-text)]">
                            Card Corner Radius
                        </span>
                        <div className="grid grid-cols-5 gap-2">
                            {RADIUS_OPTIONS.map((opt) => {
                                const active = draft.radius === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => updateDraft({ radius: opt.value })}
                                        className={`rounded-xl border px-2 py-2 text-center text-xs font-medium transition ${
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

                    {/* Typography (Font Family) */}
                    <div>
                        <span className="mb-2 block text-xs font-semibold text-[var(--crm-text)]">
                            Typography
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                            {FONT_FAMILY_OPTIONS.map((opt) => {
                                const active = (draft.fontFamily ?? 'inter') === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => updateDraft({ fontFamily: opt.value })}
                                        style={{ fontFamily: FONT_FAMILY_STACKS[opt.value] }}
                                        className={`rounded-xl border px-3 py-2 text-left transition ${
                                            active
                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                                : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                                        }`}
                                    >
                                        <div className="text-xs font-semibold text-[var(--crm-text)]">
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

                    {/* Base Font Size */}
                    <div>
                        <span className="mb-2 block text-xs font-semibold text-[var(--crm-text)]">
                            Base Font Size
                        </span>
                        <div className="grid grid-cols-4 gap-2">
                            {FONT_SIZE_OPTIONS.map((opt) => {
                                const active = (draft.fontSize ?? '14') === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => updateDraft({ fontSize: opt.value })}
                                        className={`rounded-xl border px-2 py-2 text-center transition ${
                                            active
                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                                : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                                        }`}
                                    >
                                        <div className="text-xs font-semibold text-[var(--crm-text)]">
                                            {opt.label}
                                        </div>
                                        <div className="text-[10.5px] text-[var(--crm-text-muted)]">
                                            {opt.hint}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="space-y-2.5 border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-5 py-3.5">
                    {saveError && (
                        <p className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11.5px] font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
                            {saveError}
                        </p>
                    )}
                    {!canManageWorkspace && (
                        <p className="flex items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                            <Monitor className="h-3.5 w-3.5 shrink-0" />
                            Only workspace admins can save themes org-wide. You can preview locally.
                        </p>
                    )}

                    {savedLocalNotice && (
                        <p className="text-[11px] font-medium text-[var(--crm-accent)]">
                            Saved locally in your browser preview.
                        </p>
                    )}

                    <div className="flex items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={handleReset}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset
                        </button>

                        <div className="flex items-center gap-2">
                            {canManageWorkspace ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={handlePreviewLocally}
                                        className="rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Preview Locally
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleSaveWorkspace}
                                        disabled={saving}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] shadow-xs transition hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        {saving ? 'Saving...' : 'Save for Workspace'}
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handlePreviewLocally}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] shadow-xs transition hover:opacity-90"
                                >
                                    <Check className="h-3.5 w-3.5" />
                                    Preview Locally
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </aside>
        </div>
    );
}
