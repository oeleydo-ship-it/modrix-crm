import React, { useEffect, useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    CheckCircle2,
    ChevronDown,
    Download,
    FileSpreadsheet,
    Loader2,
    Plus,
    Upload,
} from 'lucide-react';
import Modal from '@/Components/Modal';

export type ImportEntityKind = 'leads' | 'contacts' | 'companies';

interface SplitActionImportButtonProps {
    entity: ImportEntityKind;
    primaryLabel: string;
    onPrimaryClick: () => void;
    heightClass?: string;
    /** Draw your own buttons instead of the split button. */
    renderTrigger?: (openImport: () => void) => React.ReactNode;
}

const ENTITY_META: Record<
    ImportEntityKind,
    {
        importLabel: string;
        endpoint: string;
        modalTitle: string;
        columnsHint: string;
        sampleFilename: string;
        sampleCsv: string;
    }
> = {
    leads: {
        importLabel: 'Import Leads (CSV)',
        endpoint: '/import/leads',
        modalTitle: 'Import Leads from CSV',
        columnsHint: 'name, email, phone, role_title, company, lead_status (new/contacted/qualified), lead_score, tags, notes, salutation, website',
        sampleFilename: 'leads-sample.csv',
        sampleCsv:
            'name,email,phone,role_title,company,lead_status,lead_score,tags,notes\n"Jordan Lee","jordan@northstar.io","+1 555 0142","VP Operations","Northstar Labs","new",72,"inbound,enterprise","Requested demo"\n',
    },
    contacts: {
        importLabel: 'Import Contacts (CSV)',
        endpoint: '/import/contacts',
        modalTitle: 'Import Contacts from CSV',
        columnsHint: 'name, email, phone, role_title, company, lead_status, lead_score, tags, notes, salutation, website',
        sampleFilename: 'contacts-sample.csv',
        sampleCsv:
            'name,email,phone,role_title,company,lead_status,lead_score,tags,notes\n"Elena Rostova","elena@clientcorp.com","+1 555 0198","Head of IT","ClientCorp","customer",90,"vip","Primary stakeholder"\n',
    },
    companies: {
        importLabel: 'Import Companies (CSV)',
        endpoint: '/import/companies',
        modalTitle: 'Import Companies from CSV',
        columnsHint: 'name, domain, industry, size, arr, location',
        sampleFilename: 'companies-sample.csv',
        sampleCsv:
            'name,domain,industry,size,arr,location\n"Northstar Labs","northstar.io","Cloud Infrastructure","50-200",120000,"San Francisco, CA"\n',
    },
};

export default function SplitActionImportButton({
    entity,
    primaryLabel,
    onPrimaryClick,
    heightClass = 'h-9',
    renderTrigger,
}: SplitActionImportButtonProps) {
    const meta = ENTITY_META[entity];
    const [menuOpen, setMenuOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<{
        message: string;
        imported: number;
        updated: number;
        skipped: number;
        errors: Array<{ row: number; message: string }>;
    } | null>(null);

    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, []);

    const downloadSample = () => {
        const blob = new Blob([meta.sampleCsv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = meta.sampleFilename;
        link.click();
        URL.revokeObjectURL(url);
    };

    const handleImportSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file) {
            setError('Please select a CSV file to import.');
            return;
        }
        setUploading(true);
        setError(null);
        setResult(null);

        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('duplicate_mode', duplicateMode);

            const res = await axios.post(meta.endpoint, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setResult(res.data);
            router.reload({ preserveUrl: true });
        } catch (err: any) {
            setError(
                err?.response?.data?.message || 'Failed to import CSV. Please verify the file format.'
            );
        } finally {
            setUploading(false);
        }
    };

    const openImport = () => {
        setMenuOpen(false);
        setFile(null);
        setError(null);
        setResult(null);
        setImportOpen(true);
    };

    return (
        <>
            {renderTrigger ? renderTrigger(openImport) : (
            <div ref={containerRef} className="relative inline-flex">
                <button
                    type="button"
                    onClick={onPrimaryClick}
                    className={`inline-flex ${heightClass} items-center gap-1.5 rounded-l-lg bg-[var(--crm-primary)] pl-3.5 pr-2.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90`}
                >
                    <Plus className="h-4 w-4" />
                    {primaryLabel}
                </button>
                <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    aria-label="More create & import options"
                    aria-expanded={menuOpen}
                    className={`inline-flex ${heightClass} items-center justify-center rounded-r-lg border-l border-white/20 bg-[var(--crm-primary)] px-2 text-[var(--crm-primary-fg)] transition hover:opacity-90`}
                >
                    <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {menuOpen && (
                    <div className="absolute right-0 top-full z-40 mt-1.5 w-56 overflow-hidden rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1 shadow-lg">
                        <button
                            type="button"
                            onClick={() => {
                                setMenuOpen(false);
                                onPrimaryClick();
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Plus className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                            {primaryLabel}
                        </button>
                        <button
                            type="button"
                            onClick={openImport}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Upload className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                            {meta.importLabel}
                        </button>
                        <div className="my-1 border-t border-[var(--crm-border)]" />
                        <Link
                            href="/import"
                            onClick={() => setMenuOpen(false)}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[12px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            Open Full Column Mapper
                        </Link>
                    </div>
                )}
            </div>
            )}

            <Modal
                open={importOpen}
                onClose={() => setImportOpen(false)}
                title={meta.modalTitle}
                maxWidth="lg"
            >
                <form onSubmit={handleImportSubmit} className="space-y-4">
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[12px] text-[var(--crm-text-muted)]">
                        <div className="font-semibold text-[var(--crm-text)]">
                            Supported CSV Columns
                        </div>
                        <div className="mt-1 font-mono text-[11px]">{meta.columnsHint}</div>
                        <button
                            type="button"
                            onClick={downloadSample}
                            className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--crm-accent)] hover:underline"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Download sample CSV
                        </button>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]"><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>
                            CSV File
                        </label>
                        <input
                            type="file"
                            accept=".csv,.txt,text/csv"
                            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]">
                            Duplicate Handling
                        </label>
                        <select
                            value={duplicateMode}
                            onChange={(e) =>
                                setDuplicateMode(e.target.value as 'skip' | 'update')
                            }
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        >
                            <option value="skip">Skip existing duplicates</option>
                            <option value="update">Update existing records</option>
                        </select>
                    </div>

                    {error && (
                        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {result && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[12.5px] text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                            <div className="flex items-center gap-1.5 font-semibold">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                {result.message}
                            </div>
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setImportOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Close
                        </button>
                        <button
                            type="submit"
                            disabled={uploading || !file}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {uploading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Upload className="h-3.5 w-3.5" />
                            )}
                            {uploading ? 'Importing...' : 'Import CSV'}
                        </button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
