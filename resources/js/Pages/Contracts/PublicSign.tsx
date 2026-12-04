import React from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    Building2,
    Calendar,
    CheckCircle2,
    Download,
    FileSignature,
    ShieldCheck,
} from 'lucide-react';
import { ensureHtmlTerms } from '@/Components/Contracts/ContractRichTextEditor';
import type { Contract } from '@/types/extras';

interface PublicSignProps {
    contract: Contract;
    orgName: string;
}

function formatMoney(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 2,
    }).format(Number.isNaN(num) ? 0 : num);
}

function formatDate(raw: string | null | undefined): string {
    if (!raw) return '—';
    const d = new Date(`${raw.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

export default function PublicSign({ contract, orgName }: PublicSignProps) {
    const { flash } = usePage<{
        flash?: { success?: string | null; error?: string | null };
    }>().props;

    const { data, setData, post, processing, errors } = useForm({
        signed_by_name: contract.contact?.name ?? '',
        agreed: false,
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!contract.sign_token) return;
        post(`/sign/${contract.sign_token}`, {
            preserveScroll: true,
        });
    };

    const isSigned = contract.status === 'signed';
    const isClosed =
        contract.status === 'expired' || contract.status === 'cancelled';

    return (
        <div className="min-h-screen bg-[#F1F1F1] px-4 py-10 text-[#303030]">
            <Head title={`${contract.number} — ${contract.title} | ${orgName}`} />

            <div className="mx-auto max-w-3xl space-y-5">
                {/* Brand Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#008060] text-white shadow-xs">
                            <FileSignature className="h-4 w-4" />
                        </div>
                        <div>
                            <div className="text-[14px] font-semibold text-[#303030]">
                                {orgName}
                            </div>
                            <div className="text-[12px] text-[#616161]">
                                Secure E-Signature Portal • ModrixCRM
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {contract.sign_token && (
                            <a
                                href={`/sign/${contract.sign_token}/pdf`}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#E3E3E3] bg-white px-3 py-1 text-[12px] font-semibold text-[#303030] transition hover:border-[#008060] hover:text-[#008060]"
                            >
                                <Download className="h-3.5 w-3.5 text-[#008060]" />
                                Download PDF
                            </a>
                        )}
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E3E3E3] bg-white px-3 py-1 text-[12px] font-medium text-[#616161]">
                            <ShieldCheck className="h-3.5 w-3.5 text-[#008060]" />
                            {contract.number}
                        </span>
                    </div>
                </div>

                {flash?.error && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#FBC7CE] bg-[#FEE8EB] px-4 py-3 text-[14px] text-[#8E1F0B]">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{flash.error}</span>
                    </div>
                )}

                {flash?.success && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#A7F3C9] bg-[#CDFEE1] px-4 py-3 text-[14px] text-[#0C5132]">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{flash.success}</span>
                    </div>
                )}

                {/* Contract Summary Card */}
                <div className="rounded-xl border border-[#E3E3E3] bg-white p-6 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3E3E3] pb-4">
                        <div>
                            <div className="text-[13px] font-medium text-[#616161]">
                                {contract.number}
                            </div>
                            <h1 className="mt-0.5 text-xl font-semibold text-[#303030]">
                                {contract.title}
                            </h1>
                        </div>
                        <div className="text-right">
                            <div className="text-[12px] font-medium uppercase tracking-wide text-[#616161]">
                                Contract Value
                            </div>
                            <div className="mt-0.5 text-[17px] font-semibold text-[#303030]">
                                {formatMoney(contract.value)}
                            </div>
                        </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 text-[14px] sm:grid-cols-3">
                        <div className="flex items-center gap-2 text-[#616161]">
                            <Building2 className="h-4 w-4 shrink-0" />
                            <span className="truncate font-medium text-[#303030]">
                                {contract.company?.name ?? 'Authorized Customer'}
                            </span>
                        </div>
                        <div className="flex items-center gap-2 text-[#616161]">
                            <Calendar className="h-4 w-4 shrink-0" />
                            <span>
                                {formatDate(contract.start_date)} –{' '}
                                {formatDate(contract.end_date)}
                            </span>
                        </div>
                        <div className="text-[#616161]">
                            Renewal:{' '}
                            <span className="font-medium text-[#303030]">
                                {contract.auto_renew ? 'Auto-renews' : 'Fixed term'}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Agreement Terms */}
                <div className="rounded-xl border border-[#E3E3E3] bg-white p-6 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[#616161]">
                            Agreement Terms &amp; Clauses
                        </h2>
                        {contract.sign_token && (
                            <a
                                href={`/sign/${contract.sign_token}/pdf`}
                                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#008060] hover:underline"
                            >
                                <Download className="h-3.5 w-3.5" />
                                Download PDF Copy
                            </a>
                        )}
                    </div>
                    <div
                        className="mt-3 max-h-[460px] overflow-y-auto rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] p-5 text-[14px] leading-relaxed text-[#303030] [&_h2]:mt-3 [&_h2]:mb-2 [&_h2]:text-[16px] [&_h2]:font-bold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-[14px] [&_h3]:font-semibold [&_h3]:text-[#008060] [&_p]:mb-2.5 [&_ul]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mb-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1 [&_hr]:my-3 [&_hr]:border-[#E3E3E3]"
                        dangerouslySetInnerHTML={{
                            __html: ensureHtmlTerms(contract.terms),
                        }}
                    />
                </div>

                {/* Execution Section */}
                <div className="rounded-xl border border-[#E3E3E3] bg-white p-6 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                    {isSigned ? (
                        <div className="flex flex-col items-center py-4 text-center">
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132]">
                                <CheckCircle2 className="h-6 w-6" />
                            </div>
                            <h2 className="mt-3 text-lg font-semibold text-[#303030]">
                                Agreement Executed
                            </h2>
                            <p className="mt-1 text-[14px] text-[#616161]">
                                Signed electronically by{' '}
                                <span className="font-semibold text-[#303030]">
                                    {contract.signed_by_name}
                                </span>{' '}
                                on {formatDate(contract.signed_at)}
                                {contract.signed_ip
                                    ? ` (IP: ${contract.signed_ip})`
                                    : ''}
                                .
                            </p>
                        </div>
                    ) : isClosed ? (
                        <div className="py-3 text-center text-[14px] text-[#616161]">
                            This contract has status{' '}
                            <span className="font-semibold capitalize text-[#303030]">
                                {contract.status}
                            </span>{' '}
                            and is no longer open for signature.
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <h2 className="text-base font-semibold text-[#303030]">
                                    Sign & Execute Agreement
                                </h2>
                                <p className="mt-0.5 text-[14px] text-[#616161]">
                                    Type your full legal name and confirm your acceptance below.
                                </p>
                            </div>

                            <div>
                                <label
                                    htmlFor="signed_by_name"
                                    className="mb-1.5 block text-[13px] font-medium text-[#303030]"
                                >
                                    Full Legal Name *
                                </label>
                                <input
                                    id="signed_by_name"
                                    type="text"
                                    required
                                    value={data.signed_by_name}
                                    onChange={(e) =>
                                        setData('signed_by_name', e.target.value)
                                    }
                                    placeholder="Enter your full name"
                                    className="h-10 w-full rounded-lg border border-[#CCCCCC] bg-white px-3.5 text-[14px] text-[#303030] placeholder-[#8C9196] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                                />
                                {errors.signed_by_name && (
                                    <p className="mt-1 text-[13px] text-[#8E1F0B]">
                                        {errors.signed_by_name}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="flex cursor-pointer items-start gap-2.5 text-[14px] text-[#303030]">
                                    <input
                                        type="checkbox"
                                        checked={data.agreed}
                                        onChange={(e) =>
                                            setData('agreed', e.target.checked)
                                        }
                                        className="mt-1 h-4 w-4 rounded border-[#CCCCCC] accent-[#008060]"
                                    />
                                    <span>
                                        I have read and agree to the terms of{' '}
                                        <strong>{contract.number}</strong> and
                                        intend my typed name to serve as my
                                        binding electronic signature.
                                    </span>
                                </label>
                                {errors.agreed && (
                                    <p className="mt-1 text-[13px] text-[#8E1F0B]">
                                        {errors.agreed}
                                    </p>
                                )}
                            </div>

                            <div className="flex justify-end pt-2">
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#008060] px-5 text-[13px] font-medium text-white transition hover:opacity-90 disabled:opacity-60"
                                >
                                    <FileSignature className="h-4 w-4" />
                                    {processing
                                        ? 'Submitting Signature...'
                                        : 'Sign Contract'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
