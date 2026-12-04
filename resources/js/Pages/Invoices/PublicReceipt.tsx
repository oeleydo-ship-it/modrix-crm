import React from 'react';
import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    CheckCircle2,
    Download,
    Printer,
    Receipt,
} from 'lucide-react';
import { formatMoney, formatShortDate } from '@/Components/Invoicing/BillableHelpers';
import type { LineItem } from '@/types/invoicing';

interface PublicReceiptProps {
    invoice: {
        id: number;
        number: string;
        title?: string | null;
        payment_token: string;
        status: string;
        issue_date: string | null;
        due_date: string | null;
        paid_at: string | null;
        currency: string;
        subtotal: number | string;
        tax_rate: number | string;
        tax_total: number | string;
        discount: number | string;
        total: number | string;
        amount_paid: number | string;
        remaining_balance: number;
        company?: { id: number; name: string } | null;
        contact?: { id: number; name: string; email: string } | null;
        line_items: LineItem[];
    };
    payment: {
        id: number;
        receipt_number: string;
        amount: number | string;
        method: string;
        provider?: string | null;
        gateway_name?: string | null;
        reference?: string | null;
        paid_at?: string | null;
        status: string;
    };
    workspace: {
        name: string;
        logo_url?: string | null;
    };
}

export default function PublicReceipt({
    invoice,
    payment,
    workspace,
}: PublicReceiptProps) {
    const methodLabel =
        payment.gateway_name ||
        (payment.provider ? payment.provider.toUpperCase() : payment.method.replace(/_/g, ' '));

    return (
        <div className="min-h-screen bg-[#F4F5F7] px-4 py-10 text-[#1F2937] print:bg-white print:py-0">
            <Head title={`Receipt ${payment.receipt_number} — ${workspace.name}`} />

            <div className="mx-auto max-w-3xl space-y-5">
                {/* Action Bar (hidden when printing) */}
                <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                    <Link
                        href={`/pay/invoice/${invoice.payment_token}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back to Invoice
                    </Link>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                        >
                            <Printer className="h-3.5 w-3.5" />
                            Print Receipt
                        </button>
                        <a
                            href={`/pay/invoice/${invoice.payment_token}/receipt/${payment.id}/pdf`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-4 text-[13px] font-semibold text-white hover:bg-[#006E52]"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Download PDF Receipt
                        </a>
                    </div>
                </div>

                {/* Official Payment Receipt Card */}
                <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm print:border-0 print:shadow-none">
                    <div className="h-1.5 bg-[#008060]" />

                    <div className="space-y-6 p-6 sm:p-8">
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] pb-6">
                            <div className="flex items-center gap-3">
                                {workspace.logo_url ? (
                                    <img
                                        src={workspace.logo_url}
                                        alt={workspace.name}
                                        className="h-10 max-w-[160px] object-contain"
                                    />
                                ) : (
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#008060] text-white">
                                        <Building2 className="h-5 w-5" />
                                    </div>
                                )}
                                <div>
                                    <div className="text-[16px] font-semibold text-[#111827]">
                                        {workspace.name}
                                    </div>
                                    <div className="flex items-center gap-1 text-[12px] font-medium uppercase tracking-wide text-[#008060]">
                                        <Receipt className="h-3.5 w-3.5" />
                                        Official Payment Receipt
                                    </div>
                                </div>
                            </div>

                            <div className="text-right">
                                <div className="text-[20px] font-bold tracking-tight text-[#111827]">
                                    {payment.receipt_number}
                                </div>
                                <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Payment Completed
                                </div>
                            </div>
                        </div>

                        {/* Metadata Grid */}
                        <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:grid-cols-2">
                            <div className="space-y-1">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                                    Received From
                                </div>
                                <div className="text-[14px] font-semibold text-[#111827]">
                                    {invoice.company?.name ?? invoice.contact?.name ?? 'Customer'}
                                </div>
                                {invoice.contact && (
                                    <div className="text-[12.5px] text-[#4B5563]">
                                        {invoice.contact.name}
                                        {invoice.contact.email ? ` • ${invoice.contact.email}` : ''}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1 text-[12.5px] sm:text-right">
                                <div>
                                    <span className="text-[#6B7280]">Invoice:</span>{' '}
                                    <strong className="text-[#111827]">{invoice.number}</strong>
                                </div>
                                <div>
                                    <span className="text-[#6B7280]">Paid Date:</span>{' '}
                                    <strong className="text-[#111827]">
                                        {formatShortDate(payment.paid_at)}
                                    </strong>
                                </div>
                                <div>
                                    <span className="text-[#6B7280]">Method:</span>{' '}
                                    <strong className="capitalize text-[#111827]">
                                        {methodLabel}
                                    </strong>
                                </div>
                                {payment.reference && (
                                    <div>
                                        <span className="text-[#6B7280]">Reference / Tx:</span>{' '}
                                        <code className="font-mono text-[11.5px] text-[#111827]">
                                            {payment.reference}
                                        </code>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Amount Highlight Banner */}
                        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-4">
                            <div>
                                <div className="text-[12px] font-medium text-emerald-800">
                                    Amount Paid on This Receipt
                                </div>
                                <div className="text-[24px] font-bold tabular-nums text-emerald-900">
                                    {formatMoney(payment.amount, invoice.currency)}
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="text-[12px] text-[#4B5563]">
                                    Invoice Total: {formatMoney(invoice.total, invoice.currency)}
                                </div>
                                <div className="text-[13px] font-semibold text-[#111827]">
                                    Remaining Balance:{' '}
                                    {formatMoney(invoice.remaining_balance, invoice.currency)}
                                </div>
                            </div>
                        </div>

                        {/* Line Items */}
                        {invoice.line_items && invoice.line_items.length > 0 && (
                            <div className="overflow-hidden rounded-xl border border-[#E5E7EB]">
                                <table className="w-full border-collapse text-left text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11.5px] font-semibold uppercase tracking-wide text-[#6B7280]">
                                            <th className="px-4 py-2.5">Description</th>
                                            <th className="px-3 py-2.5 text-right">Qty</th>
                                            <th className="px-3 py-2.5 text-right">Unit Price</th>
                                            <th className="px-4 py-2.5 text-right">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E5E7EB]">
                                        {invoice.line_items.map((item, idx) => (
                                            <tr key={item.id ?? idx}>
                                                <td className="px-4 py-2.5 text-[#111827]">
                                                    {item.description}
                                                </td>
                                                <td className="px-3 py-2.5 text-right text-[#4B5563] tabular-nums">
                                                    {Number(item.quantity)}
                                                </td>
                                                <td className="px-3 py-2.5 text-right text-[#4B5563] tabular-nums">
                                                    {formatMoney(item.unit_price, invoice.currency)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-medium text-[#111827] tabular-nums">
                                                    {formatMoney(
                                                        item.amount ??
                                                            Number(item.quantity) *
                                                                Number(item.unit_price),
                                                        invoice.currency,
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        <div className="border-t border-[#E5E7EB] pt-4 text-center text-[12px] text-[#6B7280]">
                            Thank you for your business • Issued by {workspace.name}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
