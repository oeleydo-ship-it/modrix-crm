import React, { useEffect, useState } from 'react';
import {
    ArrowDown,
    ArrowUp,
    Check,
    Eye,
    EyeOff,
    LayoutTemplate,
    Palette,
    Settings2,
    Sparkles,
} from 'lucide-react';
import Modal from '@/Components/Modal';
import type { DocumentTemplateStyle } from '@/types/setup';

export type DocumentBlockKey =
    | 'parties'
    | 'related_deal'
    | 'shipping'
    | 'line_items'
    | 'financial_summary'
    | 'payment_details'
    | 'notes_terms'
    | 'signatures';

export interface TemplateDefinition {
    id: DocumentTemplateStyle;
    code: string;
    name: string;
    category: string;
    accent: string;
    font: 'sans' | 'serif' | 'mono';
    headerStyle: 'banner' | 'split' | 'minimal' | 'bordered' | 'dark';
    footerStyle: 'bar' | 'centered' | 'minimal';
    summaryPlacement: 'right' | 'full';
    description: string;
}

export const TEMPLATE_LIBRARY: TemplateDefinition[] = [
    {
        id: 'corporate_classic',
        code: '01',
        name: 'Corporate Classic',
        category: 'Enterprise',
        accent: '#1E293B',
        font: 'serif',
        headerStyle: 'bordered',
        footerStyle: 'centered',
        summaryPlacement: 'right',
        description: 'Traditional bordered serif layout for board-level and legal billing.',
    },
    {
        id: 'executive_green',
        code: '02',
        name: 'Executive Green',
        category: 'Executive',
        accent: '#008060',
        font: 'sans',
        headerStyle: 'banner',
        footerStyle: 'bar',
        summaryPlacement: 'right',
        description: 'Bold emerald header banner with crisp financial contrast.',
    },
    {
        id: 'modern_minimal',
        code: '03',
        name: 'Modern Minimal',
        category: 'Clean',
        accent: '#111827',
        font: 'sans',
        headerStyle: 'minimal',
        footerStyle: 'minimal',
        summaryPlacement: 'right',
        description: 'Linear-inspired whitespace with ultra-clean typography.',
    },
    {
        id: 'startup_saas',
        code: '04',
        name: 'Startup SaaS',
        category: 'Software',
        accent: '#4F46E5',
        font: 'sans',
        headerStyle: 'split',
        footerStyle: 'centered',
        summaryPlacement: 'right',
        description: 'Indigo SaaS aesthetic tailored for recurring & seat-based quotes.',
    },
    {
        id: 'professional_blue',
        code: '05',
        name: 'Professional Blue',
        category: 'B2B Services',
        accent: '#102D84',
        font: 'sans',
        headerStyle: 'banner',
        footerStyle: 'bar',
        summaryPlacement: 'right',
        description: 'Trustworthy navy enterprise theme for consulting and agencies.',
    },
    {
        id: 'accounting_standard',
        code: '06',
        name: 'Accounting Standard',
        category: 'ERP / Finance',
        accent: '#334155',
        font: 'mono',
        headerStyle: 'bordered',
        footerStyle: 'minimal',
        summaryPlacement: 'full',
        description: 'High-density ledger layout with tabular SKU, tax, and audit columns.',
    },
    {
        id: 'dark_premium',
        code: '07',
        name: 'Dark Premium',
        category: 'Luxury / Tech',
        accent: '#0F172A',
        font: 'sans',
        headerStyle: 'dark',
        footerStyle: 'bar',
        summaryPlacement: 'right',
        description: 'Obsidian slate header with high-contrast executive typography.',
    },
    {
        id: 'luxury_gold',
        code: '08',
        name: 'Luxury Gold',
        category: 'Advisory',
        accent: '#92400E',
        font: 'serif',
        headerStyle: 'bordered',
        footerStyle: 'centered',
        summaryPlacement: 'right',
        description: 'Warm amber-gold accents with refined serif hierarchy.',
    },
    {
        id: 'technology_enterprise',
        code: '09',
        name: 'Technology Enterprise',
        category: 'Cloud / IT',
        accent: '#0284C7',
        font: 'sans',
        headerStyle: 'split',
        footerStyle: 'bar',
        summaryPlacement: 'right',
        description: 'Crisp sky-blue split header built for enterprise software deals.',
    },
    {
        id: 'uae_vat_professional',
        code: '10',
        name: 'UAE VAT Professional',
        category: 'UAE / GCC VAT',
        accent: '#065F46',
        font: 'sans',
        headerStyle: 'banner',
        footerStyle: 'bar',
        summaryPlacement: 'full',
        description: 'FTA-ready UAE Tax Invoice / Quotation layout with TRN, IBAN & QR.',
    },
];

export interface DocumentStudioConfig {
    templateId: DocumentTemplateStyle;
    accentColor: string;
    font: 'sans' | 'serif' | 'mono';
    customHeaderNote: string;
    customFooterNote: string;
    blockOrder: DocumentBlockKey[];
    hiddenBlocks: DocumentBlockKey[];
    companySettings: {
        showLogo: boolean;
        showAddress: boolean;
        showVatNumber: boolean;
        showBankDetails: boolean;
        showQrCode: boolean;
        showStamp: boolean;
        showWebsite: boolean;
        showLicenseNumber: boolean;
    };
    customerSettings: {
        showContactPerson: boolean;
        showContactPosition: boolean;
        showCustomerAddress: boolean;
        showCustomerEmail: boolean;
        showCustomerPhone: boolean;
        showVatNumber: boolean;
    };
    documentSettings: {
        showDealInfo: boolean;
        showProjectInfo: boolean;
        showPoNumber: boolean;
        showReferenceNumber: boolean;
        showPaymentTerms: boolean;
        showDueDate: boolean;
        showSalesRep: boolean;
        showErpColumns: boolean;
    };
    paymentSettings: {
        enableStripe: boolean;
        enablePayPal: boolean;
        enableOnlinePayment: boolean;
        enableDeposit: boolean;
        enablePartialPayment: boolean;
        enableInstallments: boolean;
    };
    pdfSettings: {
        paperSize: 'a4_portrait' | 'a4_landscape' | 'letter';
        watermark: 'none' | 'draft' | 'confidential';
    };
}

export const DEFAULT_BLOCK_ORDER: DocumentBlockKey[] = [
    'parties',
    'related_deal',
    'shipping',
    'line_items',
    'financial_summary',
    'payment_details',
    'notes_terms',
    'signatures',
];

export const BLOCK_LABELS: Record<DocumentBlockKey, string> = {
    parties: 'Issued By & Bill To',
    related_deal: 'Related Deal / Project',
    shipping: 'Shipping Address (Optional)',
    line_items: 'Line Items Table',
    financial_summary: 'Financial Summary',
    payment_details: 'Payment Details & QR',
    notes_terms: 'Notes & Terms',
    signatures: 'Signatures & Seal',
};

export function createDefaultStudioConfig(
    kind: 'invoice' | 'quote',
): DocumentStudioConfig {
    return {
        templateId: kind === 'invoice' ? 'uae_vat_professional' : 'executive_green',
        accentColor: kind === 'invoice' ? '#065F46' : '#008060',
        font: 'sans',
        customHeaderNote: '',
        customFooterNote: '',
        blockOrder: [...DEFAULT_BLOCK_ORDER],
        hiddenBlocks: ['shipping'],
        companySettings: {
            showLogo: true,
            showAddress: true,
            showVatNumber: true,
            showBankDetails: true,
            showQrCode: true,
            showStamp: false,
            showWebsite: true,
            showLicenseNumber: true,
        },
        customerSettings: {
            showContactPerson: true,
            showContactPosition: true,
            showCustomerAddress: true,
            showCustomerEmail: true,
            showCustomerPhone: true,
            showVatNumber: true,
        },
        documentSettings: {
            showDealInfo: true,
            showProjectInfo: true,
            showPoNumber: true,
            showReferenceNumber: true,
            showPaymentTerms: true,
            showDueDate: true,
            showSalesRep: true,
            showErpColumns: true,
        },
        paymentSettings: {
            enableStripe: true,
            enablePayPal: true,
            enableOnlinePayment: true,
            enableDeposit: false,
            enablePartialPayment: true,
            enableInstallments: false,
        },
        pdfSettings: {
            paperSize: 'a4_portrait',
            watermark: 'none',
        },
    };
}

export function useDocumentStudio(kind: 'invoice' | 'quote') {
    const storageKey = `modrix_doc_studio_${kind}_v1`;
    const [config, setConfig] = useState<DocumentStudioConfig>(() => {
        try {
            const raw = localStorage.getItem(storageKey);
            if (raw) {
                return {
                    ...createDefaultStudioConfig(kind),
                    ...(JSON.parse(raw) as Partial<DocumentStudioConfig>),
                };
            }
        } catch {
            // ignore
        }
        return createDefaultStudioConfig(kind);
    });

    useEffect(() => {
        try {
            localStorage.setItem(storageKey, JSON.stringify(config));
        } catch {
            // ignore
        }
    }, [config, storageKey]);

    return { config, setConfig };
}

export function DocumentTemplateStudioModal({
    open,
    onClose,
    kind,
    config,
    onChange,
}: {
    open: boolean;
    onClose: () => void;
    kind: 'invoice' | 'quote';
    config: DocumentStudioConfig;
    onChange: (next: DocumentStudioConfig) => void;
}) {
    const [tab, setTab] = useState<'library' | 'studio' | 'settings'>('library');

    const moveBlock = (index: number, dir: -1 | 1) => {
        const nextIdx = index + dir;
        if (nextIdx < 0 || nextIdx >= config.blockOrder.length) return;
        const copy = [...config.blockOrder];
        const [item] = copy.splice(index, 1);
        copy.splice(nextIdx, 0, item);
        onChange({ ...config, blockOrder: copy });
    };

    const toggleBlock = (key: DocumentBlockKey) => {
        const hidden = config.hiddenBlocks.includes(key)
            ? config.hiddenBlocks.filter((k) => k !== key)
            : [...config.hiddenBlocks, key];
        onChange({ ...config, hiddenBlocks: hidden });
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={`${kind === 'invoice' ? 'Invoice' : 'Quotation'} Template Studio & Settings`}
            subtitle="Choose from 10 enterprise templates, reorder document blocks, and configure VAT, banking, and PDF options."
            maxWidth="2xl"
            footer={
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                >
                    Done
                </button>
            }
        >
            <div className="space-y-4">
                <div className="flex rounded-lg bg-[var(--crm-surface-muted)] p-1">
                    {[
                        { key: 'library', label: 'Template Library (10)', icon: LayoutTemplate },
                        { key: 'studio', label: 'Block Studio & Styling', icon: Palette },
                        { key: 'settings', label: 'Module & PDF Settings', icon: Settings2 },
                    ].map((t) => {
                        const Icon = t.icon;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setTab(t.key as 'library' | 'studio' | 'settings')}
                                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[12px] font-semibold transition ${
                                    tab === t.key
                                        ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xs'
                                        : 'text-[var(--crm-text-muted)]'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {tab === 'library' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {TEMPLATE_LIBRARY.map((tpl) => {
                            const active = config.templateId === tpl.id;
                            return (
                                <button
                                    key={tpl.id}
                                    type="button"
                                    onClick={() =>
                                        onChange({
                                            ...config,
                                            templateId: tpl.id,
                                            accentColor: tpl.accent,
                                            font: tpl.font,
                                        })
                                    }
                                    className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                                        active
                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/5 ring-1 ring-[var(--crm-accent)]'
                                            : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                                    }`}
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="inline-flex items-center gap-2 text-[13px] font-bold text-[var(--crm-text)]">
                                                <span
                                                    className="h-3.5 w-3.5 rounded-full"
                                                    style={{ backgroundColor: tpl.accent }}
                                                />
                                                Template {tpl.code}: {tpl.name}
                                            </span>
                                            {active && (
                                                <Check className="h-4 w-4 text-[var(--crm-accent)]" />
                                            )}
                                        </div>
                                        <p className="mt-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                            {tpl.description}
                                        </p>
                                    </div>
                                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10.5px] text-[var(--crm-text-muted)]">
                                        <span className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5">
                                            {tpl.category}
                                        </span>
                                        <span className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 capitalize">
                                            {tpl.font}
                                        </span>
                                        <span className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 capitalize">
                                            {tpl.headerStyle} header
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}

                {tab === 'studio' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                                <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    Accent Color
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="color"
                                        value={config.accentColor}
                                        onChange={(e) =>
                                            onChange({ ...config, accentColor: e.target.value })
                                        }
                                        className="h-8 w-10 cursor-pointer rounded border border-[var(--crm-border-strong)]"
                                    />
                                    <span className="font-mono text-[12px] text-[var(--crm-text)]">
                                        {config.accentColor}
                                    </span>
                                </div>
                            </div>
                            <div>
                                <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    Typography
                                </label>
                                <select
                                    value={config.font}
                                    onChange={(e) =>
                                        onChange({
                                            ...config,
                                            font: e.target.value as 'sans' | 'serif' | 'mono',
                                        })
                                    }
                                    className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)]"
                                >
                                    <option value="sans">Modern Sans-Serif</option>
                                    <option value="serif">Executive Serif</option>
                                    <option value="mono">Accounting Mono</option>
                                </select>
                            </div>
                            <div>
                                <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    Custom Footer
                                </label>
                                <input
                                    type="text"
                                    value={config.customFooterNote}
                                    onChange={(e) =>
                                        onChange({ ...config, customFooterNote: e.target.value })
                                    }
                                    placeholder="e.g. Thank you for your business"
                                    className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12.5px] text-[var(--crm-text)]"
                                />
                            </div>
                        </div>

                        <div>
                            <div className="mb-2 flex items-center justify-between text-[12px] font-semibold text-[var(--crm-text)]">
                                <span className="inline-flex items-center gap-1.5">
                                    <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    Document Block Order &amp; Visibility
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onChange({
                                            ...config,
                                            blockOrder: [...DEFAULT_BLOCK_ORDER],
                                            hiddenBlocks: ['shipping'],
                                        })
                                    }
                                    className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    Reset order
                                </button>
                            </div>
                            <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)]">
                                {config.blockOrder.map((key, idx) => {
                                    const hidden = config.hiddenBlocks.includes(key);
                                    return (
                                        <div
                                            key={key}
                                            className="flex items-center justify-between px-3 py-2 text-[12.5px]"
                                        >
                                            <span
                                                className={
                                                    hidden
                                                        ? 'text-[var(--crm-text-muted)] line-through'
                                                        : 'font-medium text-[var(--crm-text)]'
                                                }
                                            >
                                                {BLOCK_LABELS[key]}
                                            </span>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => moveBlock(idx, -1)}
                                                    disabled={idx === 0}
                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-30"
                                                    title="Move up"
                                                >
                                                    <ArrowUp className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => moveBlock(idx, 1)}
                                                    disabled={idx === config.blockOrder.length - 1}
                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-30"
                                                    title="Move down"
                                                >
                                                    <ArrowDown className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => toggleBlock(key)}
                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                    title={hidden ? 'Show block' : 'Hide block'}
                                                >
                                                    {hidden ? (
                                                        <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                                                    ) : (
                                                        <Eye className="h-3.5 w-3.5 text-emerald-600" />
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {tab === 'settings' && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2 rounded-xl border border-[var(--crm-border)] p-3.5">
                            <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Company Settings
                            </div>
                            {[
                                ['showLogo', 'Show Logo'],
                                ['showAddress', 'Show Address'],
                                ['showVatNumber', 'Show VAT / TRN Number'],
                                ['showBankDetails', 'Show Bank Details (IBAN/SWIFT)'],
                                ['showQrCode', 'Show QR Payment Code'],
                                ['showStamp', 'Show Company Stamp'],
                                ['showWebsite', 'Show Website'],
                                ['showLicenseNumber', 'Show License / CR Number'],
                            ].map(([field, label]) => (
                                <label key={field} className="flex items-center gap-2 text-[12px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={config.companySettings[field as keyof typeof config.companySettings]}
                                        onChange={(e) =>
                                            onChange({
                                                ...config,
                                                companySettings: {
                                                    ...config.companySettings,
                                                    [field]: e.target.checked,
                                                },
                                            })
                                        }
                                        className="h-3.5 w-3.5 rounded"
                                    />
                                    {label}
                                </label>
                            ))}
                        </div>

                        <div className="space-y-2 rounded-xl border border-[var(--crm-border)] p-3.5">
                            <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Customer &amp; Document Settings
                            </div>
                            {[
                                ['showContactPerson', 'Show Contact Person'],
                                ['showContactPosition', 'Show Contact Position'],
                                ['showCustomerAddress', 'Show Customer Address'],
                                ['showVatNumber', 'Show Customer VAT / TRN'],
                            ].map(([field, label]) => (
                                <label key={field} className="flex items-center gap-2 text-[12px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={config.customerSettings[field as keyof typeof config.customerSettings]}
                                        onChange={(e) =>
                                            onChange({
                                                ...config,
                                                customerSettings: {
                                                    ...config.customerSettings,
                                                    [field]: e.target.checked,
                                                },
                                            })
                                        }
                                        className="h-3.5 w-3.5 rounded"
                                    />
                                    {label}
                                </label>
                            ))}
                            <div className="border-t border-[var(--crm-border)] pt-2" />
                            {[
                                ['showDealInfo', 'Show Related Deal'],
                                ['showErpColumns', 'Show ERP Line Columns (SKU, Unit, Tax)'],
                                ['showPaymentTerms', 'Show Payment Terms'],
                                ['showSalesRep', 'Show Sales Representative'],
                            ].map(([field, label]) => (
                                <label key={field} className="flex items-center gap-2 text-[12px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={config.documentSettings[field as keyof typeof config.documentSettings]}
                                        onChange={(e) =>
                                            onChange({
                                                ...config,
                                                documentSettings: {
                                                    ...config.documentSettings,
                                                    [field]: e.target.checked,
                                                },
                                            })
                                        }
                                        className="h-3.5 w-3.5 rounded"
                                    />
                                    {label}
                                </label>
                            ))}
                        </div>

                        <div className="space-y-2 rounded-xl border border-[var(--crm-border)] p-3.5 sm:col-span-2">
                            <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                PDF &amp; Watermark Settings
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <select
                                    value={config.pdfSettings.paperSize}
                                    onChange={(e) =>
                                        onChange({
                                            ...config,
                                            pdfSettings: {
                                                ...config.pdfSettings,
                                                paperSize: e.target.value as 'a4_portrait' | 'a4_landscape' | 'letter',
                                            },
                                        })
                                    }
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12px] text-[var(--crm-text)]"
                                >
                                    <option value="a4_portrait">A4 Portrait</option>
                                    <option value="a4_landscape">A4 Landscape</option>
                                    <option value="letter">US Letter</option>
                                </select>
                                <select
                                    value={config.pdfSettings.watermark}
                                    onChange={(e) =>
                                        onChange({
                                            ...config,
                                            pdfSettings: {
                                                ...config.pdfSettings,
                                                watermark: e.target.value as 'none' | 'draft' | 'confidential',
                                            },
                                        })
                                    }
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12px] text-[var(--crm-text)]"
                                >
                                    <option value="none">No Watermark</option>
                                    <option value="draft">DRAFT Watermark</option>
                                    <option value="confidential">CONFIDENTIAL Watermark</option>
                                </select>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}
