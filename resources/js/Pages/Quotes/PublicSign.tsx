import React, { useRef, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    Eraser,
    FileSignature,
    PenTool,
    ShieldCheck,
    Type,
} from 'lucide-react';
import { formatMoney, formatShortDate } from '@/Components/Invoicing/BillableHelpers';
import type { Quote } from '@/types/invoicing';

type SignRole = 'prepared' | 'finance' | 'customer';

interface PublicSignProps {
    quote: Quote;
    orgName: string;
    signRole?: SignRole;
    signRoleLabel?: string;
    isWorkspaceStaff?: boolean;
    postUrl?: string;
}

const ROLE_BADGE_STYLES: Record<SignRole, { badge: string; dot: string; heading: string; cta: string }> = {
    prepared: {
        badge: 'border-indigo-200 bg-indigo-50 text-indigo-800',
        dot: 'bg-indigo-600',
        heading: 'Sign as Prepared By',
        cta: 'Sign & Confirm Prepared By',
    },
    finance: {
        badge: 'border-amber-200 bg-amber-50 text-amber-800',
        dot: 'bg-amber-600',
        heading: 'Approve & Sign (Finance & Operations)',
        cta: 'Sign Finance Approval',
    },
    customer: {
        badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        dot: 'bg-emerald-600',
        heading: 'Sign & Accept Quotation',
        cta: 'Sign & Accept Quotation',
    },
};

export default function PublicSign({
    quote,
    orgName,
    signRole = 'customer',
    signRoleLabel = 'Customer Acceptance',
    isWorkspaceStaff = false,
    postUrl,
}: PublicSignProps) {
    const isCustomerRole = signRole === 'customer';
    const isStaffBlockedOnCustomer = isCustomerRole && isWorkspaceStaff;

    const [mode, setMode] = useState<'draw' | 'type'>('draw');
    const [signerName, setSignerName] = useState(
        isCustomerRole ? (quote.contact?.name ?? '') : '',
    );
    const [signerEmail, setSignerEmail] = useState(
        isCustomerRole ? (quote.contact?.email ?? '') : '',
    );
    const [typedSig, setTypedSig] = useState(
        isCustomerRole ? (quote.contact?.name ?? '') : '',
    );
    const [drawing, setDrawing] = useState(false);
    const [hasDrawn, setHasDrawn] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [linkCopied, setLinkCopied] = useState(false);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const roleMeta = ROLE_BADGE_STYLES[signRole] ?? ROLE_BADGE_STYLES.customer;

    const activeRecord =
        signRole === 'prepared'
            ? {
                  signedAt: quote.prepared_signed_at,
                  signedByName: quote.prepared_signed_by_name,
                  signedByEmail: quote.prepared_signed_by_email,
                  signedIp: quote.prepared_signed_ip,
                  signatureData: quote.prepared_signature_data,
              }
            : signRole === 'finance'
              ? {
                    signedAt: quote.finance_signed_at,
                    signedByName: quote.finance_signed_by_name,
                    signedByEmail: quote.finance_signed_by_email,
                    signedIp: quote.finance_signed_ip,
                    signatureData: quote.finance_signature_data,
                }
              : {
                    signedAt: quote.signed_at,
                    signedByName: quote.signed_by_name,
                    signedByEmail: quote.signed_by_email,
                    signedIp: quote.signed_ip,
                    signatureData: quote.signature_data,
                };

    const approvalSteps: Array<{
        key: SignRole;
        label: string;
        signedAt?: string | null;
        signedByName?: string | null;
    }> = [
        {
            key: 'prepared',
            label: 'Prepared By',
            signedAt: quote.prepared_signed_at,
            signedByName: quote.prepared_signed_by_name,
        },
        {
            key: 'finance',
            label: 'Finance Approval',
            signedAt: quote.finance_signed_at,
            signedByName: quote.finance_signed_by_name,
        },
        {
            key: 'customer',
            label: 'Customer Acceptance',
            signedAt: quote.signed_at,
            signedByName: quote.signed_by_name,
        },
    ];

    const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const rect = canvas.getBoundingClientRect();
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#102D84';
        ctx.beginPath();
        ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
        setDrawing(true);
        setHasDrawn(true);
    };

    const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!drawing) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const rect = canvas.getBoundingClientRect();
        ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
        ctx.stroke();
    };

    const endDraw = () => setDrawing(false);

    const clearCanvas = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        setHasDrawn(false);
    };

    const handleCopyCurrentLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setLinkCopied(true);
            setTimeout(() => setLinkCopied(false), 2000);
        } catch {
            // clipboard unavailable
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isStaffBlockedOnCustomer) return;

        let signatureData = '';

        if (mode === 'draw') {
            if (!hasDrawn || !canvasRef.current) {
                alert('Please draw your signature before submitting.');
                return;
            }
            signatureData = canvasRef.current.toDataURL('image/png');
        } else {
            if (!typedSig.trim()) {
                alert('Please type your signature.');
                return;
            }
            signatureData = `typed:${typedSig.trim()}`;
        }

        setSubmitting(true);
        router.post(
            postUrl || window.location.pathname,
            {
                signer_name: signerName,
                signer_email: signerEmail,
                signature_data: signatureData,
            },
            {
                preserveScroll: true,
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <div className="min-h-screen bg-[#F5F7FA] px-4 py-10 text-[#181818]">
            <Head title={`${signRoleLabel} · Quotation ${quote.number} · ${orgName}`} />

            <div className="mx-auto max-w-4xl space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#D8DDE6] bg-white p-6 shadow-xs">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-[#102D84]">
                                {orgName} · Official Quotation
                            </span>
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleMeta.badge}`}
                            >
                                <span className={`h-1.5 w-1.5 rounded-full ${roleMeta.dot}`} />
                                {signRoleLabel}
                            </span>
                        </div>
                        <h1 className="mt-1.5 text-xl font-bold">
                            {quote.number} {quote.title ? `— ${quote.title}` : ''}
                        </h1>
                        <p className="mt-0.5 text-xs text-slate-600">
                            Issued {formatShortDate(quote.issue_date)}
                            {quote.valid_until
                                ? ` · Valid until ${formatShortDate(quote.valid_until)}`
                                : ''}
                        </p>
                    </div>
                    <div className="text-right tabular-nums">
                        <div className="text-xs text-slate-500">Total Value</div>
                        <div className="text-2xl font-bold text-[#102D84]">
                            {formatMoney(Number(quote.total ?? 0), quote.currency)}
                        </div>
                    </div>
                </div>

                {/* Compact 3-Step Approval Status Bar */}
                <div className="rounded-2xl border border-[#D8DDE6] bg-white px-5 py-4 shadow-xs">
                    <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <span>3-Role Approval Progress</span>
                        <span>
                            {approvalSteps.filter((s) => Boolean(s.signedAt)).length} / 3 Signed
                        </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {approvalSteps.map((step, idx) => {
                            const isSigned = Boolean(step.signedAt);
                            const isCurrent = step.key === signRole;
                            return (
                                <div
                                    key={step.key}
                                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition ${
                                        isSigned
                                            ? 'border-emerald-200 bg-emerald-50/70'
                                            : isCurrent
                                              ? 'border-[#102D84]/40 bg-indigo-50/50 ring-1 ring-[#102D84]/20'
                                              : 'border-slate-200 bg-slate-50/60'
                                    }`}
                                >
                                    <div className="mt-0.5 shrink-0">
                                        {isSigned ? (
                                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                        ) : (
                                            <Clock
                                                className={`h-4 w-4 ${
                                                    isCurrent
                                                        ? 'text-[#102D84]'
                                                        : 'text-slate-400'
                                                }`}
                                            />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                                            <span className="truncate">
                                                {idx + 1}. {step.label}
                                            </span>
                                            {isCurrent && !isSigned && (
                                                <span className="shrink-0 rounded bg-[#102D84] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-white">
                                                    This Link
                                                </span>
                                            )}
                                        </div>
                                        <div className="mt-0.5 truncate text-[11px] text-slate-600">
                                            {isSigned
                                                ? `${step.signedByName || 'Signed'} · ${formatShortDate(step.signedAt)}`
                                                : 'Pending signature'}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Line Items Summary */}
                <div className="overflow-hidden rounded-2xl border border-[#D8DDE6] bg-white shadow-xs">
                    <div className="border-b border-slate-200 px-6 py-4 text-sm font-semibold">
                        Quotation Summary
                    </div>
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                            <tr>
                                <th className="px-6 py-3">Description</th>
                                <th className="px-4 py-3 text-right">Qty</th>
                                <th className="px-4 py-3 text-right">Unit Price</th>
                                <th className="px-6 py-3 text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {(quote.line_items ?? []).map((item, idx) => {
                                const qty = Number(item.quantity);
                                const price = Number(item.unit_price);
                                return (
                                    <tr key={idx}>
                                        <td className="px-6 py-3 font-medium">
                                            {item.description}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums">
                                            {qty}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums">
                                            {formatMoney(price, quote.currency)}
                                        </td>
                                        <td className="px-6 py-3 text-right font-semibold tabular-nums">
                                            {formatMoney(qty * price, quote.currency)}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    {(quote.terms_conditions || quote.notes) && (
                        <div className="space-y-2 border-t border-slate-200 bg-slate-50/60 px-6 py-4 text-xs text-slate-600">
                            {quote.notes && (
                                <div>
                                    <strong className="text-slate-800">Notes:</strong>{' '}
                                    {quote.notes}
                                </div>
                            )}
                            {quote.terms_conditions && (
                                <div>
                                    <strong className="text-slate-800">
                                        Terms &amp; Conditions:
                                    </strong>{' '}
                                    {quote.terms_conditions}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Signature Box, Signed Certificate, or Staff Block Warning */}
                {activeRecord.signedAt ? (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6">
                        <div className="flex items-center gap-2.5 text-emerald-800">
                            <CheckCircle2 className="h-6 w-6" />
                            <div>
                                <h2 className="text-base font-bold">
                                    {signRoleLabel} — Electronically Signed
                                </h2>
                                <p className="text-xs text-emerald-700">
                                    Signature recorded and locked for Quotation {quote.number}.
                                </p>
                            </div>
                        </div>
                        <div className="mt-4 grid grid-cols-1 gap-3 text-xs text-emerald-900 sm:grid-cols-3">
                            <div>
                                <strong>Signed By:</strong> {activeRecord.signedByName}{' '}
                                {activeRecord.signedByEmail
                                    ? `(${activeRecord.signedByEmail})`
                                    : ''}
                            </div>
                            <div>
                                <strong>Signed At:</strong>{' '}
                                {new Date(activeRecord.signedAt).toLocaleString()}
                            </div>
                            <div>
                                <strong>Audit IP:</strong> {activeRecord.signedIp ?? 'Recorded'}
                            </div>
                        </div>
                        {activeRecord.signatureData && (
                            <div className="mt-4 inline-block rounded-xl border border-emerald-200 bg-white px-5 py-3">
                                {activeRecord.signatureData.startsWith('typed:') ? (
                                    <span className="font-serif text-2xl italic text-[#102D84]">
                                        {activeRecord.signatureData.replace(/^typed:/, '')}
                                    </span>
                                ) : (
                                    <img
                                        src={activeRecord.signatureData}
                                        alt={`${signRoleLabel} signature`}
                                        className="max-h-20"
                                    />
                                )}
                            </div>
                        )}
                    </div>
                ) : isStaffBlockedOnCustomer ? (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 shadow-xs">
                        <div className="flex items-start gap-3">
                            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
                            <div className="flex-1 space-y-3">
                                <div>
                                    <h2 className="text-sm font-bold text-amber-950">
                                        Customer Acceptance — Staff Signing Disabled
                                    </h2>
                                    <p className="mt-1 text-xs leading-relaxed text-amber-900">
                                        You are signed in as workspace staff. Staff members cannot
                                        sign Customer Acceptance — please copy and send this link to
                                        the customer (or open in an incognito window to preview as
                                        customer).
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleCopyCurrentLink}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-800"
                                    >
                                        {linkCopied ? (
                                            <Check className="h-3.5 w-3.5" />
                                        ) : (
                                            <Copy className="h-3.5 w-3.5" />
                                        )}
                                        {linkCopied ? 'Customer Link Copied!' : 'Copy Customer Link'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <form
                        onSubmit={handleSubmit}
                        className="space-y-4 rounded-2xl border border-[#D8DDE6] bg-white p-6 text-xs shadow-xs"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <FileSignature className="h-5 w-5 text-[#102D84]" />
                                <div>
                                    <h2 className="text-sm font-bold">{roleMeta.heading}</h2>
                                    <p className="text-[11px] text-slate-500">
                                        Role: {signRoleLabel}
                                    </p>
                                </div>
                            </div>
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setMode('draw')}
                                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${
                                        mode === 'draw'
                                            ? 'bg-white text-[#102D84] shadow-2xs'
                                            : 'text-slate-600'
                                    }`}
                                >
                                    <PenTool className="h-3 w-3" />
                                    Draw
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMode('type')}
                                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${
                                        mode === 'type'
                                            ? 'bg-white text-[#102D84] shadow-2xs'
                                            : 'text-slate-600'
                                    }`}
                                >
                                    <Type className="h-3 w-3" />
                                    Type
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block font-semibold">Full Name *</label>
                                <input
                                    required
                                    value={signerName}
                                    onChange={(e) => setSignerName(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                                    placeholder="Authorized Signer Name"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block font-semibold">Email Address *</label>
                                <input
                                    required
                                    type="email"
                                    value={signerEmail}
                                    onChange={(e) => setSignerEmail(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                                    placeholder="signer@company.com"
                                />
                            </div>
                        </div>

                        {mode === 'draw' ? (
                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="font-semibold">
                                        Draw Signature Below *
                                    </label>
                                    <button
                                        type="button"
                                        onClick={clearCanvas}
                                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800"
                                    >
                                        <Eraser className="h-3 w-3" />
                                        Clear
                                    </button>
                                </div>
                                <canvas
                                    ref={canvasRef}
                                    width={640}
                                    height={140}
                                    onPointerDown={startDraw}
                                    onPointerMove={moveDraw}
                                    onPointerUp={endDraw}
                                    onPointerLeave={endDraw}
                                    className="w-full cursor-crosshair touch-none rounded-xl border border-dashed border-slate-300 bg-slate-50"
                                />
                            </div>
                        ) : (
                            <div>
                                <label className="mb-1 block font-semibold">
                                    Typed Signature *
                                </label>
                                <input
                                    required
                                    value={typedSig}
                                    onChange={(e) => setTypedSig(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 font-serif text-2xl italic text-[#102D84]"
                                    placeholder="Type your full name"
                                />
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                By signing as <strong>{signRoleLabel}</strong>, you confirm
                                Quotation {quote.number}. Timestamp and IP address are recorded.
                            </p>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
                            >
                                <FileSignature className="h-4 w-4" />
                                {submitting ? 'Signing...' : roleMeta.cta}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
