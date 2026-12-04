import React, { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    Building2,
    CheckCircle2,
    CreditCard,
    Download,
    Landmark,
    Lock,
    Receipt,
    ShieldCheck,
} from 'lucide-react';
import Badge from '@/Components/Badge';
import {
    formatMoney,
    formatRequestedPaymentMethodLabel,
    formatShortDate,
    InvoiceStatusBadge,
    RequestedPaymentBadge,
} from '@/Components/Invoicing/BillableHelpers';
import type { PageProps } from '@/types';
import type { LineItem, Payment } from '@/types/invoicing';
import type { PublicCheckoutGateway } from '@/types/paymentGateways';
import type { DocumentThemeConfig } from '@/types/setup';
import DocumentA4Sheet from '@/Components/Invoicing/DocumentA4Sheet';

interface PublicPayProps {
    invoice: {
        id: number;
        number: string;
        title?: string | null;
        po_number?: string | null;
        reference?: string | null;
        payment_token: string;
        status: 'draft' | 'sent' | 'paid' | 'overdue' | 'void';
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
        notes: string | null;
        preferred_payment_method?: string | null;
        requested_payment_methods?: string[] | null;
        payment_gateway_id?: number | null;
        payment_instructions?: string | null;
        terms_conditions?: string | null;
        company?: { id: number; name: string } | null;
        contact?: { id: number; name: string; email: string } | null;
        line_items: LineItem[];
        payments: Payment[];
    };
    workspace: {
        name: string;
        logo_url?: string | null;
    };
    gateways: PublicCheckoutGateway[];
    cancelled?: boolean;
    activeSession?: {
        session_reference: string;
        provider: string;
        amount: number | string;
        currency: string;
        status: string;
        instructions?: string | null;
    } | null;
    documentTheme?: Partial<DocumentThemeConfig> | null;
}

export default function PublicPay({
    invoice,
    workspace,
    gateways,
    cancelled = false,
    activeSession = null,
    documentTheme = null,
}: PublicPayProps) {
    const { flash } = usePage<PageProps>().props;
    const requestedGateway =
        (invoice.payment_gateway_id
            ? gateways.find((g) => g.id === invoice.payment_gateway_id)
            : undefined) ??
        (invoice.preferred_payment_method
            ? gateways.find(
                  (g) =>
                      g.provider === invoice.preferred_payment_method ||
                      (invoice.preferred_payment_method === 'card_stripe' &&
                          g.provider === 'stripe') ||
                      (invoice.preferred_payment_method === 'bank_transfer' &&
                          g.provider === 'manual'),
              )
            : undefined);

    const defaultGateway =
        requestedGateway ??
        gateways.find((g) => g.is_default) ??
        gateways[0] ??
        null;

    const [selectedGatewayId, setSelectedGatewayId] = useState<number | null>(
        defaultGateway?.id ?? null,
    );
    const [amount, setAmount] = useState<string>(
        Number(invoice.remaining_balance || 0).toFixed(2),
    );
    const [customerNote, setCustomerNote] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const selectedGateway =
        gateways.find((g) => g.id === selectedGatewayId) ?? null;

    const canPay =
        invoice.status !== 'void' &&
        invoice.status !== 'paid' &&
        Number(invoice.remaining_balance) > 0 &&
        gateways.length > 0;

    const handlePay = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedGateway) return;
        setSubmitting(true);
        router.post(
            `/pay/invoice/${invoice.payment_token}/checkout`,
            {
                gateway_id: selectedGateway.id,
                amount: Number(amount),
                customer_note: customerNote || null,
            },
            {
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <div className="min-h-screen bg-[#F4F5F7] px-4 py-10 text-[#1F2937]">
            <Head title={`Pay Invoice ${invoice.number} — ${workspace.name}`} />

            <div className="mx-auto max-w-4xl space-y-6">
                {/* Workspace Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white px-6 py-4 shadow-sm">
                    <div className="flex items-center gap-3">
                        {workspace.logo_url ? (
                            <img
                                src={workspace.logo_url}
                                alt={workspace.name}
                                className="h-9 max-w-[150px] object-contain"
                            />
                        ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] text-white">
                                <Building2 className="h-4 w-4" />
                            </div>
                        )}
                        <div>
                            <div className="text-[15px] font-semibold text-[#111827]">
                                {workspace.name}
                            </div>
                            <div className="text-[12px] text-[#6B7280]">
                                Secure Invoice Payment Portal
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 text-[12px] font-medium text-[#065F46]">
                        <Lock className="h-3.5 w-3.5" />
                        Encrypted Checkout
                    </div>
                </div>

                {flash?.success && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {flash.success}
                    </div>
                )}

                {(flash?.error || cancelled) && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-medium text-amber-900">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        {flash?.error ||
                            'Payment checkout was cancelled. You can choose another payment method below.'}
                    </div>
                )}

                {activeSession?.instructions && (
                    <div className="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-[13px] text-sky-950">
                        <div className="flex items-center gap-2 font-semibold">
                            <Landmark className="h-4 w-4" />
                            Bank Transfer Instructions (Ref:{' '}
                            <span className="font-mono">
                                {activeSession.session_reference}
                            </span>
                            )
                        </div>
                        <pre className="mt-2 whitespace-pre-wrap font-sans text-[13px] text-sky-900">
                            {activeSession.instructions}
                        </pre>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {/* A4 Invoice Document */}
                    <div className="lg:col-span-7">
                        <DocumentA4Sheet
                            kind="invoice"
                            compact
                            number={invoice.number}
                            status={invoice.status}
                            title={invoice.title}
                            issueDate={invoice.issue_date}
                            dueOrValidDate={invoice.due_date}
                            currency={invoice.currency}
                            poNumber={invoice.po_number}
                            reference={invoice.reference}
                            clientCompanyName={invoice.company?.name}
                            clientContactName={invoice.contact?.name}
                            clientContactEmail={invoice.contact?.email}
                            lineItems={(invoice.line_items ?? []).map((li) => ({
                                id: li.id,
                                description: li.description,
                                quantity: li.quantity,
                                unit_price: li.unit_price,
                                total: li.amount ?? Number(li.quantity) * Number(li.unit_price),
                            }))}
                            subtotal={invoice.subtotal}
                            taxRate={invoice.tax_rate}
                            taxTotal={invoice.tax_total}
                            discount={invoice.discount}
                            total={invoice.total}
                            amountPaid={invoice.amount_paid}
                            balanceDue={invoice.remaining_balance}
                            preferredPaymentMethod={invoice.preferred_payment_method}
                            requestedPaymentMethods={invoice.requested_payment_methods}
                            paymentGatewayName={requestedGateway?.display_name}
                            paymentInstructions={invoice.payment_instructions}
                            notes={invoice.notes}
                            termsConditions={invoice.terms_conditions}
                            theme={
                                documentTheme ?? {
                                    org_name: workspace.name,
                                    org_logo_url: workspace.logo_url,
                                }
                            }
                        />
                    </div>

                    {/* Payment Gateway Selector & Checkout */}
                    <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm lg:col-span-5">
                        <h2 className="text-[16px] font-semibold text-[#111827]">
                            Payment Method
                        </h2>

                        {invoice.status === 'paid' ||
                        Number(invoice.remaining_balance) <= 0 ? (
                            <div className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                                <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
                                <div>
                                    <p className="text-[15px] font-semibold text-emerald-900">
                                        Invoice Paid in Full
                                    </p>
                                    <p className="mt-1 text-[13px] text-emerald-700">
                                        Thank you for your payment.
                                        {invoice.payments?.[0]?.receipt_number
                                            ? ` Receipt ${invoice.payments[0].receipt_number} is ready.`
                                            : ''}
                                    </p>
                                </div>
                                {invoice.payments && invoice.payments.length > 0 && (
                                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                        <Link
                                            href={`/pay/invoice/${invoice.payment_token}/receipt/${invoice.payments[0].id}`}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 text-[12.5px] font-semibold text-emerald-800 hover:bg-emerald-50"
                                        >
                                            <Receipt className="h-3.5 w-3.5" />
                                            View Receipt
                                        </Link>
                                        <a
                                            href={`/pay/invoice/${invoice.payment_token}/receipt/${invoice.payments[0].id}/pdf`}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#006E52]"
                                        >
                                            <Download className="h-3.5 w-3.5" />
                                            Download Receipt PDF
                                        </a>
                                    </div>
                                )}
                            </div>
                        ) : invoice.status === 'void' ? (
                            <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-5 text-center text-[13px] text-gray-600">
                                This invoice has been voided and cannot accept payments.
                            </div>
                        ) : gateways.length === 0 ? (
                            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-5 text-center text-[13px] text-amber-900">
                                No online payment gateways are enabled for this workspace yet. Please contact {workspace.name}.
                            </div>
                        ) : (
                            <form onSubmit={handlePay} className="mt-4 space-y-4">
                                <div className="space-y-2">
                                    {gateways.map((gw) => {
                                        const selected =
                                            gw.id === selectedGatewayId;
                                        return (
                                            <button
                                                key={gw.id}
                                                type="button"
                                                onClick={() =>
                                                    setSelectedGatewayId(gw.id)
                                                }
                                                className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                                                    selected
                                                        ? 'border-[#008060] bg-[#F0FDF4] ring-1 ring-[#008060]'
                                                        : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    {gw.provider === 'manual' ? (
                                                        <Landmark className="h-4 w-4 text-[#4B5563]" />
                                                    ) : (
                                                        <CreditCard className="h-4 w-4 text-[#4B5563]" />
                                                    )}
                                                    <div>
                                                        <div className="text-[13px] font-semibold text-[#111827]">
                                                            {gw.display_name}
                                                        </div>
                                                        <div className="text-[11px] text-[#6B7280]">
                                                            {gw.provider_label}
                                                            {gw.mode ===
                                                            'sandbox'
                                                                ? ' • Sandbox'
                                                                : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                                {gw.is_default && (
                                                    <Badge variant="indigo">
                                                        Recommended
                                                    </Badge>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>

                                {selectedGateway?.instructions && (
                                    <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-[12px] text-[#374151]">
                                        <div className="font-semibold text-[#111827]">
                                            Instructions
                                        </div>
                                        <p className="mt-1 whitespace-pre-wrap">
                                            {selectedGateway.instructions}
                                        </p>
                                    </div>
                                )}

                                <div>
                                    <label className="mb-1 block text-[12px] font-medium text-[#374151]">
                                        Payment Amount ({invoice.currency})
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        max={invoice.remaining_balance}
                                        required
                                        value={amount}
                                        onChange={(e) =>
                                            setAmount(e.target.value)
                                        }
                                        className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-[14px] tabular-nums text-[#111827] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12px] font-medium text-[#374151]">
                                        Reference / Note (optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={customerNote}
                                        onChange={(e) =>
                                            setCustomerNote(e.target.value)
                                        }
                                        placeholder="PO number or payer note"
                                        className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-[13px] text-[#111827] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={
                                        !canPay ||
                                        !selectedGateway ||
                                        submitting
                                    }
                                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#008060] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#006E52] disabled:opacity-50"
                                >
                                    <ShieldCheck className="h-4 w-4" />
                                    {submitting
                                        ? 'Processing...'
                                        : selectedGateway?.provider === 'manual'
                                          ? 'Generate Transfer Reference'
                                          : `Pay ${formatMoney(amount || 0, invoice.currency)} with ${selectedGateway?.provider_label ?? 'Gateway'}`}
                                </button>
                            </form>
                        )}

                        {invoice.payments && invoice.payments.length > 0 && (
                            <div className="mt-5 space-y-2 border-t border-[#E5E7EB] pt-4">
                                <div className="text-[12px] font-semibold uppercase tracking-wide text-[#6B7280]">
                                    Payment Receipts ({invoice.payments.length})
                                </div>
                                {invoice.payments.map((p) => (
                                    <div
                                        key={p.id}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-[12px]"
                                    >
                                        <div>
                                            <div className="font-semibold text-[#111827]">
                                                {p.receipt_number || `Payment #${p.id}`} •{' '}
                                                {formatMoney(p.amount, invoice.currency)}
                                            </div>
                                            <div className="text-[11px] text-[#6B7280]">
                                                {formatShortDate(p.paid_at)}
                                                {p.reference ? ` • ${p.reference}` : ''}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Link
                                                href={`/pay/invoice/${invoice.payment_token}/receipt/${p.id}`}
                                                className="rounded border border-[#D1D5DB] bg-white px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                                            >
                                                Receipt
                                            </Link>
                                            <a
                                                href={`/pay/invoice/${invoice.payment_token}/receipt/${p.id}/pdf`}
                                                className="inline-flex items-center gap-1 rounded bg-[#008060] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#006E52]"
                                            >
                                                <Download className="h-3 w-3" />
                                                PDF
                                            </a>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
