import React from 'react';
import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    CheckCircle2,
    Download,
    FileSignature,
    Printer,
} from 'lucide-react';
import { ensureHtmlTerms } from '@/Components/Contracts/ContractRichTextEditor';
import {
    formatContractDate,
    formatContractMoney,
} from '@/Pages/Contracts/Index';
import type { Contract } from '@/types/extras';

interface ContractPrintProps {
    contract: Contract;
    orgName: string;
}

export default function ContractPrint({ contract, orgName }: ContractPrintProps) {
    const companyAddress = [
        contract.company?.address,
        contract.company?.city,
        contract.company?.state,
        contract.company?.postal_code,
        contract.company?.country || contract.company?.location,
    ]
        .filter(Boolean)
        .join(', ');

    return (
        <>
            <Head title={`${contract.number} — ${contract.title}`} />
            <style>{`
                @media print {
                    body {
                        background: #ffffff !important;
                        color: #0f172a !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                    .print-sheet {
                        box-shadow: none !important;
                        border: none !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        max-width: 100% !important;
                    }
                }
            `}</style>

            <div className="min-h-screen bg-[var(--crm-canvas)] px-4 py-8 text-slate-900 print:bg-white print:p-0">
                {/* Action Bar */}
                <div className="no-print mx-auto mb-6 flex max-w-4xl flex-wrap items-center justify-between gap-3">
                    <Link
                        href={`/contracts/${contract.id}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to Contract
                    </Link>

                    <div className="flex items-center gap-2">
                        <a
                            href={`/contracts/${contract.id}/pdf`}
                            className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Download className="h-4 w-4 text-[var(--crm-accent)]" />
                            Download PDF File
                        </a>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Printer className="h-4 w-4" />
                            Print / Save PDF
                        </button>
                    </div>
                </div>

                {/* Printable Sheet */}
                <div className="print-sheet mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-10 text-slate-900 shadow-lg">
                    {/* Top Emerald Accent Bar */}
                    <div className="-mx-10 -mt-10 mb-8 h-2 rounded-t-xl bg-[#008060]" />

                    {/* Header */}
                    <div className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
                        <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#008060] text-white">
                                <FileSignature className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="text-xl font-bold tracking-tight text-slate-900">
                                    {orgName}
                                </div>
                                <p className="mt-0.5 text-xs uppercase tracking-wider text-slate-500">
                                    Commercial Agreement &amp; E-Signature Record
                                </p>
                            </div>
                        </div>

                        <div className="text-right">
                            <div className="text-xs font-semibold uppercase tracking-widest text-[#008060]">
                                {contract.number}
                            </div>
                            <div className="mt-1 inline-block rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                                {contract.status}
                            </div>
                        </div>
                    </div>

                    {/* Contract Title */}
                    <div className="mt-6">
                        <h1 className="text-2xl font-bold text-slate-900">
                            {contract.title}
                        </h1>
                    </div>

                    {/* Parties & Commercial Summary Box */}
                    <div className="mt-6 grid grid-cols-1 gap-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Customer Organization
                            </div>
                            <div className="text-sm font-semibold text-slate-900">
                                {contract.company?.name ?? 'Authorized Customer'}
                            </div>
                            {contract.contact && (
                                <div className="text-slate-600">
                                    Signatory: <span className="font-medium text-slate-900">{contract.contact.name}</span>
                                    {contract.contact.email ? ` (${contract.contact.email})` : ''}
                                </div>
                            )}
                            {companyAddress && (
                                <div className="text-slate-600">
                                    Address: {companyAddress}
                                </div>
                            )}
                            {contract.company?.tax_id && (
                                <div className="text-slate-600">
                                    Tax ID / VAT: {contract.company.tax_id}
                                </div>
                            )}
                        </div>

                        <div className="space-y-1.5 sm:text-right">
                            <div className="flex justify-between sm:justify-end sm:gap-6">
                                <span className="text-slate-500">Contract Value:</span>
                                <span className="font-bold text-slate-900">
                                    {formatContractMoney(contract.value)} USD
                                </span>
                            </div>
                            <div className="flex justify-between sm:justify-end sm:gap-6">
                                <span className="text-slate-500">Effective Term:</span>
                                <span className="font-medium text-slate-900">
                                    {formatContractDate(contract.start_date)} – {formatContractDate(contract.end_date)}
                                </span>
                            </div>
                            <div className="flex justify-between sm:justify-end sm:gap-6">
                                <span className="text-slate-500">Renewal Policy:</span>
                                <span className="font-medium text-slate-900">
                                    {contract.auto_renew ? 'Auto-Renews Annually' : 'Fixed Term'}
                                </span>
                            </div>
                            <div className="flex justify-between sm:justify-end sm:gap-6">
                                <span className="text-slate-500">Provider Representative:</span>
                                <span className="font-medium text-slate-900">
                                    {contract.owner?.name ?? orgName}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Rich Text Agreement Terms */}
                    <div className="mt-8 border-t border-slate-200 pt-6">
                        <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Agreement Terms &amp; Clauses
                        </div>
                        <div
                            className="prose prose-slate max-w-none text-[14px] leading-relaxed text-slate-800 [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-[#008060] [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1 [&_hr]:my-4 [&_hr]:border-slate-200 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-[#008060] [&_blockquote]:bg-slate-50 [&_blockquote]:px-4 [&_blockquote]:py-2"
                            dangerouslySetInnerHTML={{
                                __html: ensureHtmlTerms(contract.terms),
                            }}
                        />
                    </div>

                    {/* Signature & Execution Block */}
                    <div className="mt-10 border-t border-slate-200 pt-6">
                        {contract.status === 'signed' ? (
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-emerald-950">
                                <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                                    <CheckCircle2 className="h-5 w-5 text-[#008060]" />
                                    Electronically Executed &amp; Verified Agreement
                                </div>
                                <div className="mt-3 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
                                    <div>
                                        <span className="text-emerald-700">Signed By:</span>
                                        <div className="mt-0.5 font-semibold text-emerald-950">
                                            {contract.signed_by_name ?? 'Authorized Signatory'}
                                        </div>
                                    </div>
                                    <div>
                                        <span className="text-emerald-700">Executed Date:</span>
                                        <div className="mt-0.5 font-semibold text-emerald-950">
                                            {formatContractDate(contract.signed_at)}
                                        </div>
                                    </div>
                                    <div>
                                        <span className="text-emerald-700">Verified Signer IP:</span>
                                        <div className="mt-0.5 font-mono font-semibold text-emerald-950">
                                            {contract.signed_ip ?? 'Recorded'}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-8 rounded-xl border border-slate-200 bg-slate-50 p-6 text-xs sm:grid-cols-2">
                                <div>
                                    <div className="font-semibold uppercase tracking-wider text-slate-500">
                                        For Provider ({orgName})
                                    </div>
                                    <div className="mt-10 border-b border-slate-400" />
                                    <div className="mt-2 text-slate-600">
                                        Authorized Signature &amp; Date ({contract.owner?.name ?? orgName})
                                    </div>
                                </div>
                                <div>
                                    <div className="font-semibold uppercase tracking-wider text-slate-500">
                                        For Customer ({contract.company?.name ?? 'Customer'})
                                    </div>
                                    <div className="mt-10 border-b border-slate-400" />
                                    <div className="mt-2 text-slate-600">
                                        Authorized Signature &amp; Date ({contract.contact?.name ?? 'Authorized Signatory'})
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
