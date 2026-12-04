import React from 'react';
import { formatRequestedPaymentMethodLabel } from '@/Components/Invoicing/BillableHelpers';
import type { DocumentTemplateStyle, DocumentThemeConfig } from '@/types/setup';

export interface A4LineItem {
    id?: number;
    description: string;
    quantity: number | string;
    unit_price: number | string;
    total?: number | string;
}

export interface DocumentA4SheetProps {
    kind: 'invoice' | 'quote';
    number: string;
    status: string;
    title?: string | null;
    issueDate?: string | null;
    dueOrValidDate?: string | null;
    currency?: string;
    poNumber?: string | null;
    reference?: string | null;
    clientCompanyName?: string | null;
    clientCompanyAddress?: string | null;
    clientContactName?: string | null;
    clientContactEmail?: string | null;
    lineItems: A4LineItem[];
    subtotal: number | string;
    taxRate: number | string;
    taxTotal: number | string;
    discount?: number | string;
    total: number | string;
    amountPaid?: number | string;
    balanceDue?: number | string;
    preferredPaymentMethod?: string | null;
    requestedPaymentMethods?: string[] | null;
    paymentGatewayName?: string | null;
    paymentInstructions?: string | null;
    notes?: string | null;
    termsConditions?: string | null;
    theme?: Partial<DocumentThemeConfig> | null;
    templateOverride?: DocumentTemplateStyle;
    compact?: boolean;
}

function fmtMoney(val: number | string | null | undefined, currency = 'USD'): string {
    const num = Number(val ?? 0);
    const safe = Number.isNaN(num) ? 0 : num;
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(safe);
    } catch {
        return `${currency || 'USD'} ${safe.toFixed(2)}`;
    }
}

function fmtDate(val: string | null | undefined): string {
    if (!val) return '—';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return val;
    return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

export default function DocumentA4Sheet({
    kind,
    number,
    status,
    title,
    issueDate,
    dueOrValidDate,
    currency = 'USD',
    poNumber,
    reference,
    clientCompanyName,
    clientCompanyAddress,
    clientContactName,
    clientContactEmail,
    lineItems,
    subtotal,
    taxRate,
    taxTotal,
    discount = 0,
    total,
    amountPaid,
    balanceDue,
    preferredPaymentMethod,
    requestedPaymentMethods,
    paymentGatewayName,
    paymentInstructions,
    notes,
    termsConditions,
    theme,
    templateOverride,
    compact = false,
}: DocumentA4SheetProps) {
    const style: DocumentTemplateStyle =
        templateOverride ??
        (kind === 'invoice'
            ? theme?.invoice_template_style ?? 'modern_a4'
            : theme?.quote_template_style ?? 'modern_a4');

    const accent = theme?.accent_color || '#008060';
    const showLogo = theme?.show_logo ?? true;
    const showPo = theme?.show_po_reference ?? true;
    const orgName = theme?.org_name || 'ModrixCRM';
    const docLabel = kind === 'invoice' ? 'INVOICE' : 'QUOTATION';
    const dateLabel = kind === 'invoice' ? 'Due Date' : 'Valid Until';

    const requestedLabel =
        paymentGatewayName ||
        (preferredPaymentMethod
            ? formatRequestedPaymentMethodLabel(preferredPaymentMethod)
            : null);

    const isExecutive = style === 'executive_a4';
    const isClassic = style === 'classic_a4';
    const isMinimal = style === 'minimal_a4';

    return (
        <div
            className={`mx-auto w-full bg-white text-[#1A1A1A] shadow-sm ring-1 ring-black/10 print:shadow-none print:ring-0 ${
                compact ? 'rounded-xl' : 'max-w-[820px] rounded-xl'
            } overflow-hidden ${isClassic ? 'font-serif' : 'font-sans'}`}
        >
            {/* Top Accent Strip for Modern A4 */}
            {style === 'modern_a4' && (
                <div className="h-2 w-full" style={{ backgroundColor: accent }} />
            )}

            {/* Header */}
            <div
                className={`${
                    compact ? 'px-6 py-5' : 'px-8 py-7 sm:px-10'
                } ${
                    isExecutive
                        ? 'text-white'
                        : isClassic
                          ? 'border-b-2 border-[#1A1A1A]'
                          : 'border-b border-[#E5E7EB]'
                }`}
                style={isExecutive ? { backgroundColor: accent } : undefined}
            >
                <div className="flex flex-wrap items-start justify-between gap-6">
                    {/* Sender Organization */}
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-3">
                            {showLogo && theme?.org_logo_url && (
                                <img
                                    src={theme.org_logo_url}
                                    alt={orgName}
                                    className="h-9 max-w-[140px] object-contain rounded"
                                />
                            )}
                            <div
                                className={`text-[18px] font-bold tracking-tight ${
                                    isExecutive ? 'text-white' : 'text-[#111827]'
                                }`}
                            >
                                {orgName}
                            </div>
                        </div>
                        {theme?.legal_address && (
                            <p
                                className={`max-w-xs whitespace-pre-line text-[12px] leading-relaxed ${
                                    isExecutive ? 'text-white/80' : 'text-[#6B7280]'
                                }`}
                            >
                                {theme.legal_address}
                            </p>
                        )}
                        <div
                            className={`flex flex-wrap gap-3 text-[11.5px] ${
                                isExecutive ? 'text-white/80' : 'text-[#6B7280]'
                            }`}
                        >
                            {theme?.billing_email && <span>{theme.billing_email}</span>}
                            {theme?.tax_id && <span>Tax ID: {theme.tax_id}</span>}
                        </div>
                    </div>

                    {/* Document Label & Number */}
                    <div className="text-right">
                        <div
                            className={`text-[24px] font-extrabold tracking-wider ${
                                isExecutive
                                    ? 'text-white'
                                    : isMinimal
                                      ? 'font-semibold tracking-widest text-[#111827]'
                                      : ''
                            }`}
                            style={!isExecutive && !isMinimal ? { color: accent } : undefined}
                        >
                            {docLabel}
                        </div>
                        <div
                            className={`mt-1 text-[14px] font-semibold ${
                                isExecutive ? 'text-white/95' : 'text-[#111827]'
                            }`}
                        >
                            {number}
                        </div>
                        <div className="mt-1.5">
                            <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                                    isExecutive
                                        ? 'bg-white/20 text-white'
                                        : 'bg-[#F3F4F6] text-[#374151]'
                                }`}
                            >
                                {status}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Body */}
            <div className={compact ? 'space-y-5 px-6 py-5' : 'space-y-7 px-8 py-7 sm:px-10'}>
                {title && (
                    <div className="border-l-4 pl-3" style={{ borderColor: accent }}>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                            Subject / Project
                        </div>
                        <div className="text-[15px] font-semibold text-[#111827]">{title}</div>
                    </div>
                )}

                {/* From + Bill To + Metadata Grid */}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
                    <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                            From
                        </div>
                        <div className="mt-1.5 text-[14px] font-semibold text-[#111827]">
                            {orgName}
                        </div>
                        {theme?.legal_address && (
                            <div className="mt-0.5 whitespace-pre-line text-[12.5px] text-[#4B5563]">
                                {theme.legal_address}
                            </div>
                        )}
                        {theme?.billing_email && (
                            <div className="mt-0.5 text-[12.5px] text-[#6B7280]">
                                {theme.billing_email}
                            </div>
                        )}
                        {theme?.tax_id && (
                            <div className="mt-0.5 text-[12px] text-[#6B7280]">
                                Tax ID: {theme.tax_id}
                            </div>
                        )}
                    </div>

                    <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                            {kind === 'invoice' ? 'Billed To' : 'Prepared For'}
                        </div>
                        <div className="mt-1.5 text-[14px] font-semibold text-[#111827]">
                            {clientCompanyName || clientContactName || 'Customer'}
                        </div>
                        {clientCompanyAddress && (
                            <div className="mt-0.5 text-[12.5px] text-[#4B5563]">
                                {clientCompanyAddress}
                            </div>
                        )}
                        {clientContactName && clientCompanyName && (
                            <div className="mt-1 text-[12.5px] text-[#4B5563]">
                                Attn: {clientContactName}
                            </div>
                        )}
                        {clientContactEmail && (
                            <div className="text-[12.5px] text-[#6B7280]">{clientContactEmail}</div>
                        )}
                    </div>

                    <div className="sm:text-right">
                        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                            {kind === 'invoice' ? 'Invoice Details' : 'Quote Details'}
                        </div>
                        <dl className="inline-grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
                            <dt className="text-[#6B7280]">Issue Date:</dt>
                            <dd className="font-medium text-[#111827]">{fmtDate(issueDate)}</dd>

                            <dt className="text-[#6B7280]">{dateLabel}:</dt>
                            <dd className="font-medium text-[#111827]">
                                {fmtDate(dueOrValidDate)}
                            </dd>

                            <dt className="text-[#6B7280]">Currency:</dt>
                            <dd className="font-medium text-[#111827]">{currency}</dd>

                            {showPo && poNumber && (
                                <>
                                    <dt className="text-[#6B7280]">PO Number:</dt>
                                    <dd className="font-medium text-[#111827]">{poNumber}</dd>
                                </>
                            )}
                            {showPo && reference && (
                                <>
                                    <dt className="text-[#6B7280]">Reference:</dt>
                                    <dd className="font-medium text-[#111827]">{reference}</dd>
                                </>
                            )}
                        </dl>
                    </div>
                </div>

                {/* Line Items Table */}
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13px]">
                        <thead>
                            <tr
                                className={
                                    isClassic
                                        ? 'border-y-2 border-[#1A1A1A] bg-[#F9FAFB] text-[#111827]'
                                        : isMinimal
                                          ? 'border-b border-[#D1D5DB] text-[#6B7280]'
                                          : 'text-white'
                                }
                                style={
                                    !isClassic && !isMinimal
                                        ? { backgroundColor: accent }
                                        : undefined
                                }
                            >
                                <th className="px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider">
                                    Description
                                </th>
                                <th className="w-20 px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider">
                                    Qty
                                </th>
                                <th className="w-28 px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider">
                                    Unit Price
                                </th>
                                <th className="w-32 px-3.5 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider">
                                    Amount
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB]">
                            {lineItems.map((item, idx) => {
                                const qty = Number(item.quantity || 0);
                                const price = Number(item.unit_price || 0);
                                const rowTotal =
                                    item.total !== undefined ? Number(item.total) : qty * price;
                                return (
                                    <tr key={item.id ?? idx} className="hover:bg-[#F9FAFB]/60">
                                        <td className="px-3.5 py-3 font-medium text-[#111827]">
                                            {item.description || 'Line item'}
                                        </td>
                                        <td className="px-3 py-3 text-right tabular-nums text-[#4B5563]">
                                            {qty}
                                        </td>
                                        <td className="px-3 py-3 text-right tabular-nums text-[#4B5563]">
                                            {fmtMoney(price, currency)}
                                        </td>
                                        <td className="px-3.5 py-3 text-right font-semibold tabular-nums text-[#111827]">
                                            {fmtMoney(rowTotal, currency)}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Payment Request + Totals Row */}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-12">
                    {/* Left: Requested Payment Method & Instructions */}
                    <div className="space-y-3 sm:col-span-7">
                        {(requestedLabel ||
                            (requestedPaymentMethods && requestedPaymentMethods.length > 0) ||
                            paymentInstructions) && (
                            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                                    Requested Payment Method
                                </div>
                                {requestedLabel && (
                                    <div
                                        className="mt-1 text-[13px] font-semibold"
                                        style={{ color: accent }}
                                    >
                                        {requestedLabel}
                                    </div>
                                )}
                                {requestedPaymentMethods && requestedPaymentMethods.length > 0 && (
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                        {requestedPaymentMethods.map((m) => (
                                            <span
                                                key={m}
                                                className="rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#374151]"
                                            >
                                                {formatRequestedPaymentMethodLabel(m)}
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {paymentInstructions && (
                                    <div className="mt-2 whitespace-pre-line text-[12px] leading-relaxed text-[#4B5563]">
                                        {paymentInstructions}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Right: Totals Box */}
                    <div className="sm:col-span-5">
                        <div className="space-y-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]/70 p-4 text-[13px]">
                            <div className="flex justify-between text-[#4B5563]">
                                <span>Subtotal</span>
                                <span className="tabular-nums font-medium text-[#111827]">
                                    {fmtMoney(subtotal, currency)}
                                </span>
                            </div>
                            <div className="flex justify-between text-[#4B5563]">
                                <span>Tax ({Number(taxRate || 0)}%)</span>
                                <span className="tabular-nums font-medium text-[#111827]">
                                    {fmtMoney(taxTotal, currency)}
                                </span>
                            </div>
                            {Number(discount || 0) > 0 && (
                                <div className="flex justify-between text-[#4B5563]">
                                    <span>Discount</span>
                                    <span className="tabular-nums font-medium text-[#B91C1C]">
                                        -{fmtMoney(discount, currency)}
                                    </span>
                                </div>
                            )}
                            <div className="flex justify-between border-t border-[#D1D5DB] pt-2 text-[15px] font-bold text-[#111827]">
                                <span>Total</span>
                                <span className="tabular-nums">{fmtMoney(total, currency)}</span>
                            </div>
                            {kind === 'invoice' && amountPaid !== undefined && (
                                <>
                                    <div className="flex justify-between text-[12.5px] text-[#047857]">
                                        <span>Amount Paid</span>
                                        <span className="tabular-nums font-medium">
                                            {fmtMoney(amountPaid, currency)}
                                        </span>
                                    </div>
                                    <div
                                        className="flex justify-between border-t border-[#E5E7EB] pt-2 text-[14.5px] font-bold"
                                        style={{ color: accent }}
                                    >
                                        <span>Balance Due</span>
                                        <span className="tabular-nums">
                                            {fmtMoney(balanceDue ?? total, currency)}
                                        </span>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Notes & Terms */}
                {(notes || termsConditions) && (
                    <div className="grid grid-cols-1 gap-4 border-t border-[#E5E7EB] pt-4 text-[12px] text-[#4B5563] sm:grid-cols-2">
                        {notes && (
                            <div>
                                <div className="font-semibold text-[#111827]">Notes</div>
                                <p className="mt-1 whitespace-pre-line leading-relaxed">{notes}</p>
                            </div>
                        )}
                        {termsConditions && (
                            <div>
                                <div className="font-semibold text-[#111827]">
                                    Terms &amp; Conditions
                                </div>
                                <p className="mt-1 whitespace-pre-line leading-relaxed">
                                    {termsConditions}
                                </p>
                            </div>
                        )}
                    </div>
                )}

                {/* Footer */}
                {theme?.footer_note && (
                    <div className="border-t border-[#E5E7EB] pt-3 text-center text-[11.5px] text-[#6B7280]">
                        {theme.footer_note}
                    </div>
                )}
            </div>
        </div>
    );
}
