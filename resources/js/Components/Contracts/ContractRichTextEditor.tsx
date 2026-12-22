import React, { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    Bold,
    BookmarkPlus,
    Code2,
    Eye,
    FileCheck2,
    FilePlus2,
    Heading2,
    Heading3,
    Italic,
    List,
    ListOrdered,
    Minus,
    Pilcrow,
    Plus,
    Quote as QuoteIcon,
    Sparkles,
    Underline,
    Wand2,
} from 'lucide-react';
import type { ContractTemplate } from '@/types/extras';

export interface ContractMergeContext {
    orgName?: string;
    companyName?: string;
    contactName?: string;
    contractNumber?: string;
    contractTitle?: string;
    contractValue?: string;
    startDate?: string;
    endDate?: string;
}

interface ContractRichTextEditorProps {
    value: string;
    onChange: (nextHtml: string) => void;
    disabled?: boolean;
    templates?: ContractTemplate[];
    mergeContext?: ContractMergeContext;
    onOpenAiDraft?: () => void;
    minHeightClass?: string;
}

export interface ClauseSnippet {
    key: string;
    label: string;
    html: string;
}

export const CLAUSE_SNIPPETS: ClauseSnippet[] = [
    {
        key: 'scope',
        label: 'Scope of Services',
        html: `<h3>Scope of Services &amp; Deliverables</h3><p>Provider agrees to provision, configure, and support the platform subscriptions and professional services described under <strong>{{contract_title}}</strong> for <strong>{{company_name}}</strong> in accordance with mutually agreed specifications.</p>`,
    },
    {
        key: 'payment',
        label: 'Fees & Net-30 Payment',
        html: `<h3>Fees, Invoicing &amp; Payment Terms</h3><p>The Total Contract Value is <strong>{{contract_value}}</strong>. Invoices are issued in advance and payable <strong>Net-30</strong> from the invoice date. Undisputed past-due balances may accrue interest at 1.5% per month.</p>`,
    },
    {
        key: 'confidentiality',
        label: 'Confidentiality',
        html: `<h3>Mutual Confidentiality</h3><p>Each party shall hold the other party's non-public business, technical, and financial information in strict confidence using at least reasonable care, and shall not disclose Confidential Information to third parties without prior written consent.</p>`,
    },
    {
        key: 'ip',
        label: 'IP Ownership',
        html: `<h3>Intellectual Property Rights</h3><p><strong>{{company_name}}</strong> retains all right, title, and interest in Customer Data. <strong>{{org_name}}</strong> retains all right, title, and interest in its platform, software, APIs, templates, and pre-existing intellectual property.</p>`,
    },
    {
        key: 'sla',
        label: '99.95% Uptime SLA',
        html: `<h3>Service Level Agreement (SLA)</h3><p>Provider guarantees a Monthly Uptime Percentage of <strong>99.95%</strong> for production services. Critical Severity-1 incidents receive a response within 15 minutes with 24/7 engineering escalation.</p>`,
    },
    {
        key: 'privacy',
        label: 'Data Security & GDPR',
        html: `<h3>Data Protection &amp; Security</h3><p>Provider maintains AES-256 encryption at rest, TLS 1.3 encryption in transit, role-based access controls, and SOC 2 / GDPR-aligned data processing safeguards.</p>`,
    },
    {
        key: 'liability',
        label: 'Limitation of Liability',
        html: `<h3>Limitation of Liability</h3><p>Except for breaches of confidentiality or IP indemnification, neither party's aggregate liability under this Agreement shall exceed the total fees paid by Customer in the twelve (12) months preceding the claim.</p>`,
    },
    {
        key: 'termination',
        label: 'Termination & Closing',
        html: `<h3>Term, Termination &amp; Closing</h3><p>This Agreement is effective from <strong>{{start_date}}</strong> through <strong>{{end_date}}</strong>. Either party may terminate for material breach upon thirty (30) days written notice if uncured. Electronic signatures carry full legal force.</p>`,
    },
];

/**
 * Convert plain text terms to clean HTML if not already HTML.
 */
export function ensureHtmlTerms(raw: string): string {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) return '<p></p>';
    if (/<(h[1-6]|p|ul|ol|li|div|hr|strong|em|br|blockquote)\b/i.test(trimmed)) {
        return trimmed;
    }

    const lines = trimmed.split(/\r?\n/);
    const htmlParts: string[] = [];

    for (const line of lines) {
        const clean = line.trim();
        if (!clean) continue;
        const escaped = clean
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        if (/^(\d+\.|[A-Z\s]{5,}:?)\s*[A-Z0-9\s&/\-—]{3,}$/.test(clean)) {
            htmlParts.push(`<h3>${escaped}</h3>`);
        } else if (/^[-•*]\s+/.test(clean)) {
            htmlParts.push(`<ul><li>${escaped.replace(/^[-•*]\s+/, '')}</li></ul>`);
        } else {
            htmlParts.push(`<p>${escaped}</p>`);
        }
    }

    return htmlParts.join('\n');
}

/**
 * Substitute {{placeholders}} with values from mergeContext.
 */
export function resolveContractPlaceholders(
    content: string,
    ctx?: ContractMergeContext,
): string {
    if (!ctx) return content;

    const map: Record<string, string> = {
        '{{org_name}}': ctx.orgName || 'Provider Organization',
        '{{company_name}}': ctx.companyName || 'Customer Organization',
        '{{contact_name}}': ctx.contactName || 'Authorized Signatory',
        '{{contract_number}}': ctx.contractNumber || 'CTR-DRAFT',
        '{{contract_title}}': ctx.contractTitle || 'Commercial Agreement',
        '{{contract_value}}': ctx.contractValue || '$0.00',
        '{{start_date}}': ctx.startDate || new Date().toISOString().slice(0, 10),
        '{{end_date}}':
            ctx.endDate ||
            new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    };

    let output = content;
    for (const [token, replacement] of Object.entries(map)) {
        output = output.split(token).join(replacement);
    }
    return output;
}

export default function ContractRichTextEditor({
    value,
    onChange,
    disabled = false,
    templates = [],
    mergeContext,
    onOpenAiDraft,
    minHeightClass = 'min-h-[320px]',
}: ContractRichTextEditorProps) {
    const editorRef = useRef<HTMLDivElement | null>(null);
    const [mode, setMode] = useState<'visual' | 'source'>('visual');
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
    const [autoResolveVars, setAutoResolveVars] = useState<boolean>(true);

    // Save-as-template inline state
    const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
    const [newTplName, setNewTplName] = useState('');
    const [newTplCategory, setNewTplCategory] = useState('custom');
    const [newTplDesc, setNewTplDesc] = useState('');
    const [savingTpl, setSavingTpl] = useState(false);

    // Keep visual editor DOM synchronized when `value` changes externally (e.g. template insert or AI draft)
    useEffect(() => {
        if (mode !== 'visual' || !editorRef.current) return;
        const normalized = ensureHtmlTerms(value);
        if (editorRef.current.innerHTML !== normalized) {
            editorRef.current.innerHTML = normalized;
        }
    }, [value, mode]);

    const syncFromVisual = () => {
        if (!editorRef.current) return;
        onChange(editorRef.current.innerHTML);
    };

    const execCommand = (command: string, arg?: string) => {
        if (disabled || mode !== 'visual' || !editorRef.current) return;
        editorRef.current.focus();
        document.execCommand(command, false, arg);
        syncFromVisual();
    };

    const handleInsertHtmlSnippet = (rawHtml: string, replaceAll = false) => {
        if (disabled) return;
        const resolved = autoResolveVars
            ? resolveContractPlaceholders(rawHtml, mergeContext)
            : rawHtml;

        if (replaceAll) {
            onChange(resolved);
            if (editorRef.current && mode === 'visual') {
                editorRef.current.innerHTML = resolved;
            }
            return;
        }

        const currentHtml = ensureHtmlTerms(value);
        const combined = `${currentHtml}\n${resolved}`;
        onChange(combined);
        if (editorRef.current && mode === 'visual') {
            editorRef.current.innerHTML = combined;
        }
    };

    const handleApplySelectedTemplate = (replaceAll: boolean) => {
        if (!selectedTemplateId) return;
        const tpl = templates.find((t) => String(t.id) === selectedTemplateId);
        if (!tpl) return;
        handleInsertHtmlSnippet(tpl.content, replaceAll);
    };

    const handleResolveVariablesNow = () => {
        if (disabled) return;
        const next = resolveContractPlaceholders(ensureHtmlTerms(value), mergeContext);
        onChange(next);
        if (editorRef.current && mode === 'visual') {
            editorRef.current.innerHTML = next;
        }
    };

    const handleSaveAsTemplate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTplName.trim() || !value.trim()) return;
        setSavingTpl(true);
        router.post(
            '/contract-templates',
            {
                name: newTplName.trim(),
                category: newTplCategory,
                description: newTplDesc.trim() || null,
                content: ensureHtmlTerms(value),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSaveTemplateOpen(false);
                    setNewTplName('');
                    setNewTplDesc('');
                },
                onFinish: () => setSavingTpl(false),
            },
        );
    };

    const toolbarBtnClass =
        'inline-flex h-7 items-center justify-center rounded border border-transparent px-1.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface)] disabled:opacity-40';

    return (
        <div className="space-y-2.5">
            {/* Template Picker & Clause Bar */}
            {!disabled && (
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--crm-text)]">
                                <FileCheck2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                Contract Template:
                            </span>
                            <select
                                value={selectedTemplateId}
                                onChange={(e) => setSelectedTemplateId(e.target.value)}
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">Choose a contract template...</option>
                                {templates.map((tpl) => (
                                    <option key={tpl.id} value={tpl.id}>
                                        [{tpl.category.toUpperCase()}] {tpl.name}
                                    </option>
                                ))}
                            </select>

                            <button
                                type="button"
                                disabled={!selectedTemplateId}
                                onClick={() => handleApplySelectedTemplate(true)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-40"
                                title="Replace agreement terms with selected template"
                            >
                                <FileCheck2 className="h-3.5 w-3.5" />
                                Load Template
                            </button>

                            <button
                                type="button"
                                disabled={!selectedTemplateId}
                                onClick={() => handleApplySelectedTemplate(false)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-40"
                                title="Append template to the end of current terms"
                            >
                                <FilePlus2 className="h-3.5 w-3.5" />
                                Append
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                <input
                                    type="checkbox"
                                    checked={autoResolveVars}
                                    onChange={(e) => setAutoResolveVars(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                Auto-fill client variables
                            </label>

                            <button
                                type="button"
                                onClick={() => setSaveTemplateOpen((prev) => !prev)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <BookmarkPlus className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                Save as Template
                            </button>

                            {onOpenAiDraft && (
                                <button
                                    type="button"
                                    onClick={onOpenAiDraft}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    AI Draft
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Save Current Terms as Reusable Template Drawer */}
                    {saveTemplateOpen && (
                        <div className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3">
                            <div className="mb-2 text-[12px] font-semibold text-[var(--crm-text)]">
                                Save Current Agreement Terms as Reusable Template
                            </div>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                                <input
                                    type="text"
                                    value={newTplName}
                                    onChange={(e) => setNewTplName(e.target.value)}
                                    placeholder="Template Name (e.g. Custom Enterprise SLA)"
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] sm:col-span-2"
                                />
                                <select
                                    value={newTplCategory}
                                    onChange={(e) => setNewTplCategory(e.target.value)}
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]"
                                >
                                    <option value="msa">MSA</option>
                                    <option value="sow">SOW</option>
                                    <option value="nda">NDA</option>
                                    <option value="sla">SLA</option>
                                    <option value="dpa">DPA</option>
                                    <option value="retainer">Retainer</option>
                                    <option value="custom">Custom</option>
                                </select>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        disabled={savingTpl || !newTplName.trim()}
                                        onClick={handleSaveAsTemplate}
                                        className="h-8 flex-1 rounded-lg bg-[var(--crm-primary)] px-3 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                    >
                                        {savingTpl ? 'Saving...' : 'Save Template'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSaveTemplateOpen(false)}
                                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] px-2.5 text-[12px] text-[var(--crm-text-muted)]"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Quick Clause Snippets Bar */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)] mr-1">
                            Insert Clause:
                        </span>
                        {CLAUSE_SNIPPETS.map((clause) => (
                            <button
                                key={clause.key}
                                type="button"
                                onClick={() => handleInsertHtmlSnippet(clause.html, false)}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                            >
                                <Plus className="h-3 w-3 text-[var(--crm-accent)]" />
                                {clause.label}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Rich Text Editor Frame */}
            <div className="overflow-hidden rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)]">
                {/* Formatting Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('formatBlock', 'H2')}
                            className={toolbarBtnClass}
                            title="Heading 2 (Major Section)"
                        >
                            <Heading2 className="h-3.5 w-3.5" />
                            <span className="ml-1">H2</span>
                        </button>
                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('formatBlock', 'H3')}
                            className={toolbarBtnClass}
                            title="Heading 3 (Clause Heading)"
                        >
                            <Heading3 className="h-3.5 w-3.5" />
                            <span className="ml-1">Clause</span>
                        </button>
                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('formatBlock', 'P')}
                            className={toolbarBtnClass}
                            title="Normal Paragraph"
                        >
                            <Pilcrow className="h-3.5 w-3.5" />
                        </button>

                        <span className="mx-1 h-4 w-px bg-[var(--crm-border-strong)]" />

                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('bold')}
                            className={toolbarBtnClass}
                            title="Bold"
                        >
                            <Bold className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('italic')}
                            className={toolbarBtnClass}
                            title="Italic"
                        >
                            <Italic className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('underline')}
                            className={toolbarBtnClass}
                            title="Underline"
                        >
                            <Underline className="h-3.5 w-3.5" />
                        </button>

                        <span className="mx-1 h-4 w-px bg-[var(--crm-border-strong)]" />

                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('insertUnorderedList')}
                            className={toolbarBtnClass}
                            title="Bullet List"
                        >
                            <List className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('insertOrderedList')}
                            className={toolbarBtnClass}
                            title="Numbered List"
                        >
                            <ListOrdered className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('formatBlock', 'BLOCKQUOTE')}
                            className={toolbarBtnClass}
                            title="Legal Callout / Blockquote"
                        >
                            <QuoteIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            disabled={disabled || mode !== 'visual'}
                            onClick={() => execCommand('insertHorizontalRule')}
                            className={toolbarBtnClass}
                            title="Insert Divider Line"
                        >
                            <Minus className="h-3.5 w-3.5" />
                        </button>

                        {!disabled && (
                            <>
                                <span className="mx-1 h-4 w-px bg-[var(--crm-border-strong)]" />
                                <button
                                    type="button"
                                    onClick={handleResolveVariablesNow}
                                    className="inline-flex h-7 items-center gap-1 rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                                    title="Replace {{company_name}}, {{contract_value}}, etc. with current form values"
                                >
                                    <Wand2 className="h-3 w-3 text-[var(--crm-accent)]" />
                                    Fill Variables
                                </button>
                            </>
                        )}
                    </div>

                    {/* Visual / HTML Source Switch */}
                    <div className="inline-flex items-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                        <button
                            type="button"
                            onClick={() => setMode('visual')}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                                mode === 'visual'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <Eye className="h-3 w-3" />
                            Rich Text
                        </button>
                        <button
                            type="button"
                            onClick={() => setMode('source')}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                                mode === 'source'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <Code2 className="h-3 w-3" />
                            HTML / Source
                        </button>
                    </div>
                </div>

                {/* Editor Body */}
                {mode === 'visual' ? (
                    <div
                        ref={editorRef}
                        contentEditable={!disabled}
                        suppressContentEditableWarning
                        onInput={syncFromVisual}
                        onBlur={syncFromVisual}
                        className={`contract-rich-content ${minHeightClass} max-h-[560px] overflow-y-auto p-4 text-[14px] leading-relaxed text-[var(--crm-text)] focus:outline-none [&_h2]:mt-3 [&_h2]:mb-2 [&_h2]:text-[16px] [&_h2]:font-bold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-[14px] [&_h3]:font-semibold [&_h3]:text-[var(--crm-accent)] [&_p]:mb-2.5 [&_ul]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mb-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1 [&_hr]:my-3 [&_hr]:border-[var(--crm-border)] [&_blockquote]:my-2.5 [&_blockquote]:border-l-4 [&_blockquote]:border-[var(--crm-accent)] [&_blockquote]:bg-[var(--crm-surface-muted)]/50 [&_blockquote]:px-3 [&_blockquote]:py-2`}
                    />
                ) : (
                    <textarea
                        rows={14}
                        disabled={disabled}
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        className={`${minHeightClass} w-full border-0 bg-[var(--crm-surface)] p-4 font-mono text-[13px] leading-relaxed text-[var(--crm-text)] focus:outline-none`}
                    />
                )}
            </div>
        </div>
    );
}
