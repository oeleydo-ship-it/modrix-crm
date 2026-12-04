import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    ArrowDown,
    ArrowUp,
    ChevronDown,
    Clipboard,
    Copy,
    FolderOpen,
    ImagePlus,
    Loader2,
    Play,
    Plus,
    RotateCcw,
    Sparkles,
    Trash2,
    Upload,
    Wand2,
} from 'lucide-react';
import type {
    BlockAnimationType,
    BlockSpacing,
    BlockStyleConfig,
    BlockVariant,
    BuilderLeadFormOption,
    PageBlock,
    PageTheme,
} from '@/types/websites';

interface BlockStyleInspectorProps {
    block: PageBlock;
    theme?: Partial<PageTheme> | null;
    leadForms?: BuilderLeadFormOption[];
    brandName?: string;
    onUpdateBlock: (patch: Partial<PageBlock>) => void;
    onUpdateProp: (key: string, value: any) => void;
    onUpdateStyle: (stylePatch: Partial<BlockStyleConfig>) => void;
    onResetStyle: () => void;
    onDeleteBlock: () => void;
    onReplayAnimation: () => void;
    copiedStyle: BlockStyleConfig | null;
    onCopyStyle: (style: BlockStyleConfig) => void;
    onPasteStyle: () => void;
    onOpenMediaPicker?: (onPick: (url: string) => void) => void;
}

const STOCK_BG_PRESETS = [
    {
        label: 'Abstract Mesh',
        url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1600&q=80',
    },
    {
        label: 'Modern Workspace',
        url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80',
    },
    {
        label: 'Luxury Architecture',
        url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80',
    },
    {
        label: 'Dark Tech Grid',
        url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1600&q=80',
    },
];

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none';

const labelCls =
    'mb-1 block text-[11px] font-semibold text-[var(--crm-text-muted)]';

function AccordionSection({
    title,
    defaultOpen = false,
    children,
}: {
    title: string;
    defaultOpen?: boolean;
    children: React.ReactNode;
}) {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-[11.5px] font-bold text-[var(--crm-text)]"
            >
                <span>{title}</span>
                <ChevronDown
                    className={`h-3.5 w-3.5 text-[var(--crm-text-muted)] transition-transform ${
                        open ? 'rotate-180' : ''
                    }`}
                />
            </button>
            {open && (
                <div className="space-y-3 border-t border-[var(--crm-border)] p-3">
                    {children}
                </div>
            )}
        </div>
    );
}

function ColorField({
    label,
    value,
    fallback = '#102D84',
    onChange,
}: {
    label: string;
    value?: string;
    fallback?: string;
    onChange: (next: string | undefined) => void;
}) {
    return (
        <div>
            <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                    {label}
                </span>
                {value && (
                    <button
                        type="button"
                        onClick={() => onChange(undefined)}
                        className="text-[10px] text-[var(--crm-accent)] hover:underline"
                    >
                        Reset
                    </button>
                )}
            </div>
            <div className="flex items-center gap-1.5">
                <input
                    type="color"
                    value={value || fallback}
                    onChange={(e) => onChange(e.target.value)}
                    className="h-7 w-8 shrink-0 cursor-pointer rounded border border-[var(--crm-border)] bg-transparent p-0"
                />
                <input
                    type="text"
                    value={value || ''}
                    placeholder="Auto"
                    onChange={(e) =>
                        onChange(e.target.value.trim() || undefined)
                    }
                    className={inputCls}
                />
            </div>
        </div>
    );
}

function RangeField({
    label,
    value,
    min,
    max,
    step = 1,
    unit = 'px',
    onChange,
    onClear,
}: {
    label: string;
    value?: number;
    min: number;
    max: number;
    step?: number;
    unit?: string;
    onChange: (n: number) => void;
    onClear?: () => void;
}) {
    return (
        <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--crm-text-muted)]">
                    {label}
                </span>
                <span className="flex items-center gap-1.5 tabular-nums text-[var(--crm-text)]">
                    <span>
                        {value !== undefined ? `${value}${unit}` : 'Auto'}
                    </span>
                    {value !== undefined && onClear && (
                        <button
                            type="button"
                            onClick={onClear}
                            className="text-[10px] text-[var(--crm-accent)] hover:underline"
                        >
                            ×
                        </button>
                    )}
                </span>
            </div>
            <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value ?? min}
                onChange={(e) => onChange(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-[var(--crm-accent)]"
            />
        </div>
    );
}

export default function BlockStyleInspector({
    block,
    theme,
    leadForms = [],
    brandName,
    onUpdateBlock,
    onUpdateProp,
    onUpdateStyle,
    onResetStyle,
    onDeleteBlock,
    onReplayAnimation,
    copiedStyle,
    onCopyStyle,
    onPasteStyle,
    onOpenMediaPicker,
}: BlockStyleInspectorProps) {
    const [subTab, setSubTab] = useState<'style' | 'content' | 'effects'>(
        'style',
    );
    const [uploadingBg, setUploadingBg] = useState(false);
    const [uploadingPropImg, setUploadingPropImg] = useState(false);
    const [uploadingLogoImg, setUploadingLogoImg] = useState(false);
    const [aiBusy, setAiBusy] = useState(false);
    const [aiPrompt, setAiPrompt] = useState('');
    const [aiNote, setAiNote] = useState<string | null>(null);
    const bgFileInputRef = useRef<HTMLInputElement | null>(null);
    const propImgInputRef = useRef<HTMLInputElement | null>(null);
    const logoImgInputRef = useRef<HTMLInputElement | null>(null);
    const inspectorScrollRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (inspectorScrollRef.current) {
            inspectorScrollRef.current.scrollTop = 0;
        }
    }, [block.id]);

    const s: BlockStyleConfig = block.style || {};

    const isDarkSurface =
        s.bgType === 'image' ||
        ((!s.bgType || s.bgType === 'preset') &&
            (block.variant === 'dark' ||
                block.variant === 'brand' ||
                block.variant === 'brand_gradient'));

    const autoHeading = isDarkSurface
        ? '#FFFFFF'
        : theme?.textColor || '#0F172A';
    const autoBody = isDarkSurface
        ? '#F1F5F9'
        : theme?.textColor || '#334155';
    const autoMuted = isDarkSurface ? '#CBD5E1' : '#64748B';
    const autoAccent = theme?.accentColor || '#2563EB';
    const autoBtnBg = isDarkSurface
        ? '#FFFFFF'
        : theme?.primaryColor || '#102D84';
    const autoBtnFg = isDarkSurface ? '#0F172A' : '#FFFFFF';
    const autoCardBg = isDarkSurface ? '#0F172A' : '#FFFFFF';
    const autoCardBorder = isDarkSurface ? '#334155' : '#E2E8F0';

    const handleAiRewriteBlock = async (presetInstruction?: string) => {
        const instruction =
            (presetInstruction ?? aiPrompt.trim()) ||
            'Make this block clearer, punchier, and higher-converting.';
        setAiBusy(true);
        setAiNote(null);
        try {
            const res = await axios.post<{
                props: Record<string, any>;
                source?: string;
                provider?: string;
            }>('/website-pages/ai-generate', {
                mode: 'rewrite_block',
                block_type: block.type,
                current_props: block.props,
                instruction,
                tone: presetInstruction || 'Persuasive & Modern',
                brand_name: brandName || block.props?.brand || 'ModrixCRM',
            });
            if (res.data?.props) {
                onUpdateBlock({ props: res.data.props });
                setAiNote(
                    res.data.source === 'ai'
                        ? `Updated via AI (${res.data.provider})`
                        : 'Copy refreshed! (Ctrl+Z to undo)',
                );
                if (!presetInstruction) {
                    setAiPrompt('');
                }
            }
        } catch {
            setAiNote('Could not rewrite block right now.');
        } finally {
            setAiBusy(false);
        }
    };

    const uploadImageFile = async (
        file: File,
        onUploaded: (url: string) => void,
        setBusy: (b: boolean) => void,
    ) => {
        setBusy(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await axios.post<{ url: string }>(
                '/website-pages/upload-media',
                fd,
            );
            if (res.data?.url) {
                onUploaded(res.data.url);
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex h-full min-h-0 flex-col">
            {/* Block Header & Copy/Paste/Reset Style Bar */}
            <div className="shrink-0 border-b border-[var(--crm-border)] px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold uppercase tracking-wider text-[var(--crm-accent)]">
                        {block.type.replace('_', ' ')}
                    </span>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => onCopyStyle(s)}
                            className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            title="Copy block style"
                        >
                            <Copy className="h-3 w-3" />
                        </button>
                        {copiedStyle && (
                            <button
                                type="button"
                                onClick={onPasteStyle}
                                className="rounded p-1 text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                title="Paste copied style onto this block"
                            >
                                <Clipboard className="h-3 w-3" />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onResetStyle}
                            className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            title="Reset custom block style"
                        >
                            <RotateCcw className="h-3 w-3" />
                        </button>
                        <button
                            type="button"
                            onClick={onDeleteBlock}
                            className="rounded p-1 text-rose-600 hover:bg-rose-500/10"
                            title="Remove block"
                        >
                            <Trash2 className="h-3 w-3" />
                        </button>
                    </div>
                </div>

                {/* Sub-tabs: Style | Content | Motion & Advanced */}
                <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-[var(--crm-surface-muted)] p-1 text-[11px] font-semibold">
                    {(
                        [
                            ['style', 'Style & Design'],
                            ['content', 'Content'],
                            ['effects', 'Motion & Pro'],
                        ] as const
                    ).map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            onClick={() => setSubTab(id)}
                            className={`rounded-md py-1 transition ${
                                subTab === id
                                    ? 'bg-[var(--crm-surface)] text-[var(--crm-accent)] shadow-2xs'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div
                ref={inspectorScrollRef}
                className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3"
            >
                {/* ==================== 1. STYLE & DESIGN TAB ==================== */}
                {subTab === 'style' && (
                    <>
                        {/* BACKGROUND & IMAGE BACKGROUND */}
                        <AccordionSection
                            title="Background & Image Background"
                            defaultOpen
                        >
                            <div>
                                <label className={labelCls}>
                                    Background Mode
                                </label>
                                <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1 text-[10.5px] font-semibold">
                                    {(
                                        [
                                            ['preset', 'Preset'],
                                            ['solid', 'Solid'],
                                            ['gradient', 'Gradient'],
                                            ['image', 'Image'],
                                        ] as const
                                    ).map(([mode, lbl]) => (
                                        <button
                                            key={mode}
                                            type="button"
                                            onClick={() =>
                                                onUpdateStyle({ bgType: mode })
                                            }
                                            className={`rounded py-1 transition ${
                                                (s.bgType || 'preset') === mode
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            {lbl}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {(!s.bgType || s.bgType === 'preset') && (
                                <div>
                                    <label className={labelCls}>
                                        Surface Preset
                                    </label>
                                    <select
                                        value={block.variant || 'light'}
                                        onChange={(e) =>
                                            onUpdateBlock({
                                                variant: e.target
                                                    .value as BlockVariant,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="light">
                                            Light Surface
                                        </option>
                                        <option value="muted">
                                            Soft Gray Surface
                                        </option>
                                        <option value="dark">
                                            Dark Midnight
                                        </option>
                                        <option value="brand">
                                            Solid Brand Primary
                                        </option>
                                        <option value="brand_gradient">
                                            Brand Gradient
                                        </option>
                                    </select>
                                </div>
                            )}

                            {s.bgType === 'solid' && (
                                <ColorField
                                    label="Background Color"
                                    value={s.bgColor}
                                    fallback="#0F172A"
                                    onChange={(bgColor) =>
                                        onUpdateStyle({ bgColor })
                                    }
                                />
                            )}

                            {s.bgType === 'gradient' && (
                                <div className="space-y-2.5">
                                    <div className="grid grid-cols-2 gap-2">
                                        <ColorField
                                            label="From Color"
                                            value={s.gradientFrom}
                                            fallback="#102D84"
                                            onChange={(gradientFrom) =>
                                                onUpdateStyle({ gradientFrom })
                                            }
                                        />
                                        <ColorField
                                            label="To Color"
                                            value={s.gradientTo}
                                            fallback="#2563EB"
                                            onChange={(gradientTo) =>
                                                onUpdateStyle({ gradientTo })
                                            }
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className={labelCls}>
                                                Gradient Style
                                            </label>
                                            <select
                                                value={
                                                    s.gradientType || 'linear'
                                                }
                                                onChange={(e) =>
                                                    onUpdateStyle({
                                                        gradientType: e.target
                                                            .value as
                                                            | 'linear'
                                                            | 'radial',
                                                    })
                                                }
                                                className={inputCls}
                                            >
                                                <option value="linear">
                                                    Linear
                                                </option>
                                                <option value="radial">
                                                    Radial Glow
                                                </option>
                                            </select>
                                        </div>
                                        <div>
                                            <RangeField
                                                label="Angle"
                                                value={s.gradientAngle ?? 135}
                                                min={0}
                                                max={360}
                                                step={5}
                                                unit="°"
                                                onChange={(gradientAngle) =>
                                                    onUpdateStyle({
                                                        gradientAngle,
                                                    })
                                                }
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {s.bgType === 'image' && (
                                <div className="space-y-2.5">
                                    <div>
                                        <div className="mb-1 flex items-center justify-between">
                                            <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                                Background Image URL
                                            </span>
                                            <div className="flex items-center gap-2">
                                                {onOpenMediaPicker && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onOpenMediaPicker(
                                                                (url) =>
                                                                    onUpdateStyle({
                                                                        bgImageUrl:
                                                                            url,
                                                                        textColor:
                                                                            s.textColor ||
                                                                            '#FFFFFF',
                                                                    }),
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                                    >
                                                        <FolderOpen className="h-3 w-3" />
                                                        Library
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    disabled={uploadingBg}
                                                    onClick={() =>
                                                        bgFileInputRef.current?.click()
                                                    }
                                                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                                >
                                                    <Upload className="h-3 w-3" />
                                                    {uploadingBg
                                                        ? 'Uploading...'
                                                        : 'Upload'}
                                                </button>
                                            </div>
                                            <input
                                                ref={bgFileInputRef}
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const f =
                                                        e.target.files?.[0];
                                                    if (f) {
                                                        void uploadImageFile(
                                                            f,
                                                            (url) =>
                                                                onUpdateStyle({
                                                                    bgImageUrl:
                                                                        url,
                                                                    textColor:
                                                                        s.textColor ||
                                                                        '#FFFFFF',
                                                                }),
                                                            setUploadingBg,
                                                        );
                                                    }
                                                }}
                                            />
                                        </div>
                                        <input
                                            type="text"
                                            value={s.bgImageUrl || ''}
                                            onChange={(e) =>
                                                onUpdateStyle({
                                                    bgImageUrl: e.target.value,
                                                })
                                            }
                                            placeholder="https://... or upload"
                                            className={inputCls}
                                        />
                                    </div>

                                    <div>
                                        <span className="mb-1 block text-[10.5px] font-semibold text-[var(--crm-text-muted)]">
                                            Quick Stock Backgrounds:
                                        </span>
                                        <div className="grid grid-cols-2 gap-1.5">
                                            {STOCK_BG_PRESETS.map((st) => (
                                                <button
                                                    key={st.label}
                                                    type="button"
                                                    onClick={() =>
                                                        onUpdateStyle({
                                                            bgImageUrl: st.url,
                                                            textColor:
                                                                s.textColor ||
                                                                '#FFFFFF',
                                                            bgOverlayColor:
                                                                s.bgOverlayColor ||
                                                                '#0F172A',
                                                            bgOverlayOpacity:
                                                                s.bgOverlayOpacity ??
                                                                60,
                                                        })
                                                    }
                                                    className="truncate rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-left text-[10.5px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                                >
                                                    <ImagePlus className="mr-1 inline h-3 w-3 text-[var(--crm-accent)]" />
                                                    {st.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-1.5">
                                        <div>
                                            <label className={labelCls}>
                                                Size
                                            </label>
                                            <select
                                                value={s.bgSize || 'cover'}
                                                onChange={(e) =>
                                                    onUpdateStyle({
                                                        bgSize: e.target
                                                            .value as any,
                                                    })
                                                }
                                                className={inputCls}
                                            >
                                                <option value="cover">
                                                    Cover
                                                </option>
                                                <option value="contain">
                                                    Contain
                                                </option>
                                                <option value="auto">
                                                    Auto
                                                </option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className={labelCls}>
                                                Position
                                            </label>
                                            <select
                                                value={s.bgPosition || 'center'}
                                                onChange={(e) =>
                                                    onUpdateStyle({
                                                        bgPosition: e.target
                                                            .value as any,
                                                    })
                                                }
                                                className={inputCls}
                                            >
                                                <option value="center">
                                                    Center
                                                </option>
                                                <option value="top">Top</option>
                                                <option value="bottom">
                                                    Bottom
                                                </option>
                                                <option value="left">
                                                    Left
                                                </option>
                                                <option value="right">
                                                    Right
                                                </option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className={labelCls}>
                                                Parallax
                                            </label>
                                            <select
                                                value={
                                                    s.bgAttachment || 'scroll'
                                                }
                                                onChange={(e) =>
                                                    onUpdateStyle({
                                                        bgAttachment: e.target
                                                            .value as any,
                                                    })
                                                }
                                                className={inputCls}
                                            >
                                                <option value="scroll">
                                                    Normal
                                                </option>
                                                <option value="fixed">
                                                    Fixed
                                                </option>
                                            </select>
                                        </div>
                                    </div>

                                    <ColorField
                                        label="Overlay Tint Color"
                                        value={s.bgOverlayColor}
                                        fallback="#0F172A"
                                        onChange={(bgOverlayColor) =>
                                            onUpdateStyle({ bgOverlayColor })
                                        }
                                    />

                                    <RangeField
                                        label="Overlay Opacity"
                                        value={s.bgOverlayOpacity ?? 55}
                                        min={0}
                                        max={95}
                                        step={5}
                                        unit="%"
                                        onChange={(bgOverlayOpacity) =>
                                            onUpdateStyle({ bgOverlayOpacity })
                                        }
                                    />

                                    <RangeField
                                        label="Background Blur"
                                        value={s.bgBlur ?? 0}
                                        min={0}
                                        max={16}
                                        step={1}
                                        unit="px"
                                        onChange={(bgBlur) =>
                                            onUpdateStyle({ bgBlur })
                                        }
                                    />
                                </div>
                            )}
                        </AccordionSection>

                        {/* COLORS */}
                        <AccordionSection title="Colors & Buttons" defaultOpen>
                            <div className="grid grid-cols-2 gap-2.5">
                                <ColorField
                                    label="Heading Color"
                                    value={s.headingColor}
                                    fallback={autoHeading}
                                    onChange={(headingColor) =>
                                        onUpdateStyle({ headingColor })
                                    }
                                />
                                <ColorField
                                    label="Body Text Color"
                                    value={s.textColor}
                                    fallback={autoBody}
                                    onChange={(textColor) =>
                                        onUpdateStyle({ textColor })
                                    }
                                />
                                <ColorField
                                    label="Subtext / Muted"
                                    value={s.mutedColor}
                                    fallback={autoMuted}
                                    onChange={(mutedColor) =>
                                        onUpdateStyle({ mutedColor })
                                    }
                                />
                                <ColorField
                                    label="Block Accent"
                                    value={s.accentColor}
                                    fallback={autoAccent}
                                    onChange={(accentColor) =>
                                        onUpdateStyle({ accentColor })
                                    }
                                />
                                <ColorField
                                    label="Button Fill"
                                    value={s.buttonBgColor}
                                    fallback={autoBtnBg}
                                    onChange={(buttonBgColor) =>
                                        onUpdateStyle({ buttonBgColor })
                                    }
                                />
                                <ColorField
                                    label="Button Text"
                                    value={s.buttonTextColor}
                                    fallback={autoBtnFg}
                                    onChange={(buttonTextColor) =>
                                        onUpdateStyle({ buttonTextColor })
                                    }
                                />
                                <ColorField
                                    label="Card Fill"
                                    value={s.cardBgColor}
                                    fallback={autoCardBg}
                                    onChange={(cardBgColor) =>
                                        onUpdateStyle({ cardBgColor })
                                    }
                                />
                                <ColorField
                                    label="Card Border"
                                    value={s.cardBorderColor}
                                    fallback={autoCardBorder}
                                    onChange={(cardBorderColor) =>
                                        onUpdateStyle({ cardBorderColor })
                                    }
                                />
                            </div>
                        </AccordionSection>

                        {/* TYPOGRAPHY & FONT SETTINGS */}
                        <AccordionSection title="Font & Typography">
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelCls}>
                                        Font Family
                                    </label>
                                    <select
                                        value={s.fontFamily || 'inherit'}
                                        onChange={(e) =>
                                            onUpdateStyle({
                                                fontFamily: e.target
                                                    .value as any,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="inherit">
                                            Inherit Page Font
                                        </option>
                                        <option value="inter">
                                            Inter Sans
                                        </option>
                                        <option value="poppins">
                                            Jakarta / Geometric
                                        </option>
                                        <option value="dm_sans">
                                            DM Sans
                                        </option>
                                        <option value="space_grotesk">
                                            Space Grotesk
                                        </option>
                                        <option value="serif">
                                            Playfair / Serif
                                        </option>
                                        <option value="mono">
                                            JetBrains Mono
                                        </option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Heading Weight
                                    </label>
                                    <select
                                        value={s.fontWeight || ''}
                                        onChange={(e) =>
                                            onUpdateStyle({
                                                fontWeight:
                                                    (e.target.value as any) ||
                                                    undefined,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="">Default</option>
                                        <option value="400">Regular (400)</option>
                                        <option value="500">Medium (500)</option>
                                        <option value="600">Semibold (600)</option>
                                        <option value="700">Bold (700)</option>
                                        <option value="800">Extrabold (800)</option>
                                        <option value="900">Black (900)</option>
                                    </select>
                                </div>
                            </div>

                            <RangeField
                                label="Heading Font Size"
                                value={s.headingSizePx}
                                min={22}
                                max={76}
                                step={1}
                                unit="px"
                                onChange={(headingSizePx) =>
                                    onUpdateStyle({ headingSizePx })
                                }
                                onClear={() =>
                                    onUpdateStyle({ headingSizePx: undefined })
                                }
                            />

                            <RangeField
                                label="Body Font Size"
                                value={s.bodySizePx}
                                min={12}
                                max={22}
                                step={1}
                                unit="px"
                                onChange={(bodySizePx) =>
                                    onUpdateStyle({ bodySizePx })
                                }
                                onClear={() =>
                                    onUpdateStyle({ bodySizePx: undefined })
                                }
                            />

                            <RangeField
                                label="Heading Line Height"
                                value={s.lineHeight}
                                min={1.0}
                                max={1.8}
                                step={0.05}
                                unit=""
                                onChange={(lineHeight) =>
                                    onUpdateStyle({ lineHeight })
                                }
                                onClear={() =>
                                    onUpdateStyle({ lineHeight: undefined })
                                }
                            />

                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelCls}>
                                        Letter Spacing
                                    </label>
                                    <select
                                        value={s.letterSpacing || ''}
                                        onChange={(e) =>
                                            onUpdateStyle({
                                                letterSpacing:
                                                    e.target.value || undefined,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="">Default</option>
                                        <option value="-0.04em">
                                            Tight (-0.04em)
                                        </option>
                                        <option value="-0.02em">
                                            Snug (-0.02em)
                                        </option>
                                        <option value="0em">Normal (0)</option>
                                        <option value="0.04em">
                                            Wide (+0.04em)
                                        </option>
                                        <option value="0.1em">
                                            Expanded (+0.1em)
                                        </option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Text Case
                                    </label>
                                    <select
                                        value={s.textTransform || 'none'}
                                        onChange={(e) =>
                                            onUpdateStyle({
                                                textTransform: e.target
                                                    .value as any,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="none">Normal</option>
                                        <option value="uppercase">
                                            UPPERCASE
                                        </option>
                                        <option value="capitalize">
                                            Capitalize
                                        </option>
                                        <option value="lowercase">
                                            lowercase
                                        </option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className={labelCls}>
                                    Text Alignment
                                </label>
                                <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1 text-xs">
                                    {(
                                        [
                                            ['inherit', 'Auto', null],
                                            ['left', 'Left', AlignLeft],
                                            ['center', 'Center', AlignCenter],
                                            ['right', 'Right', AlignRight],
                                        ] as const
                                    ).map(([al, lbl, Icon]) => (
                                        <button
                                            key={al}
                                            type="button"
                                            onClick={() =>
                                                onUpdateStyle({ textAlign: al })
                                            }
                                            className={`flex items-center justify-center gap-1 rounded py-1 text-[11px] font-semibold ${
                                                (s.textAlign || 'inherit') ===
                                                al
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'text-[var(--crm-text-muted)]'
                                            }`}
                                        >
                                            {Icon ? (
                                                <Icon className="h-3.5 w-3.5" />
                                            ) : (
                                                lbl
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </AccordionSection>

                        {/* SPACING, CONTAINER & GAPS */}
                        <AccordionSection title="Spacing, Container & Gaps">
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelCls}>
                                        Preset Rhythm
                                    </label>
                                    <select
                                        value={block.spacing || 'normal'}
                                        onChange={(e) =>
                                            onUpdateBlock({
                                                spacing: e.target
                                                    .value as BlockSpacing,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="compact">Compact</option>
                                        <option value="normal">Balanced</option>
                                        <option value="spacious">
                                            Spacious
                                        </option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Container Width
                                    </label>
                                    <select
                                        value={s.containerWidth || 'default'}
                                        onChange={(e) =>
                                            onUpdateStyle({
                                                containerWidth: e.target
                                                    .value as any,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="default">Default</option>
                                        <option value="narrow">
                                            Narrow (768px)
                                        </option>
                                        <option value="standard">
                                            Standard (1152px)
                                        </option>
                                        <option value="wide">
                                            Wide (1380px)
                                        </option>
                                        <option value="full">
                                            Full Bleed (100%)
                                        </option>
                                    </select>
                                </div>
                            </div>

                            <RangeField
                                label="Padding Top"
                                value={s.paddingTop}
                                min={0}
                                max={200}
                                step={4}
                                onChange={(paddingTop) =>
                                    onUpdateStyle({ paddingTop })
                                }
                                onClear={() =>
                                    onUpdateStyle({ paddingTop: undefined })
                                }
                            />
                            <RangeField
                                label="Padding Bottom"
                                value={s.paddingBottom}
                                min={0}
                                max={200}
                                step={4}
                                onChange={(paddingBottom) =>
                                    onUpdateStyle({ paddingBottom })
                                }
                                onClear={() =>
                                    onUpdateStyle({ paddingBottom: undefined })
                                }
                            />
                            <RangeField
                                label="Horizontal Padding (Left / Right)"
                                value={s.paddingX}
                                min={0}
                                max={120}
                                step={4}
                                onChange={(paddingX) =>
                                    onUpdateStyle({ paddingX })
                                }
                                onClear={() =>
                                    onUpdateStyle({ paddingX: undefined })
                                }
                            />
                            <RangeField
                                label="Grid / Column Gap"
                                value={s.gap}
                                min={0}
                                max={64}
                                step={2}
                                onChange={(gap) => onUpdateStyle({ gap })}
                                onClear={() =>
                                    onUpdateStyle({ gap: undefined })
                                }
                            />
                            <RangeField
                                label="Heading-to-Copy Gap"
                                value={s.contentGap}
                                min={4}
                                max={48}
                                step={2}
                                onChange={(contentGap) =>
                                    onUpdateStyle({ contentGap })
                                }
                                onClear={() =>
                                    onUpdateStyle({ contentGap: undefined })
                                }
                            />

                            <div className="grid grid-cols-2 gap-2">
                                <RangeField
                                    label="Margin Top"
                                    value={s.marginTop}
                                    min={0}
                                    max={120}
                                    step={4}
                                    onChange={(marginTop) =>
                                        onUpdateStyle({ marginTop })
                                    }
                                    onClear={() =>
                                        onUpdateStyle({ marginTop: undefined })
                                    }
                                />
                                <RangeField
                                    label="Margin Bottom"
                                    value={s.marginBottom}
                                    min={0}
                                    max={120}
                                    step={4}
                                    onChange={(marginBottom) =>
                                        onUpdateStyle({ marginBottom })
                                    }
                                    onClear={() =>
                                        onUpdateStyle({
                                            marginBottom: undefined,
                                        })
                                    }
                                />
                            </div>
                        </AccordionSection>

                        {/* BORDERS, SHADOWS & SHAPE DIVIDERS */}
                        <AccordionSection title="Borders, Shadow & Dividers">
                            <RangeField
                                label="Section Corner Radius"
                                value={s.borderRadius}
                                min={0}
                                max={40}
                                step={2}
                                onChange={(borderRadius) =>
                                    onUpdateStyle({ borderRadius })
                                }
                                onClear={() =>
                                    onUpdateStyle({ borderRadius: undefined })
                                }
                            />

                            <div className="grid grid-cols-2 gap-2">
                                <RangeField
                                    label="Border Width"
                                    value={s.borderWidth}
                                    min={0}
                                    max={8}
                                    step={1}
                                    onChange={(borderWidth) =>
                                        onUpdateStyle({ borderWidth })
                                    }
                                    onClear={() =>
                                        onUpdateStyle({
                                            borderWidth: undefined,
                                        })
                                    }
                                />
                                <div>
                                    <label className={labelCls}>
                                        Box Shadow
                                    </label>
                                    <select
                                        value={s.boxShadow || 'none'}
                                        onChange={(e) =>
                                            onUpdateStyle({
                                                boxShadow: e.target
                                                    .value as any,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="none">None</option>
                                        <option value="sm">Subtle</option>
                                        <option value="md">Medium</option>
                                        <option value="lg">Large</option>
                                        <option value="xl">Extra Large</option>
                                        <option value="2xl">2XL Deep</option>
                                    </select>
                                </div>
                            </div>

                            {Boolean(s.borderWidth) && (
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className={labelCls}>
                                            Border Style
                                        </label>
                                        <select
                                            value={s.borderStyle || 'solid'}
                                            onChange={(e) =>
                                                onUpdateStyle({
                                                    borderStyle: e.target
                                                        .value as any,
                                                })
                                            }
                                            className={inputCls}
                                        >
                                            <option value="solid">Solid</option>
                                            <option value="dashed">
                                                Dashed
                                            </option>
                                            <option value="dotted">
                                                Dotted
                                            </option>
                                        </select>
                                    </div>
                                    <ColorField
                                        label="Border Color"
                                        value={s.borderColor}
                                        fallback="#CBD5E1"
                                        onChange={(borderColor) =>
                                            onUpdateStyle({ borderColor })
                                        }
                                    />
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2 border-t border-[var(--crm-border)] pt-2.5">
                                <div>
                                    <label className={labelCls}>
                                        Top Shape Divider
                                    </label>
                                    <select
                                        value={s.topDivider || 'none'}
                                        onChange={(e) =>
                                            onUpdateStyle({
                                                topDivider: e.target
                                                    .value as any,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="none">None</option>
                                        <option value="wave">Wave</option>
                                        <option value="curve">Curve</option>
                                        <option value="tilt">Diagonal</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Bottom Shape Divider
                                    </label>
                                    <select
                                        value={s.bottomDivider || 'none'}
                                        onChange={(e) =>
                                            onUpdateStyle({
                                                bottomDivider: e.target
                                                    .value as any,
                                            })
                                        }
                                        className={inputCls}
                                    >
                                        <option value="none">None</option>
                                        <option value="wave">Wave</option>
                                        <option value="curve">Curve</option>
                                        <option value="tilt">Diagonal</option>
                                    </select>
                                </div>
                            </div>
                            {((s.topDivider && s.topDivider !== 'none') ||
                                (s.bottomDivider &&
                                    s.bottomDivider !== 'none')) && (
                                <div className="grid grid-cols-2 gap-2">
                                    {s.topDivider &&
                                        s.topDivider !== 'none' && (
                                            <ColorField
                                                label="Top Divider Fill"
                                                value={s.topDividerColor}
                                                fallback="#FFFFFF"
                                                onChange={(topDividerColor) =>
                                                    onUpdateStyle({
                                                        topDividerColor,
                                                    })
                                                }
                                            />
                                        )}
                                    {s.bottomDivider &&
                                        s.bottomDivider !== 'none' && (
                                            <ColorField
                                                label="Bottom Divider Fill"
                                                value={s.bottomDividerColor}
                                                fallback="#FFFFFF"
                                                onChange={(
                                                    bottomDividerColor,
                                                ) =>
                                                    onUpdateStyle({
                                                        bottomDividerColor,
                                                    })
                                                }
                                            />
                                        )}
                                </div>
                            )}
                        </AccordionSection>
                    </>
                )}

                {/* ==================== 2. CONTENT TAB ==================== */}
                {subTab === 'content' && (
                    <div className="space-y-3">
                        {/* AI Block Copywriter Bar */}
                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/45 p-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--crm-text)]">
                                    <Wand2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    AI Section Copywriter
                                </span>
                                {aiBusy && (
                                    <Loader2 className="h-3 w-3 animate-spin text-[var(--crm-accent)]" />
                                )}
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1">
                                {[
                                    ['Persuasive', 'Make copy more persuasive and benefit-driven'],
                                    ['Shorten', 'Make copy concise, punchy, and direct'],
                                    ['Urgent', 'Add urgency and action-oriented CTA'],
                                    ['Executive', 'Use an executive, enterprise-ready tone'],
                                ].map(([chip, instr]) => (
                                    <button
                                        key={chip}
                                        type="button"
                                        disabled={aiBusy}
                                        onClick={() =>
                                            void handleAiRewriteBlock(instr)
                                        }
                                        className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--crm-text)] hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)] disabled:opacity-50"
                                    >
                                        {chip}
                                    </button>
                                ))}
                            </div>
                            <div className="mt-2 flex gap-1">
                                <input
                                    type="text"
                                    value={aiPrompt}
                                    onChange={(e) =>
                                        setAiPrompt(e.target.value)
                                    }
                                    placeholder="Custom rewrite prompt..."
                                    className={inputCls}
                                />
                                <button
                                    type="button"
                                    disabled={aiBusy}
                                    onClick={() => void handleAiRewriteBlock()}
                                    className="shrink-0 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                >
                                    <Sparkles className="h-3 w-3" />
                                </button>
                            </div>
                            {aiNote && (
                                <p className="mt-1 text-[10px] font-medium text-emerald-600">
                                    {aiNote}
                                </p>
                            )}
                        </div>

                        {'brand' in block.props && (
                            <div>
                                <label className={labelCls}>Brand Name</label>
                                <input
                                    type="text"
                                    value={block.props.brand || ''}
                                    onChange={(e) =>
                                        onUpdateProp('brand', e.target.value)
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {block.type === 'navbar' && (
                            <>
                                <div>
                                    <div className="mb-1 flex items-center justify-between">
                                        <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                            Brand Logo URL (optional)
                                        </span>
                                        <div className="flex items-center gap-2">
                                            {onOpenMediaPicker && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onOpenMediaPicker(
                                                            (url) =>
                                                                onUpdateProp(
                                                                    'logoUrl',
                                                                    url,
                                                                ),
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                                >
                                                    <FolderOpen className="h-3 w-3" />
                                                    Library
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                disabled={uploadingLogoImg}
                                                onClick={() =>
                                                    logoImgInputRef.current?.click()
                                                }
                                                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                            >
                                                <Upload className="h-3 w-3" />
                                                {uploadingLogoImg
                                                    ? 'Uploading...'
                                                    : 'Upload'}
                                            </button>
                                            <input
                                                ref={logoImgInputRef}
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const f =
                                                        e.target.files?.[0];
                                                    if (f) {
                                                        void uploadImageFile(
                                                            f,
                                                            (url) =>
                                                                onUpdateProp(
                                                                    'logoUrl',
                                                                    url,
                                                                ),
                                                            setUploadingLogoImg,
                                                        );
                                                    }
                                                }}
                                            />
                                        </div>
                                    </div>
                                    <input
                                        type="text"
                                        value={block.props.logoUrl || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'logoUrl',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Leave empty for monogram badge"
                                        className={inputCls}
                                    />
                                </div>
                                <label className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)]">
                                    <span>Sticky Header on Scroll</span>
                                    <input
                                        type="checkbox"
                                        checked={Boolean(block.props.sticky)}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'sticky',
                                                e.target.checked,
                                            )
                                        }
                                        className="rounded border-[var(--crm-border-strong)]"
                                    />
                                </label>
                            </>
                        )}

                        {'badge' in block.props && (
                            <div>
                                <label className={labelCls}>Top Badge</label>
                                <input
                                    type="text"
                                    value={block.props.badge || ''}
                                    onChange={(e) =>
                                        onUpdateProp('badge', e.target.value)
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'eyebrow' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Eyebrow Label
                                </label>
                                <input
                                    type="text"
                                    value={block.props.eyebrow || ''}
                                    onChange={(e) =>
                                        onUpdateProp('eyebrow', e.target.value)
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'headline' in block.props && (
                            <div>
                                <label className={labelCls}>Headline</label>
                                <textarea
                                    rows={2}
                                    value={block.props.headline || ''}
                                    onChange={(e) =>
                                        onUpdateProp('headline', e.target.value)
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'subheadline' in block.props && (
                            <div>
                                <label className={labelCls}>Subheadline</label>
                                <textarea
                                    rows={3}
                                    value={block.props.subheadline || ''}
                                    onChange={(e) =>
                                        onUpdateProp(
                                            'subheadline',
                                            e.target.value,
                                        )
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'body' in block.props && (
                            <div>
                                <label className={labelCls}>Body Copy</label>
                                <textarea
                                    rows={3}
                                    value={block.props.body || ''}
                                    onChange={(e) =>
                                        onUpdateProp('body', e.target.value)
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'content' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Article / Long-Form Copy
                                </label>
                                <textarea
                                    rows={7}
                                    value={block.props.content || ''}
                                    onChange={(e) =>
                                        onUpdateProp('content', e.target.value)
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {('authorName' in block.props ||
                            'authorRole' in block.props) && (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelCls}>
                                        Author / Sign-off
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.authorName || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'authorName',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Role / Title
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.authorRole || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'authorRole',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        )}

                        {'html' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Custom HTML / Embed Code
                                </label>
                                <textarea
                                    rows={6}
                                    value={block.props.html || ''}
                                    onChange={(e) =>
                                        onUpdateProp('html', e.target.value)
                                    }
                                    placeholder="<iframe src='https://calendly.com/...' width='100%' height='650'></iframe>"
                                    className={`${inputCls} font-mono text-[11px]`}
                                />
                            </div>
                        )}

                        {'trustNote' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Trust / Microcopy Note
                                </label>
                                <input
                                    type="text"
                                    value={block.props.trustNote || ''}
                                    onChange={(e) =>
                                        onUpdateProp(
                                            'trustNote',
                                            e.target.value,
                                        )
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'tagline' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Footer Tagline
                                </label>
                                <input
                                    type="text"
                                    value={block.props.tagline || ''}
                                    onChange={(e) =>
                                        onUpdateProp('tagline', e.target.value)
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'copyright' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Copyright Notice
                                </label>
                                <input
                                    type="text"
                                    value={block.props.copyright || ''}
                                    onChange={(e) =>
                                        onUpdateProp(
                                            'copyright',
                                            e.target.value,
                                        )
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'targetDate' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Countdown Target Date &amp; Time
                                </label>
                                <input
                                    type="datetime-local"
                                    value={
                                        block.props.targetDate
                                            ? String(
                                                  block.props.targetDate,
                                              ).slice(0, 16)
                                            : ''
                                    }
                                    onChange={(e) =>
                                        onUpdateProp(
                                            'targetDate',
                                            e.target.value,
                                        )
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {block.type === 'comparison_table' && (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelCls}>
                                        Your Brand Column
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.ourLabel || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'ourLabel',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Competitor Column
                                    </label>
                                    <input
                                        type="text"
                                        value={
                                            block.props.competitorLabel || ''
                                        }
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'competitorLabel',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        )}

                        {block.type === 'contact_info_map' && (
                            <div className="space-y-2 border-t border-[var(--crm-border)] pt-2.5">
                                <div>
                                    <label className={labelCls}>
                                        Street Address
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.address || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'address',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className={labelCls}>
                                            Phone
                                        </label>
                                        <input
                                            type="text"
                                            value={block.props.phone || ''}
                                            onChange={(e) =>
                                                onUpdateProp(
                                                    'phone',
                                                    e.target.value,
                                                )
                                            }
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>
                                            Email
                                        </label>
                                        <input
                                            type="email"
                                            value={block.props.email || ''}
                                            onChange={(e) =>
                                                onUpdateProp(
                                                    'email',
                                                    e.target.value,
                                                )
                                            }
                                            className={inputCls}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Business Hours
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.hours || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'hours',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Google Maps Location Query
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.mapQuery || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'mapQuery',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="e.g. One World Trade Center New York"
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        )}

                        {block.type === 'newsletter_signup' && (
                            <div className="space-y-2 border-t border-[var(--crm-border)] pt-2.5">
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className={labelCls}>
                                            Button Label
                                        </label>
                                        <input
                                            type="text"
                                            value={block.props.buttonText || ''}
                                            onChange={(e) =>
                                                onUpdateProp(
                                                    'buttonText',
                                                    e.target.value,
                                                )
                                            }
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>
                                            CRM Contact Tag
                                        </label>
                                        <input
                                            type="text"
                                            value={block.props.leadTag || ''}
                                            onChange={(e) =>
                                                onUpdateProp(
                                                    'leadTag',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="newsletter"
                                            className={inputCls}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Input Placeholder
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.placeholder || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'placeholder',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Privacy Note
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.privacyNote || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'privacyNote',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        )}

                        {block.type === 'lead_form' && (
                            <div className="space-y-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-2.5">
                                {leadForms.length > 0 && (
                                    <div>
                                        <label className={labelCls}>
                                            Form Source (CRM Lead Forms)
                                        </label>
                                        <select
                                            value={String(
                                                block.props.leadFormId || '',
                                            )}
                                            onChange={(e) =>
                                                onUpdateProp(
                                                    'leadFormId',
                                                    e.target.value
                                                        ? Number(e.target.value)
                                                        : null,
                                                )
                                            }
                                            className={inputCls}
                                        >
                                            <option value="">
                                                Built-in Quick Lead Form
                                            </option>
                                            {leadForms.map((lf) => (
                                                <option
                                                    key={lf.id}
                                                    value={lf.id}
                                                >
                                                    {lf.name} (
                                                    {(lf.fields || []).length}{' '}
                                                    fields)
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {!block.props.leadFormId && (
                                    <div className="space-y-1.5">
                                        <span className={labelCls}>
                                            Built-in Form Fields
                                        </span>
                                        {(
                                            [
                                                ['collectPhone', 'Phone Number Field'],
                                                ['collectCompany', 'Company Name Field'],
                                                ['collectMessage', 'Message / Inquiry Box'],
                                            ] as const
                                        ).map(([fk, flbl]) => (
                                            <label
                                                key={fk}
                                                className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)]"
                                            >
                                                <span>{flbl}</span>
                                                <input
                                                    type="checkbox"
                                                    checked={
                                                        block.props[fk] !==
                                                        false
                                                    }
                                                    onChange={(e) =>
                                                        onUpdateProp(
                                                            fk,
                                                            e.target.checked,
                                                        )
                                                    }
                                                    className="rounded border-[var(--crm-border-strong)]"
                                                />
                                            </label>
                                        ))}
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className={labelCls}>
                                            Submit Button
                                        </label>
                                        <input
                                            type="text"
                                            value={block.props.submitText || ''}
                                            onChange={(e) =>
                                                onUpdateProp(
                                                    'submitText',
                                                    e.target.value,
                                                )
                                            }
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>
                                            CRM Tag (optional)
                                        </label>
                                        <input
                                            type="text"
                                            value={block.props.leadTag || ''}
                                            onChange={(e) =>
                                                onUpdateProp(
                                                    'leadTag',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="vip-demo"
                                            className={inputCls}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className={labelCls}>
                                        Thank-You Message
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.successMessage || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'successMessage',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        )}

                        {'mediaPosition' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Media Column Position
                                </label>
                                <select
                                    value={
                                        block.props.mediaPosition || 'right'
                                    }
                                    onChange={(e) =>
                                        onUpdateProp(
                                            'mediaPosition',
                                            e.target.value,
                                        )
                                    }
                                    className={inputCls}
                                >
                                    <option value="right">Media on Right</option>
                                    <option value="left">Media on Left</option>
                                </select>
                            </div>
                        )}

                        {'columns' in block.props && (
                            <div>
                                <label className={labelCls}>Grid Columns</label>
                                <select
                                    value={String(block.props.columns || 3)}
                                    onChange={(e) =>
                                        onUpdateProp(
                                            'columns',
                                            Number(e.target.value),
                                        )
                                    }
                                    className={inputCls}
                                >
                                    <option value="2">2 Columns</option>
                                    <option value="3">3 Columns</option>
                                    <option value="4">4 Columns</option>
                                </select>
                            </div>
                        )}

                        {'imageUrl' in block.props && (
                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                        Showcase Image URL
                                    </span>
                                    <div className="flex items-center gap-2">
                                        {onOpenMediaPicker && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onOpenMediaPicker((url) =>
                                                        onUpdateProp(
                                                            'imageUrl',
                                                            url,
                                                        ),
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                            >
                                                <FolderOpen className="h-3 w-3" />
                                                Library
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={uploadingPropImg}
                                            onClick={() =>
                                                propImgInputRef.current?.click()
                                            }
                                            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                        >
                                            <Upload className="h-3 w-3" />
                                            {uploadingPropImg
                                                ? 'Uploading...'
                                                : 'Upload'}
                                        </button>
                                    </div>
                                    <input
                                        ref={propImgInputRef}
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) {
                                                void uploadImageFile(
                                                    f,
                                                    (url) =>
                                                        onUpdateProp(
                                                            'imageUrl',
                                                            url,
                                                        ),
                                                    setUploadingPropImg,
                                                );
                                            }
                                        }}
                                    />
                                </div>
                                <input
                                    type="text"
                                    value={block.props.imageUrl || ''}
                                    onChange={(e) =>
                                        onUpdateProp('imageUrl', e.target.value)
                                    }
                                    placeholder="https://..."
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'videoUrl' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    YouTube / Vimeo URL
                                </label>
                                <input
                                    type="url"
                                    value={block.props.videoUrl || ''}
                                    onChange={(e) =>
                                        onUpdateProp('videoUrl', e.target.value)
                                    }
                                    placeholder="https://www.youtube.com/watch?v=..."
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'caption' in block.props && (
                            <div>
                                <label className={labelCls}>
                                    Video / Media Caption
                                </label>
                                <input
                                    type="text"
                                    value={block.props.caption || ''}
                                    onChange={(e) =>
                                        onUpdateProp('caption', e.target.value)
                                    }
                                    className={inputCls}
                                />
                            </div>
                        )}

                        {'primaryCtaText' in block.props && (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelCls}>
                                        Primary Button
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.primaryCtaText || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'primaryCtaText',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Primary Link
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.primaryCtaHref || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'primaryCtaHref',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        )}

                        {'secondaryCtaText' in block.props && (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelCls}>
                                        Secondary Button
                                    </label>
                                    <input
                                        type="text"
                                        value={
                                            block.props.secondaryCtaText || ''
                                        }
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'secondaryCtaText',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Secondary Link
                                    </label>
                                    <input
                                        type="text"
                                        value={
                                            block.props.secondaryCtaHref || ''
                                        }
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'secondaryCtaHref',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        )}

                        {'ctaText' in block.props && (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelCls}>
                                        Button Text
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.ctaText || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'ctaText',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Button Link
                                    </label>
                                    <input
                                        type="text"
                                        value={block.props.ctaHref || ''}
                                        onChange={(e) =>
                                            onUpdateProp(
                                                'ctaHref',
                                                e.target.value,
                                            )
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        )}

                        {/* Navigation / Footer Links Editor */}
                        {Array.isArray(block.props.links) && (
                            <div className="space-y-2 border-t border-[var(--crm-border)] pt-3">
                                <div className="flex items-center justify-between">
                                    <span className={labelCls}>
                                        Navigation Links ({block.props.links.length})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            onUpdateProp('links', [
                                                ...block.props.links,
                                                {
                                                    label: 'New Link',
                                                    href: '#features',
                                                },
                                            ])
                                        }
                                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                                    >
                                        <Plus className="h-3 w-3" /> Add Link
                                    </button>
                                </div>
                                {block.props.links.map(
                                    (
                                        lnk: { label: string; href: string },
                                        i: number,
                                    ) => (
                                        <div
                                            key={i}
                                            className="grid grid-cols-12 items-center gap-1.5"
                                        >
                                            <input
                                                type="text"
                                                value={lnk.label || ''}
                                                placeholder="Label"
                                                onChange={(e) => {
                                                    const next = [
                                                        ...block.props.links,
                                                    ];
                                                    next[i] = {
                                                        ...next[i],
                                                        label: e.target.value,
                                                    };
                                                    onUpdateProp('links', next);
                                                }}
                                                className={`col-span-5 ${inputCls}`}
                                            />
                                            <input
                                                type="text"
                                                value={lnk.href || ''}
                                                placeholder="#section or /url"
                                                onChange={(e) => {
                                                    const next = [
                                                        ...block.props.links,
                                                    ];
                                                    next[i] = {
                                                        ...next[i],
                                                        href: e.target.value,
                                                    };
                                                    onUpdateProp('links', next);
                                                }}
                                                className={`col-span-6 ${inputCls}`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onUpdateProp(
                                                        'links',
                                                        block.props.links.filter(
                                                            (
                                                                _: unknown,
                                                                idx: number,
                                                            ) => idx !== i,
                                                        ),
                                                    )
                                                }
                                                className="col-span-1 flex justify-center text-rose-600 hover:opacity-80"
                                                title="Remove link"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    ),
                                )}
                            </div>
                        )}

                        {/* String List Editor (Bullets or Logos) */}
                        {(Array.isArray(block.props.bullets) ||
                            Array.isArray(block.props.logos)) &&
                            (() => {
                                const listKey = Array.isArray(
                                    block.props.bullets,
                                )
                                    ? 'bullets'
                                    : 'logos';
                                const arr: string[] = block.props[listKey];
                                return (
                                    <div className="space-y-2 border-t border-[var(--crm-border)] pt-3">
                                        <div className="flex items-center justify-between">
                                            <span className={labelCls}>
                                                {listKey === 'bullets'
                                                    ? `Checklist Bullets (${arr.length})`
                                                    : `Partner Logos (${arr.length})`}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onUpdateProp(listKey, [
                                                        ...arr,
                                                        listKey === 'bullets'
                                                            ? 'New highlight point'
                                                            : 'New Partner',
                                                    ])
                                                }
                                                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                                            >
                                                <Plus className="h-3 w-3" /> Add
                                            </button>
                                        </div>
                                        {arr.map((entry, i) => (
                                            <div
                                                key={i}
                                                className="flex items-center gap-1.5"
                                            >
                                                <input
                                                    type="text"
                                                    value={entry}
                                                    onChange={(e) => {
                                                        const next = [...arr];
                                                        next[i] =
                                                            e.target.value;
                                                        onUpdateProp(
                                                            listKey,
                                                            next,
                                                        );
                                                    }}
                                                    className={inputCls}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onUpdateProp(
                                                            listKey,
                                                            arr.filter(
                                                                (_, idx) =>
                                                                    idx !== i,
                                                            ),
                                                        )
                                                    }
                                                    className="shrink-0 p-1 text-rose-600 hover:opacity-80"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                );
                            })()}

                        {/* Pricing Tiers Editor */}
                        {Array.isArray(block.props.tiers) && (
                            <div className="space-y-2.5 border-t border-[var(--crm-border)] pt-3">
                                <div className="flex items-center justify-between">
                                    <span className={labelCls}>
                                        Pricing Plans ({block.props.tiers.length})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            onUpdateProp('tiers', [
                                                ...block.props.tiers,
                                                {
                                                    name: 'Growth',
                                                    price: '$99',
                                                    period: '/month',
                                                    description:
                                                        'For scaling teams.',
                                                    highlighted: false,
                                                    badge: '',
                                                    ctaText: 'Start Free Trial',
                                                    ctaHref: '#lead-capture',
                                                    features: [
                                                        'Unlimited projects',
                                                        'Priority support',
                                                    ],
                                                },
                                            ])
                                        }
                                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                                    >
                                        <Plus className="h-3 w-3" /> Add Plan
                                    </button>
                                </div>
                                {block.props.tiers.map(
                                    (tier: Record<string, any>, i: number) => {
                                        const patchTier = (
                                            patch: Record<string, any>,
                                        ) => {
                                            const next = [...block.props.tiers];
                                            next[i] = { ...next[i], ...patch };
                                            onUpdateProp('tiers', next);
                                        };
                                        return (
                                            <div
                                                key={i}
                                                className="space-y-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-2.5"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[11px] font-bold text-[var(--crm-text)]">
                                                        Plan #{i + 1}:{' '}
                                                        {tier.name}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onUpdateProp(
                                                                'tiers',
                                                                block.props.tiers.filter(
                                                                    (
                                                                        _: unknown,
                                                                        idx: number,
                                                                    ) =>
                                                                        idx !==
                                                                        i,
                                                                ),
                                                            )
                                                        }
                                                        className="text-[10.5px] text-rose-600 hover:underline"
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                                <div className="grid grid-cols-3 gap-1.5">
                                                    <input
                                                        type="text"
                                                        value={tier.name || ''}
                                                        placeholder="Plan"
                                                        onChange={(e) =>
                                                            patchTier({
                                                                name: e.target
                                                                    .value,
                                                            })
                                                        }
                                                        className={inputCls}
                                                    />
                                                    <input
                                                        type="text"
                                                        value={tier.price || ''}
                                                        placeholder="$49"
                                                        onChange={(e) =>
                                                            patchTier({
                                                                price: e.target
                                                                    .value,
                                                            })
                                                        }
                                                        className={inputCls}
                                                    />
                                                    <input
                                                        type="text"
                                                        value={
                                                            tier.period || ''
                                                        }
                                                        placeholder="/month"
                                                        onChange={(e) =>
                                                            patchTier({
                                                                period: e.target
                                                                    .value,
                                                            })
                                                        }
                                                        className={inputCls}
                                                    />
                                                </div>
                                                <input
                                                    type="text"
                                                    value={
                                                        tier.description || ''
                                                    }
                                                    placeholder="Short description"
                                                    onChange={(e) =>
                                                        patchTier({
                                                            description:
                                                                e.target.value,
                                                        })
                                                    }
                                                    className={inputCls}
                                                />
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    <input
                                                        type="text"
                                                        value={
                                                            tier.ctaText || ''
                                                        }
                                                        placeholder="CTA Text"
                                                        onChange={(e) =>
                                                            patchTier({
                                                                ctaText:
                                                                    e.target
                                                                        .value,
                                                            })
                                                        }
                                                        className={inputCls}
                                                    />
                                                    <input
                                                        type="text"
                                                        value={tier.badge || ''}
                                                        placeholder="Badge (e.g. Popular)"
                                                        onChange={(e) =>
                                                            patchTier({
                                                                badge: e.target
                                                                    .value,
                                                            })
                                                        }
                                                        className={inputCls}
                                                    />
                                                </div>
                                                <label className="flex items-center gap-2 text-[11px] text-[var(--crm-text)]">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(
                                                            tier.highlighted,
                                                        )}
                                                        onChange={(e) =>
                                                            patchTier({
                                                                highlighted:
                                                                    e.target
                                                                        .checked,
                                                            })
                                                        }
                                                        className="rounded border-[var(--crm-border-strong)]"
                                                    />
                                                    <span>
                                                        Highlight as Featured Plan
                                                    </span>
                                                </label>
                                                <div>
                                                    <span className="mb-0.5 block text-[10px] font-semibold text-[var(--crm-text-muted)]">
                                                        Features (one per line):
                                                    </span>
                                                    <textarea
                                                        rows={3}
                                                        value={(
                                                            tier.features || []
                                                        ).join('\n')}
                                                        onChange={(e) =>
                                                            patchTier({
                                                                features:
                                                                    e.target.value
                                                                        .split(
                                                                            '\n',
                                                                        )
                                                                        .filter(
                                                                            (
                                                                                l,
                                                                            ) =>
                                                                                l.trim() !==
                                                                                '',
                                                                        ),
                                                            })
                                                        }
                                                        className={inputCls}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    },
                                )}
                            </div>
                        )}

                        {Array.isArray(block.props.items) && (
                            <div className="space-y-2 border-t border-[var(--crm-border)] pt-3">
                                <div className="flex items-center justify-between">
                                    <span className={labelCls}>
                                        Block Items ({block.props.items.length})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const sample = block.props
                                                .items[0] || {
                                                title: 'New Item',
                                                description: 'Description',
                                            };
                                            const blank = Object.fromEntries(
                                                Object.keys(sample).map((k) => [
                                                    k,
                                                    k === 'icon'
                                                        ? 'sparkles'
                                                        : k === 'span'
                                                          ? 'normal'
                                                          : k === 'step'
                                                            ? String(
                                                                  block.props
                                                                      .items
                                                                      .length +
                                                                      1,
                                                              ).padStart(2, '0')
                                                            : `New ${k}`,
                                                ]),
                                            );
                                            onUpdateProp('items', [
                                                ...block.props.items,
                                                blank,
                                            ]);
                                        }}
                                        className="text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                                    >
                                        + Add Item
                                    </button>
                                </div>

                                {block.props.items.map(
                                    (item: Record<string, any>, i: number) => (
                                        <div
                                            key={i}
                                            className="space-y-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-2.5"
                                        >
                                            <div className="flex items-center justify-between text-[10.5px] font-semibold text-[var(--crm-text-muted)]">
                                                <span>Item #{i + 1}</span>
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        disabled={i === 0}
                                                        onClick={() => {
                                                            const next = [
                                                                ...block.props
                                                                    .items,
                                                            ];
                                                            [
                                                                next[i - 1],
                                                                next[i],
                                                            ] = [
                                                                next[i],
                                                                next[i - 1],
                                                            ];
                                                            onUpdateProp(
                                                                'items',
                                                                next,
                                                            );
                                                        }}
                                                        className="rounded p-0.5 hover:bg-black/5 disabled:opacity-30"
                                                        title="Move up"
                                                    >
                                                        <ArrowUp className="h-3 w-3" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            i ===
                                                            block.props.items
                                                                .length -
                                                                1
                                                        }
                                                        onClick={() => {
                                                            const next = [
                                                                ...block.props
                                                                    .items,
                                                            ];
                                                            [
                                                                next[i + 1],
                                                                next[i],
                                                            ] = [
                                                                next[i],
                                                                next[i + 1],
                                                            ];
                                                            onUpdateProp(
                                                                'items',
                                                                next,
                                                            );
                                                        }}
                                                        className="rounded p-0.5 hover:bg-black/5 disabled:opacity-30"
                                                        title="Move down"
                                                    >
                                                        <ArrowDown className="h-3 w-3" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onUpdateProp(
                                                                'items',
                                                                block.props.items.filter(
                                                                    (
                                                                        _: unknown,
                                                                        idx: number,
                                                                    ) =>
                                                                        idx !==
                                                                        i,
                                                                ),
                                                            )
                                                        }
                                                        className="ml-1 text-rose-600 hover:underline"
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </div>
                                            {Object.entries(item).map(
                                                ([k, v]) => {
                                                    const setField = (
                                                        val: string,
                                                    ) => {
                                                        const next = [
                                                            ...block.props
                                                                .items,
                                                        ];
                                                        next[i] = {
                                                            ...next[i],
                                                            [k]: val,
                                                        };
                                                        onUpdateProp(
                                                            'items',
                                                            next,
                                                        );
                                                    };
                                                    if (k === 'icon') {
                                                        return (
                                                            <select
                                                                key={k}
                                                                value={String(
                                                                    v ||
                                                                        'sparkles',
                                                                )}
                                                                onChange={(e) =>
                                                                    setField(
                                                                        e.target
                                                                            .value,
                                                                    )
                                                                }
                                                                className={
                                                                    inputCls
                                                                }
                                                            >
                                                                {[
                                                                    'sparkles',
                                                                    'briefcase',
                                                                    'layers',
                                                                    'shield',
                                                                    'zap',
                                                                    'globe',
                                                                    'bar-chart',
                                                                    'users',
                                                                    'heart',
                                                                    'clock',
                                                                    'award',
                                                                    'lock',
                                                                ].map((ic) => (
                                                                    <option
                                                                        key={ic}
                                                                        value={
                                                                            ic
                                                                        }
                                                                    >
                                                                        Icon:{' '}
                                                                        {ic}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        );
                                                    }
                                                    if (k === 'span') {
                                                        return (
                                                            <select
                                                                key={k}
                                                                value={String(
                                                                    v ||
                                                                        'normal',
                                                                )}
                                                                onChange={(e) =>
                                                                    setField(
                                                                        e.target
                                                                            .value,
                                                                    )
                                                                }
                                                                className={
                                                                    inputCls
                                                                }
                                                            >
                                                                <option value="normal">
                                                                    Span: 1 Column
                                                                </option>
                                                                <option value="wide">
                                                                    Span: 2 Columns (Wide)
                                                                </option>
                                                            </select>
                                                        );
                                                    }
                                                    if (
                                                        k === 'imageUrl' &&
                                                        typeof v === 'string'
                                                    ) {
                                                        return (
                                                            <div
                                                                key={k}
                                                                className="space-y-1"
                                                            >
                                                                <div className="flex items-center justify-between text-[10px]">
                                                                    <span className="text-[var(--crm-text-muted)]">
                                                                        Photo URL
                                                                    </span>
                                                                    {onOpenMediaPicker && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                onOpenMediaPicker(
                                                                                    (
                                                                                        url,
                                                                                    ) =>
                                                                                        setField(
                                                                                            url,
                                                                                        ),
                                                                                )
                                                                            }
                                                                            className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                                        >
                                                                            Pick from Library
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                <input
                                                                    type="text"
                                                                    value={v}
                                                                    placeholder="https://..."
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setField(
                                                                            e
                                                                                .target
                                                                                .value,
                                                                        )
                                                                    }
                                                                    className={
                                                                        inputCls
                                                                    }
                                                                />
                                                            </div>
                                                        );
                                                    }
                                                    return typeof v ===
                                                        'string' ? (
                                                        <input
                                                            key={k}
                                                            type="text"
                                                            value={v}
                                                            placeholder={k}
                                                            onChange={(e) =>
                                                                setField(
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            className={inputCls}
                                                        />
                                                    ) : null;
                                                },
                                            )}
                                        </div>
                                    ),
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* ==================== 3. MOTION & PRO TAB ==================== */}
                {subTab === 'effects' && (
                    <>
                        <AccordionSection
                            title="Entrance Animation & Hover"
                            defaultOpen
                        >
                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                        Scroll / Entrance Animation
                                    </span>
                                    {s.animation && s.animation !== 'none' && (
                                        <button
                                            type="button"
                                            onClick={onReplayAnimation}
                                            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                        >
                                            <Play className="h-2.5 w-2.5 fill-current" />
                                            Replay
                                        </button>
                                    )}
                                </div>
                                <select
                                    value={s.animation || 'none'}
                                    onChange={(e) => {
                                        onUpdateStyle({
                                            animation: e.target
                                                .value as BlockAnimationType,
                                        });
                                        onReplayAnimation();
                                    }}
                                    className={inputCls}
                                >
                                    <option value="none">None</option>
                                    <option value="fade-in">Fade In</option>
                                    <option value="fade-up">
                                        Fade Up (Popular)
                                    </option>
                                    <option value="fade-down">Fade Down</option>
                                    <option value="slide-left">
                                        Slide In from Right
                                    </option>
                                    <option value="slide-right">
                                        Slide In from Left
                                    </option>
                                    <option value="zoom-in">Zoom In</option>
                                    <option value="zoom-out">Zoom Out</option>
                                    <option value="flip-up">3D Flip Up</option>
                                    <option value="blur-in">
                                        Cinematic Blur In
                                    </option>
                                </select>
                            </div>

                            {s.animation && s.animation !== 'none' && (
                                <>
                                    <RangeField
                                        label="Duration"
                                        value={s.animationDuration ?? 650}
                                        min={250}
                                        max={1600}
                                        step={50}
                                        unit="ms"
                                        onChange={(animationDuration) =>
                                            onUpdateStyle({ animationDuration })
                                        }
                                    />
                                    <RangeField
                                        label="Delay"
                                        value={s.animationDelay ?? 0}
                                        min={0}
                                        max={1000}
                                        step={50}
                                        unit="ms"
                                        onChange={(animationDelay) =>
                                            onUpdateStyle({ animationDelay })
                                        }
                                    />
                                    <div>
                                        <label className={labelCls}>
                                            Motion Easing
                                        </label>
                                        <select
                                            value={
                                                s.animationEasing || 'spring'
                                            }
                                            onChange={(e) =>
                                                onUpdateStyle({
                                                    animationEasing: e.target
                                                        .value as any,
                                                })
                                            }
                                            className={inputCls}
                                        >
                                            <option value="spring">
                                                Smooth Spring
                                            </option>
                                            <option value="ease-out">
                                                Ease Out
                                            </option>
                                            <option value="ease-in-out">
                                                Ease In-Out
                                            </option>
                                        </select>
                                    </div>
                                </>
                            )}

                            <div>
                                <label className={labelCls}>
                                    Card Interactive Hover Effect
                                </label>
                                <select
                                    value={s.hoverEffect || 'none'}
                                    onChange={(e) =>
                                        onUpdateStyle({
                                            hoverEffect: e.target.value as any,
                                        })
                                    }
                                    className={inputCls}
                                >
                                    <option value="none">Default</option>
                                    <option value="lift">
                                        Hover Lift &amp; Shadow
                                    </option>
                                    <option value="scale">
                                        Subtle Zoom Scale
                                    </option>
                                    <option value="glow">
                                        Brand Border Glow
                                    </option>
                                </select>
                            </div>
                        </AccordionSection>

                        <AccordionSection
                            title="Responsive Visibility & Advanced"
                            defaultOpen
                        >
                            <div>
                                <label className={labelCls}>
                                    Section Anchor ID (#link-target)
                                </label>
                                <input
                                    type="text"
                                    value={block.props.anchor || ''}
                                    onChange={(e) =>
                                        onUpdateProp(
                                            'anchor',
                                            e.target.value.replace(/^#/, ''),
                                        )
                                    }
                                    placeholder="e.g. pricing, features, contact"
                                    className={inputCls}
                                />
                            </div>

                            <RangeField
                                label="Section Opacity"
                                value={s.opacity ?? 100}
                                min={15}
                                max={100}
                                step={5}
                                unit="%"
                                onChange={(opacity) =>
                                    onUpdateStyle({ opacity })
                                }
                            />

                            <div className="space-y-1.5">
                                <span className={labelCls}>
                                    Device Visibility
                                </span>
                                {(
                                    [
                                        ['hideOnDesktop', 'Hide on Desktop'],
                                        ['hideOnTablet', 'Hide on Tablet'],
                                        ['hideOnMobile', 'Hide on Mobile'],
                                    ] as const
                                ).map(([key, label]) => (
                                    <label
                                        key={key}
                                        className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)]"
                                    >
                                        <span>{label}</span>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(s[key])}
                                            onChange={(e) =>
                                                onUpdateStyle({
                                                    [key]: e.target.checked,
                                                })
                                            }
                                            className="rounded border-[var(--crm-border-strong)]"
                                        />
                                    </label>
                                ))}
                            </div>

                            <div>
                                <label className={labelCls}>
                                    Custom CSS Classes (optional)
                                </label>
                                <input
                                    type="text"
                                    value={s.customClass || ''}
                                    onChange={(e) =>
                                        onUpdateStyle({
                                            customClass: e.target.value,
                                        })
                                    }
                                    placeholder="e.g. ring-1 ring-blue-500/20"
                                    className={inputCls}
                                />
                            </div>
                        </AccordionSection>
                    </>
                )}
            </div>
        </div>
    );
}
