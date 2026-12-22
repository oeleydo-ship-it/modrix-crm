import React, { useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    ArrowRight,
    Building2,
    CheckCircle2,
    Download,
    FileSpreadsheet,
    RefreshCw,
    Upload,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import type { PageProps } from '@/types';
import type { ImportReport } from '@/types/reports';

interface ImportPageProps {
    counts: {
        contacts: number;
        companies: number;
        deals: number;
    };
}

interface FieldDefinition {
    key: string;
    label: string;
    required?: boolean;
    aliases: string[];
}

const CONTACT_FIELDS: FieldDefinition[] = [
    {
        key: 'name',
        label: 'Full Name',
        required: true,
        aliases: ['name', 'full_name', 'fullname', 'contact_name', 'contact'],
    },
    {
        key: 'email',
        label: 'Email Address',
        aliases: ['email', 'email_address', 'e_mail', 'work_email'],
    },
    {
        key: 'phone',
        label: 'Phone',
        aliases: ['phone', 'phone_number', 'mobile', 'telephone'],
    },
    {
        key: 'role_title',
        label: 'Job Title / Role',
        aliases: ['role_title', 'title', 'job_title', 'role', 'position'],
    },
    {
        key: 'company',
        label: 'Company Name',
        aliases: ['company', 'company_name', 'organization', 'account'],
    },
    {
        key: 'lead_status',
        label: 'Lead Status',
        aliases: ['lead_status', 'status', 'lifecycle_stage'],
    },
    {
        key: 'lead_score',
        label: 'Lead Score (0-100)',
        aliases: ['lead_score', 'score'],
    },
    {
        key: 'tags',
        label: 'Tags (comma separated)',
        aliases: ['tags', 'labels'],
    },
    {
        key: 'notes',
        label: 'Notes',
        aliases: ['notes', 'note', 'description'],
    },
    {
        key: 'salutation',
        label: 'Salutation',
        aliases: ['salutation', 'prefix'],
    },
    {
        key: 'website',
        label: 'Website',
        aliases: ['website', 'url', 'web_site'],
    },
];

const COMPANY_FIELDS: FieldDefinition[] = [
    {
        key: 'name',
        label: 'Company Name',
        required: true,
        aliases: [
            'name',
            'company',
            'company_name',
            'account_name',
            'organization',
        ],
    },
    {
        key: 'domain',
        label: 'Domain / Website',
        aliases: ['domain', 'website', 'url', 'web_domain'],
    },
    {
        key: 'industry',
        label: 'Industry',
        aliases: ['industry', 'sector', 'vertical'],
    },
    {
        key: 'size',
        label: 'Company Size',
        aliases: ['size', 'employees', 'company_size', 'headcount'],
    },
    {
        key: 'arr',
        label: 'ARR ($)',
        aliases: ['arr', 'revenue', 'annual_revenue', 'mrr'],
    },
    {
        key: 'location',
        label: 'Location',
        aliases: ['location', 'city', 'hq', 'address', 'country'],
    },
];

function parseCsvText(text: string): { headers: string[]; rows: string[][] } {
    const clean = text.replace(/^\uFEFF/, '');
    const parsed: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        const next = clean[i + 1];

        if (inQuotes) {
            if (ch === '"' && next === '"') {
                currentCell += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                currentCell += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === ',') {
            currentRow.push(currentCell);
            currentCell = '';
        } else if (ch === '\r' || ch === '\n') {
            if (ch === '\r' && next === '\n') {
                i++;
            }
            currentRow.push(currentCell);
            if (currentRow.some((c) => c.trim() !== '')) {
                parsed.push(currentRow);
            }
            currentRow = [];
            currentCell = '';
        } else {
            currentCell += ch;
        }
    }

    currentRow.push(currentCell);
    if (currentRow.some((c) => c.trim() !== '')) {
        parsed.push(currentRow);
    }

    if (parsed.length === 0) {
        return { headers: [], rows: [] };
    }

    return {
        headers: parsed[0].map((h) => h.trim()),
        rows: parsed.slice(1),
    };
}

function autoMapHeaders(
    headers: string[],
    fields: FieldDefinition[],
): Record<string, string> {
    const mapping: Record<string, string> = {};
    const normalizedHeaders = headers.map((h) => ({
        original: h,
        norm: h.toLowerCase().replace(/[\s-]+/g, '_'),
    }));

    for (const field of fields) {
        const match = normalizedHeaders.find((h) =>
            field.aliases.includes(h.norm),
        );
        if (match) {
            mapping[field.key] = match.original;
        }
    }

    return mapping;
}

export default function ImportIndex({ counts }: ImportPageProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [entity, setEntity] = useState<'contacts' | 'companies'>('contacts');
    const [file, setFile] = useState<File | null>(null);
    const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
    const [csvRows, setCsvRows] = useState<string[][]>([]);
    const [mapping, setMapping] = useState<Record<string, string>>({});
    const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>(
        'skip',
    );
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [report, setReport] = useState<ImportReport | null>(null);

    const fields = entity === 'contacts' ? CONTACT_FIELDS : COMPANY_FIELDS;

    const handleEntitySwitch = (next: 'contacts' | 'companies') => {
        setEntity(next);
        setFile(null);
        setCsvHeaders([]);
        setCsvRows([]);
        setMapping({});
        setErrorMessage(null);
        setReport(null);
    };

    const handleFileSelect = async (selected: File | null) => {
        setFile(selected);
        setErrorMessage(null);
        setReport(null);

        if (!selected) {
            setCsvHeaders([]);
            setCsvRows([]);
            setMapping({});
            return;
        }

        const text = await selected.text();
        const { headers, rows } = parseCsvText(text);
        if (headers.length === 0) {
            setErrorMessage('The selected CSV file has no headers or rows.');
            setCsvHeaders([]);
            setCsvRows([]);
            return;
        }

        setCsvHeaders(headers);
        setCsvRows(rows);
        setMapping(autoMapHeaders(headers, fields));
    };

    const previewRows = useMemo(() => {
        return csvRows.slice(0, 5).map((row) => {
            const mapped: Record<string, string> = {};
            for (const f of fields) {
                const headerName = mapping[f.key];
                const colIdx = headerName ? csvHeaders.indexOf(headerName) : -1;
                mapped[f.key] = colIdx >= 0 ? (row[colIdx] ?? '') : '';
            }
            return mapped;
        });
    }, [csvRows, csvHeaders, mapping, fields]);

    const downloadSampleCsv = () => {
        const content =
            entity === 'contacts'
                ? [
                      'name,email,phone,role_title,company,lead_status,lead_score,tags,notes',
                      '"Aria Montgomery","aria@vanguardcloud.io","+1-415-555-0188","VP Product","Vanguard Cloud Systems","qualified",86,"enterprise,product","Met at SaaS Summit"',
                      '"Devon Brooks","devon@heliosbio.ai","+1-617-555-0199","Head of Data","Helios BioAnalytics","new",64,"biotech","Inbound demo request"',
                  ].join('\n')
                : [
                      'name,domain,industry,size,arr,location',
                      '"Obsidian Cloud AI","obsidiancloud.ai","AI Infrastructure","200-500",195000,"San Francisco, CA"',
                      '"Cobalt BioSystems","cobaltbio.com","Biotech","50-100",72000,"Boston, MA"',
                  ].join('\n');

        const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `modrix-${entity}-sample.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleSubmitImport = async () => {
        if (!file || !canMutate) return;
        if (!mapping.name) {
            setErrorMessage('Please map the required "Name" column first.');
            return;
        }

        setSubmitting(true);
        setErrorMessage(null);

        const formData = new FormData();
        formData.append('file', file);
        formData.append('mapping', JSON.stringify(mapping));
        formData.append('duplicate_mode', duplicateMode);

        try {
            const response = await axios.post<ImportReport>(
                `/import/${entity}`,
                formData,
                {
                    headers: { 'Content-Type': 'multipart/form-data' },
                },
            );
            setReport(response.data);
            router.reload({ only: ['counts'] });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const msg =
                    err.response?.data?.message ||
                    'Import failed. Please verify your CSV file.';
                setErrorMessage(msg);
            } else {
                setErrorMessage('Unexpected error during import.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AppLayout
            title="CSV Import & Export"
            subtitle="Bulk import contacts or companies with column mapping, deduplication, and row-level validation"
            headerIcon={
                <Upload className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <button
                    type="button"
                    onClick={downloadSampleCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                    Download Sample CSV
                </button>
            }
        >
            <div className="space-y-5">
                {/* Compact Metric Summary & Export Strip */}
                <div className="grid grid-cols-1 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] md:grid-cols-3 md:divide-x md:divide-y-0">
                    <div className="flex items-center justify-between gap-3 p-4">
                        <div>
                            <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Contacts Directory
                            </p>
                            <p className="mt-1 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {counts.contacts}
                            </p>
                        </div>
                        <a
                            href="/contacts/export.csv"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Download className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                            Export CSV
                        </a>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-4">
                        <div>
                            <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Companies & Accounts
                            </p>
                            <p className="mt-1 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {counts.companies}
                            </p>
                        </div>
                        <a
                            href="/companies/export.csv"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            Export CSV
                        </a>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-4">
                        <div>
                            <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Deals Pipeline
                            </p>
                            <p className="mt-1 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {counts.deals}
                            </p>
                        </div>
                        <a
                            href="/deals/export.csv"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Download className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                            Export CSV
                        </a>
                    </div>
                </div>

                {/* Import Workspace */}
                <section className="polaris-card p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--crm-border)] pb-4">
                        <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-1">
                            <button
                                type="button"
                                onClick={() => handleEntitySwitch('contacts')}
                                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                                    entity === 'contacts'
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                <Users className="h-3.5 w-3.5" />
                                Import Contacts
                            </button>
                            <button
                                type="button"
                                onClick={() => handleEntitySwitch('companies')}
                                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                                    entity === 'companies'
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                <Building2 className="h-3.5 w-3.5" />
                                Import Companies
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={downloadSampleCsv}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                            Sample {entity === 'contacts' ? 'Contacts' : 'Companies'} CSV
                        </button>
                    </div>

                    {!canMutate && (
                        <div className="mt-4 rounded-lg border border-[#FDE2A1] bg-[#FFF1D0] px-4 py-3 text-xs text-[#66460D] dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                            You have <strong>viewer</strong> access in this
                            organization. Importing CSV records requires member
                            or higher permissions.
                        </div>
                    )}

                    {/* Step 1: File Upload */}
                    <div className="mt-5">
                        <label className="flex cursor-pointer flex-col items-center justify-center rounded-[var(--crm-radius)] border-2 border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/60 px-6 py-8 text-center transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]">
                            <Upload className="h-7 w-7 text-[var(--crm-accent)]" />
                            <p className="mt-2 text-sm font-medium text-[var(--crm-text)]">
                                {file
                                    ? file.name
                                    : `Choose a ${entity} CSV file to upload`}
                            </p>
                            <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                {file
                                    ? `${csvRows.length} data row(s) detected · ${csvHeaders.length} column(s)`
                                    : entity === 'contacts'
                                      ? 'Deduplicates automatically by email address within your organization'
                                      : 'Deduplicates automatically by normalized domain within your organization'}
                            </p>
                            <input
                                type="file"
                                accept=".csv,text/csv"
                                className="hidden"
                                onChange={(e) =>
                                    handleFileSelect(
                                        e.target.files?.[0] ?? null,
                                    )
                                }
                            />
                        </label>
                    </div>

                    {errorMessage && (
                        <div className="mt-4 flex items-center gap-2 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-4 py-3 text-xs text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>{errorMessage}</span>
                        </div>
                    )}

                    {/* Step 2: Header Mapping & Live Preview */}
                    {csvHeaders.length > 0 && (
                        <div className="mt-6 space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <div>
                                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                        Step 2: Column Mapping
                                    </h3>
                                    <p className="text-xs text-[var(--crm-text-muted)]">
                                        Match CSV headers to ModrixCRM {entity}{' '}
                                        fields. Auto-detected fields are
                                        pre-selected.
                                    </p>
                                </div>

                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-[var(--crm-text-muted)]">
                                        On duplicate{' '}
                                        {entity === 'contacts'
                                            ? 'email'
                                            : 'domain'}
                                        :
                                    </span>
                                    <select
                                        value={duplicateMode}
                                        onChange={(e) =>
                                            setDuplicateMode(
                                                e.target.value as
                                                    | 'skip'
                                                    | 'update',
                                            )
                                        }
                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    >
                                        <option value="skip">
                                            Skip duplicates
                                        </option>
                                        <option value="update">
                                            Update existing records
                                        </option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {fields.map((f) => (
                                    <div
                                        key={f.key}
                                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3"
                                    >
                                        <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-[var(--crm-text)]">
                                            <span>{f.label}</span>
                                            {f.required && (
                                                <Badge variant="rose" size="sm">
                                                    Required
                                                </Badge>
                                            )}
                                        </label>
                                        <select
                                            value={mapping[f.key] ?? ''}
                                            onChange={(e) =>
                                                setMapping((prev) => ({
                                                    ...prev,
                                                    [f.key]: e.target.value,
                                                }))
                                            }
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        >
                                            <option value="">
                                                — Ignore field —
                                            </option>
                                            {csvHeaders.map((header) => (
                                                <option
                                                    key={header}
                                                    value={header}
                                                >
                                                    {header}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                ))}
                            </div>

                            {/* Preview Table */}
                            <div>
                                <div className="mb-2 flex items-center justify-between">
                                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Mapped Preview (First{' '}
                                        {Math.min(5, csvRows.length)} of{' '}
                                        {csvRows.length} rows)
                                    </h4>
                                </div>
                                <div className="polaris-card overflow-x-auto">
                                    <table className="w-full text-left">
                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                            <tr>
                                                {fields
                                                    .filter(
                                                        (f) => mapping[f.key],
                                                    )
                                                    .map((f) => (
                                                        <th
                                                            key={f.key}
                                                            className="px-3.5 py-2.5"
                                                        >
                                                            {f.label}
                                                        </th>
                                                    ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[var(--crm-border)] text-[14px]">
                                            {previewRows.map((row, idx) => (
                                                <tr
                                                    key={idx}
                                                    className="hover:bg-[var(--crm-surface-muted)]/60"
                                                >
                                                    {fields
                                                        .filter(
                                                            (f) =>
                                                                mapping[f.key],
                                                        )
                                                        .map((f) => (
                                                            <td
                                                                key={f.key}
                                                                className="max-w-[200px] truncate px-3.5 py-2 text-[var(--crm-text)]"
                                                            >
                                                                {row[f.key] || (
                                                                    <span className="text-[var(--crm-text-muted)]">
                                                                        —
                                                                    </span>
                                                                )}
                                                            </td>
                                                        ))}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    disabled={!canMutate || submitting}
                                    onClick={handleSubmitImport}
                                    className="inline-flex items-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {submitting ? (
                                        <>
                                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                            Importing...
                                        </>
                                    ) : (
                                        <>
                                            Run Import ({csvRows.length} rows)
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Step 3: Import Summary & Row Error Report */}
                    {report && (
                        <div className="mt-6 space-y-4 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-5">
                            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--crm-text)]">
                                <CheckCircle2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                <span>{report.message}</span>
                            </div>

                            <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                                <div className="p-3">
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                        Imported
                                    </span>
                                    <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                        {report.imported}
                                    </p>
                                </div>
                                <div className="p-3">
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                        Updated
                                    </span>
                                    <p className="mt-0.5 text-lg font-bold tabular-nums text-sky-700 dark:text-sky-400">
                                        {report.updated}
                                    </p>
                                </div>
                                <div className="p-3">
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                        Duplicates Skipped
                                    </span>
                                    <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
                                        {report.skipped}
                                    </p>
                                </div>
                                <div className="p-3">
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                        Row Errors
                                    </span>
                                    <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-700 dark:text-rose-400">
                                        {report.errors.length}
                                    </p>
                                </div>
                            </div>

                            {report.errors.length > 0 && (
                                <div className="overflow-x-auto rounded-lg border border-[#FBC7CE] bg-[#FEE8EB]/50 dark:border-rose-500/30 dark:bg-rose-950/20">
                                    <table className="w-full text-left">
                                        <thead className="border-b border-[#FBC7CE] bg-[#FEE8EB] text-[12px] font-medium text-[#8E1F0B] dark:border-rose-500/20 dark:bg-rose-950/40 dark:text-rose-300">
                                            <tr>
                                                <th className="px-3 py-2">
                                                    Row #
                                                </th>
                                                <th className="px-3 py-2">
                                                    Error Reason
                                                </th>
                                                <th className="px-3 py-2">
                                                    Row Values
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#FBC7CE]/50 text-[13px] dark:divide-rose-500/10">
                                            {report.errors.map((err, i) => (
                                                <tr key={i}>
                                                    <td className="px-3 py-2 font-mono text-[#8E1F0B] dark:text-rose-300">
                                                        #{err.row}
                                                    </td>
                                                    <td className="px-3 py-2 text-[#8E1F0B] dark:text-rose-100">
                                                        {err.message}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                        {err.values
                                                            ? Object.entries(
                                                                  err.values,
                                                              )
                                                                  .filter(
                                                                      ([, v]) =>
                                                                          v !==
                                                                          '',
                                                                  )
                                                                  .map(
                                                                      ([
                                                                          k,
                                                                          v,
                                                                      ]) =>
                                                                          `${k}=${v}`,
                                                                  )
                                                                  .join(', ')
                                                            : '—'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
