import React from 'react';
import { formatRequestedPaymentMethodLabel } from '@/Components/Invoicing/BillableHelpers';
import {
    DEFAULT_BLOCK_ORDER,
    TEMPLATE_LIBRARY,
    type DocumentBlockKey,
    type DocumentStudioConfig,
} from '@/Components/Invoicing/DocumentTemplateStudio';
import type { DocumentTemplateStyle, DocumentThemeConfig } from '@/types/setup';

export interface A4LineItem {
    id?: number;
    sku?: string;
    unit?: string;
    description: string;
    quantity: number | string;
    unit_price: number | string;
    discount_pct?: number | string;
    tax_pct?: number | string;
    total?: number | string;
}

export interface DocumentA4SheetProps {
    kind: 'invoice' | 'quote';
    number: string;
    status: string;
    title?: string | null;
    issueDate?: string | null;
    dueOrValidDate?: string | null;
    paymentTerms?: string | null;
    currency?: string;
    poNumber?: string | null;
    reference?: string | null;
    salesOwner?: string | null;
    branch?: string | null;
    department?: string | null;
    // Customer / Bill To
    clientCompanyName?: string | null;
    clientCompanyAddress?: string | null;
    clientCompanyPhone?: string | null;
    clientCompanyEmail?: string | null;
    clientCompanyVat?: string | null;
    clientCompanyIndustry?: string | null;
    clientCompanyType?: string | null;
    clientAccountManager?: string | null;
    clientContactName?: string | null;
    clientContactPosition?: string | null;
    clientContactPhone?: string | null;
    clientContactEmail?: string | null;
    // Related Deal
    dealName?: string | null;
    dealOwner?: string | null;
    dealStage?: string | null;
    dealValue?: number | string | null;
    dealCloseDate?: string | null;
    // Optional Shipping
    shippingRecipient?: string | null;
    shippingAddress?: string | null;
    shippingCountry?: string | null;
    shippingPhone?: string | null;
    shippingMethod?: string | null;
    shippingExpectedDate?: string | null;
    // Line Items & Financials
    lineItems: A4LineItem[];
    subtotal: number | string;
    taxRate: number | string;
    taxTotal: number | string;
    discount?: number | string;
    shippingFee?: number | string;
    additionalCharges?: number | string;
    adjustment?: number | string;
    total: number | string;
    amountPaid?: number | string;
    balanceDue?: number | string;
    // Payment
    preferredPaymentMethod?: string | null;
    requestedPaymentMethods?: string[] | null;
    paymentGatewayName?: string | null;
    paymentInstructions?: string | null;
    paymentUrl?: string | null;
    notes?: string | null;
    termsConditions?: string | null;
    signatures?: {
        prepared?: { name?: string | null; signedAt?: string | null; data?: string | null } | null;
        finance?: { name?: string | null; signedAt?: string | null; data?: string | null } | null;
        customer?: { name?: string | null; signedAt?: string | null; data?: string | null } | null;
    };
    theme?: Partial<DocumentThemeConfig> | null;
    templateOverride?: DocumentTemplateStyle;
    studioConfig?: DocumentStudioConfig | null;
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

function QrPlaceholderSvg({ value }: { value: string }) {
    return (
        <svg
            width="64"
            height="64"
            viewBox="0 0 64 64"
            className="rounded border border-[#E5E7EB] bg-white p-1"
            aria-label={`QR payment code for ${value}`}
        >
            <rect x="4" y="4" width="18" height="18" fill="#111827" />
            <rect x="8" y="8" width="10" height="10" fill="#FFFFFF" />
            <rect x="11" y="11" width="4" height="4" fill="#111827" />
            <rect x="42" y="4" width="18" height="18" fill="#111827" />
            <rect x="46" y="8" width="10" height="10" fill="#FFFFFF" />
            <rect x="49" y="11" width="4" height="4" fill="#111827" />
            <rect x="4" y="42" width="18" height="18" fill="#111827" />
            <rect x="8" y="46" width="10" height="10" fill="#FFFFFF" />
            <rect x="11" y="49" width="4" height="4" fill="#111827" />
            <rect x="27" y="8" width="4" height="4" fill="#111827" />
            <rect x="33" y="14" width="4" height="4" fill="#111827" />
            <rect x="27" y="24" width="10" height="10" fill="#111827" />
            <rect x="42" y="28" width="6" height="6" fill="#111827" />
            <rect x="52" y="34" width="8" height="8" fill="#111827" />
            <rect x="28" y="42" width="8" height="8" fill="#111827" />
            <rect x="42" y="48" width="12" height="12" fill="#111827" />
        </svg>
    );
}

export default function DocumentA4Sheet({
    kind,
    number,
    status,
    title,
    issueDate,
    dueOrValidDate,
    paymentTerms = 'Net 30',
    currency = 'USD',
    poNumber,
    reference,
    salesOwner,
    branch = 'Dubai HQ',
    department = 'Revenue & Enterprise',
    clientCompanyName,
    clientCompanyAddress,
    clientCompanyPhone,
    clientCompanyEmail,
    clientCompanyVat,
    clientCompanyIndustry,
    clientCompanyType = 'B2B Enterprise',
    clientAccountManager,
    clientContactName,
    clientContactPosition,
    clientContactPhone,
    clientContactEmail,
    dealName,
    dealOwner,
    dealStage,
    dealValue,
    dealCloseDate,
    shippingRecipient,
    shippingAddress,
    shippingCountry,
    shippingPhone,
    shippingMethod,
    shippingExpectedDate,
    lineItems,
    subtotal,
    taxRate,
    taxTotal,
    discount = 0,
    shippingFee = 0,
    additionalCharges = 0,
    adjustment = 0,
    total,
    amountPaid,
    balanceDue,
    preferredPaymentMethod,
    requestedPaymentMethods,
    paymentGatewayName,
    paymentInstructions,
    paymentUrl,
    notes,
    termsConditions,
    signatures,
    theme,
    templateOverride,
    studioConfig,
    compact = false,
}: DocumentA4SheetProps) {
    const activeStyle: DocumentTemplateStyle =
        templateOverride ??
        studioConfig?.templateId ??
        (kind === 'invoice'
            ? theme?.invoice_template_style ?? 'modern_a4'
            : theme?.quote_template_style ?? 'modern_a4');

    const tplMeta =
        TEMPLATE_LIBRARY.find((t) => t.id === activeStyle) ?? null;

    const accent =
        studioConfig?.accentColor ||
        tplMeta?.accent ||
        theme?.accent_color ||
        '#008060';

    const fontClass =
        (studioConfig?.font ?? tplMeta?.font) === 'serif' ||
        activeStyle === 'classic_a4'
            ? 'font-serif'
            : (studioConfig?.font ?? tplMeta?.font) === 'mono'
              ? 'font-mono'
              : 'font-sans';

    const headerStyle =
        tplMeta?.headerStyle ??
        (activeStyle === 'executive_a4'
            ? 'banner'
            : activeStyle === 'classic_a4'
              ? 'bordered'
              : activeStyle === 'minimal_a4'
                ? 'minimal'
                : 'split');

    const isDarkHeader = headerStyle === 'banner' || headerStyle === 'dark';
    const showLogo = studioConfig?.companySettings.showLogo ?? theme?.show_logo ?? true;
    const showPo = studioConfig?.documentSettings.showPoNumber ?? theme?.show_po_reference ?? true;
    const showErpCols =
        (theme?.show_erp_columns ?? true) &&
        (studioConfig?.documentSettings.showErpColumns ?? true);
    const showCompanyAddress =
        (theme?.show_company_address ?? true) &&
        (studioConfig?.companySettings.showAddress ?? true);
    const showCompanyPhone = theme?.show_company_phone ?? true;
    const showCompanyEmail = theme?.show_company_email ?? true;
    const showCompanyWebsite =
        (theme?.show_company_website ?? true) &&
        (studioConfig?.companySettings.showWebsite ?? true);
    const showCompanyVat =
        (theme?.show_company_vat ?? true) &&
        (studioConfig?.companySettings.showVatNumber ?? true);
    const showCompanyLicense =
        (theme?.show_company_license ?? true) &&
        (studioConfig?.companySettings.showLicenseNumber ?? true);
    const showBankDetails =
        (theme?.show_bank_details ?? true) &&
        (studioConfig?.companySettings.showBankDetails ?? true);
    const showQrCode =
        (theme?.show_qr_code ?? true) &&
        (studioConfig?.companySettings.showQrCode ?? true);
    const showStamp =
        (theme?.show_stamp ?? false) ||
        (studioConfig?.companySettings.showStamp ?? false);
    const showCustomerAddress =
        (theme?.show_customer_address ?? true) &&
        (studioConfig?.customerSettings.showCustomerAddress ?? true);
    const showCustomerContact =
        (theme?.show_customer_contact ?? true) &&
        (studioConfig?.customerSettings.showContactPerson ?? true);
    const showCustomerEmail =
        (theme?.show_customer_email ?? true) &&
        (studioConfig?.customerSettings.showCustomerEmail ?? true);
    const showCustomerPhone =
        (theme?.show_customer_phone ?? true) &&
        (studioConfig?.customerSettings.showCustomerPhone ?? true);
    const showCustomerVat =
        (theme?.show_customer_vat ?? true) &&
        (studioConfig?.customerSettings.showVatNumber ?? true);
    const showRelatedDeal =
        (theme?.show_related_deal ?? true) &&
        (studioConfig?.documentSettings.showDealInfo ?? true);
    const showSignatures = theme?.show_signatures ?? true;

    const orgName = theme?.org_name || 'ModrixCRM';
    const orgAddress = theme?.legal_address || '';
    const orgEmail = theme?.billing_email || '';
    const orgPhone = theme?.phone || '';
    const orgWebsite = theme?.website || '';
    const orgTrn = theme?.tax_id || '';
    const orgLicense = theme?.license_number || '';
    const orgBank = theme?.bank_name || '';
    const orgIban = theme?.iban || '';
    const orgSwift = theme?.swift_code || '';

    const docLabel =
        activeStyle === 'uae_vat_professional'
            ? kind === 'invoice'
                ? 'TAX INVOICE'
                : 'VAT QUOTATION'
            : kind === 'invoice'
              ? 'INVOICE'
              : 'QUOTATION';
    const dateLabel = kind === 'invoice' ? 'Due Date' : 'Valid Until';

    const requestedLabel =
        paymentGatewayName ||
        (preferredPaymentMethod
            ? formatRequestedPaymentMethodLabel(preferredPaymentMethod)
            : null);

    const blockOrder: DocumentBlockKey[] =
        studioConfig?.blockOrder ?? DEFAULT_BLOCK_ORDER;
    const hiddenBlocks = studioConfig?.hiddenBlocks ?? ['shipping'];
    const isVisible = (key: DocumentBlockKey) => !hiddenBlocks.includes(key);

    const watermark = studioConfig?.pdfSettings.watermark ?? 'none';

    const renderBlock = (key: DocumentBlockKey) => {
        if (!isVisible(key)) return null;

        switch (key) {
            case 'parties':
                return (
                    <div
                        key={key}
                        className="grid grid-cols-1 gap-6 sm:grid-cols-3"
                    >
                        {/* SECTION 1: ISSUED BY */}
                        <div>
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280]">
                                Issued By
                            </div>
                            <div className="mt-1.5 text-[14px] font-bold text-[#111827]">
                                {orgName}
                            </div>
                            {showCompanyAddress && orgAddress && (
                                <div className="mt-0.5 whitespace-pre-line text-[12px] leading-relaxed text-[#4B5563]">
                                    {orgAddress}
                                </div>
                            )}
                            <div className="mt-1 space-y-0.5 text-[11.5px] text-[#6B7280]">
                                {showCompanyPhone && orgPhone && <div>{orgPhone}</div>}
                                {showCompanyEmail && orgEmail && <div>{orgEmail}</div>}
                                {showCompanyWebsite && orgWebsite && <div>{orgWebsite}</div>}
                                {showCompanyVat && orgTrn && (
                                    <div className="font-medium text-[#374151]">
                                        TRN / VAT: {orgTrn}
                                    </div>
                                )}
                                {showCompanyLicense && orgLicense && (
                                    <div>License: {orgLicense}</div>
                                )}
                            </div>
                            {showStamp && (
                                <div className="mt-2 inline-block rounded border-2 border-dashed border-[#008060]/50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-[#008060]">
                                    Official Company Stamp
                                </div>
                            )}
                        </div>

                        {/* SECTION 2: BILL TO */}
                        <div>
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280]">
                                {kind === 'invoice' ? 'Bill To' : 'Prepared For / Bill To'}
                            </div>
                            <div className="mt-1.5 text-[14px] font-bold text-[#111827]">
                                {clientCompanyName || clientContactName || 'Customer'}
                            </div>
                            {showCustomerAddress && clientCompanyAddress && (
                                <div className="mt-0.5 whitespace-pre-line text-[12px] leading-relaxed text-[#4B5563]">
                                    {clientCompanyAddress}
                                </div>
                            )}
                            <div className="mt-1 space-y-0.5 text-[11.5px] text-[#6B7280]">
                                {showCustomerContact && clientContactName && (
                                    <div className="font-medium text-[#374151]">
                                        Contact: {clientContactName}
                                        {(studioConfig?.customerSettings.showContactPosition ??
                                            true) &&
                                        clientContactPosition
                                            ? ` (${clientContactPosition})`
                                            : ''}
                                    </div>
                                )}
                                {showCustomerEmail && (clientContactEmail || clientCompanyEmail) && (
                                    <div>{clientContactEmail || clientCompanyEmail}</div>
                                )}
                                {showCustomerPhone && (clientContactPhone || clientCompanyPhone) && (
                                    <div>{clientContactPhone || clientCompanyPhone}</div>
                                )}
                                {showCustomerVat && clientCompanyVat && (
                                    <div className="font-medium text-[#374151]">
                                        VAT / TRN: {clientCompanyVat}
                                    </div>
                                )}
                                {(clientCompanyIndustry || clientCompanyType) && (
                                    <div className="text-[11px] text-[#6B7280]">
                                        {[clientCompanyType, clientCompanyIndustry]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </div>
                                )}
                                {clientAccountManager && (
                                    <div>Account Mgr: {clientAccountManager}</div>
                                )}
                            </div>
                        </div>

                        {/* SECTION 5: DOCUMENT HEADER METADATA */}
                        <div className="sm:text-right">
                            <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280]">
                                {kind === 'invoice' ? 'Invoice Details' : 'Quotation Details'}
                            </div>
                            <dl className="inline-grid grid-cols-2 gap-x-3 gap-y-1 text-[11.5px]">
                                <dt className="text-[#6B7280]">Issue Date:</dt>
                                <dd className="font-medium text-[#111827]">{fmtDate(issueDate)}</dd>

                                {(studioConfig?.documentSettings.showDueDate ?? true) && (
                                    <>
                                        <dt className="text-[#6B7280]">{dateLabel}:</dt>
                                        <dd className="font-medium text-[#111827]">
                                            {fmtDate(dueOrValidDate)}
                                        </dd>
                                    </>
                                )}

                                {(studioConfig?.documentSettings.showPaymentTerms ?? true) && (
                                    <>
                                        <dt className="text-[#6B7280]">Terms:</dt>
                                        <dd className="font-medium text-[#111827]">{paymentTerms}</dd>
                                    </>
                                )}

                                <dt className="text-[#6B7280]">Currency:</dt>
                                <dd className="font-medium text-[#111827]">{currency}</dd>

                                {showPo && poNumber && (
                                    <>
                                        <dt className="text-[#6B7280]">PO Number:</dt>
                                        <dd className="font-medium text-[#111827]">{poNumber}</dd>
                                    </>
                                )}
                                {(studioConfig?.documentSettings.showReferenceNumber ?? true) &&
                                    reference && (
                                        <>
                                            <dt className="text-[#6B7280]">Reference:</dt>
                                            <dd className="font-medium text-[#111827]">
                                                {reference}
                                            </dd>
                                        </>
                                    )}
                                {(studioConfig?.documentSettings.showSalesRep ?? true) &&
                                    salesOwner && (
                                        <>
                                            <dt className="text-[#6B7280]">Sales Owner:</dt>
                                            <dd className="font-medium text-[#111827]">
                                                {salesOwner}
                                            </dd>
                                        </>
                                    )}
                                <dt className="text-[#6B7280]">Branch:</dt>
                                <dd className="font-medium text-[#111827]">
                                    {branch} · {department}
                                </dd>
                            </dl>
                        </div>
                    </div>
                );

            case 'related_deal':
                if (
                    !showRelatedDeal ||
                    (!dealName && !dealOwner && !dealStage)
                ) {
                    return null;
                }
                return (
                    <div
                        key={key}
                        className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3"
                    >
                        <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280]">
                            Related Deal &amp; Opportunity
                        </div>
                        <div className="mt-1.5 grid grid-cols-2 gap-3 text-[12px] sm:grid-cols-4">
                            <div>
                                <span className="text-[#6B7280]">Deal: </span>
                                <span className="font-semibold text-[#111827]">
                                    {dealName || '—'}
                                </span>
                            </div>
                            <div>
                                <span className="text-[#6B7280]">Owner: </span>
                                <span className="font-medium text-[#111827]">
                                    {dealOwner || salesOwner || '—'}
                                </span>
                            </div>
                            <div>
                                <span className="text-[#6B7280]">Stage: </span>
                                <span className="font-medium capitalize text-[#111827]">
                                    {dealStage || '—'}
                                </span>
                            </div>
                            <div>
                                <span className="text-[#6B7280]">Est. Close: </span>
                                <span className="font-medium text-[#111827]">
                                    {dealCloseDate ? fmtDate(dealCloseDate) : dealValue ? fmtMoney(dealValue, currency) : '—'}
                                </span>
                            </div>
                        </div>
                    </div>
                );

            case 'shipping':
                return (
                    <div
                        key={key}
                        className="rounded-lg border border-dashed border-[#D1D5DB] bg-[#F9FAFB]/60 px-4 py-3"
                    >
                        <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280]">
                            Shipping Address
                        </div>
                        <div className="mt-1 grid grid-cols-1 gap-2 text-[12px] text-[#374151] sm:grid-cols-3">
                            <div>
                                <strong>Recipient:</strong>{' '}
                                {shippingRecipient || clientContactName || clientCompanyName || '—'}
                            </div>
                            <div>
                                <strong>Address:</strong>{' '}
                                {[shippingAddress || clientCompanyAddress, shippingCountry]
                                    .filter(Boolean)
                                    .join(', ') || '—'}
                            </div>
                            <div>
                                <strong>Delivery:</strong>{' '}
                                {[shippingMethod || 'Standard Courier', shippingExpectedDate ? fmtDate(shippingExpectedDate) : null, shippingPhone]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </div>
                        </div>
                    </div>
                );

            case 'line_items':
                return (
                    <div key={key} className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-[12.5px]">
                            <thead>
                                <tr
                                    className={
                                        headerStyle === 'bordered'
                                            ? 'border-y-2 border-[#1A1A1A] bg-[#F9FAFB] text-[#111827]'
                                            : headerStyle === 'minimal'
                                              ? 'border-b border-[#D1D5DB] text-[#6B7280]'
                                              : 'text-white'
                                    }
                                    style={
                                        headerStyle !== 'bordered' && headerStyle !== 'minimal'
                                            ? { backgroundColor: accent }
                                            : undefined
                                    }
                                >
                                    {showErpCols && (
                                        <th className="px-2.5 py-2.5 text-[10.5px] font-semibold uppercase tracking-wider">
                                            SKU
                                        </th>
                                    )}
                                    <th className="px-3 py-2.5 text-[10.5px] font-semibold uppercase tracking-wider">
                                        Item / Description
                                    </th>
                                    <th className="w-16 px-2.5 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wider">
                                        Qty
                                    </th>
                                    {showErpCols && (
                                        <th className="w-16 px-2.5 py-2.5 text-center text-[10.5px] font-semibold uppercase tracking-wider">
                                            Unit
                                        </th>
                                    )}
                                    <th className="w-24 px-2.5 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wider">
                                        Unit Price
                                    </th>
                                    {showErpCols && (
                                        <th className="w-16 px-2.5 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wider">
                                            Tax %
                                        </th>
                                    )}
                                    <th className="w-28 px-3 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wider">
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
                                    const itemTaxPct = Number(item.tax_pct ?? taxRate ?? 0);
                                    return (
                                        <tr key={item.id ?? idx} className="hover:bg-[#F9FAFB]/60">
                                            {showErpCols && (
                                                <td className="px-2.5 py-2.5 font-mono text-[11px] text-[#6B7280]">
                                                    {item.sku || `MOD-${String(idx + 1).padStart(3, '0')}`}
                                                </td>
                                            )}
                                            <td className="px-3 py-2.5 font-medium text-[#111827]">
                                                {item.description || 'Line item'}
                                            </td>
                                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[#4B5563]">
                                                {qty}
                                            </td>
                                            {showErpCols && (
                                                <td className="px-2.5 py-2.5 text-center text-[11.5px] text-[#6B7280]">
                                                    {item.unit || 'Unit'}
                                                </td>
                                            )}
                                            <td className="px-2.5 py-2.5 text-right tabular-nums text-[#4B5563]">
                                                {fmtMoney(price, currency)}
                                            </td>
                                            {showErpCols && (
                                                <td className="px-2.5 py-2.5 text-right tabular-nums text-[#6B7280]">
                                                    {itemTaxPct}%
                                                </td>
                                            )}
                                            <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[#111827]">
                                                {fmtMoney(rowTotal, currency)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                );

            case 'financial_summary':
                return (
                    <div key={key} className="grid grid-cols-1 gap-6 sm:grid-cols-12">
                        <div className="sm:col-span-7" />
                        <div className="sm:col-span-5">
                            <div className="space-y-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]/80 p-4 text-[12.5px]">
                                <div className="flex justify-between text-[#4B5563]">
                                    <span>Subtotal</span>
                                    <span className="tabular-nums font-medium text-[#111827]">
                                        {fmtMoney(subtotal, currency)}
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
                                <div className="flex justify-between text-[#4B5563]">
                                    <span>VAT / Tax ({Number(taxRate || 0)}%)</span>
                                    <span className="tabular-nums font-medium text-[#111827]">
                                        {fmtMoney(taxTotal, currency)}
                                    </span>
                                </div>
                                {Number(shippingFee || 0) > 0 && (
                                    <div className="flex justify-between text-[#4B5563]">
                                        <span>Shipping Fee</span>
                                        <span className="tabular-nums font-medium text-[#111827]">
                                            {fmtMoney(shippingFee, currency)}
                                        </span>
                                    </div>
                                )}
                                {Number(additionalCharges || 0) > 0 && (
                                    <div className="flex justify-between text-[#4B5563]">
                                        <span>Additional Charges</span>
                                        <span className="tabular-nums font-medium text-[#111827]">
                                            {fmtMoney(additionalCharges, currency)}
                                        </span>
                                    </div>
                                )}
                                {Number(adjustment || 0) !== 0 && (
                                    <div className="flex justify-between text-[#4B5563]">
                                        <span>Adjustment</span>
                                        <span className="tabular-nums font-medium text-[#111827]">
                                            {fmtMoney(adjustment, currency)}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between border-t border-[#D1D5DB] pt-2 text-[15px] font-bold text-[#111827]">
                                    <span>Grand Total</span>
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
                                            className="flex justify-between border-t border-[#E5E7EB] pt-2 text-[14px] font-bold"
                                            style={{ color: accent }}
                                        >
                                            <span>Outstanding Balance</span>
                                            <span className="tabular-nums">
                                                {fmtMoney(balanceDue ?? total, currency)}
                                            </span>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                );

            case 'payment_details':
                return (
                    <div
                        key={key}
                        className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4"
                    >
                        <div className="min-w-0 flex-1 space-y-2">
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280]">
                                Payment Details &amp; Accepted Methods
                            </div>
                            {showBankDetails && (orgBank || orgIban || orgSwift) && (
                                <div className="grid grid-cols-1 gap-1.5 text-[12px] text-[#374151] sm:grid-cols-2">
                                    {orgBank && (
                                        <div>
                                            <strong>Bank:</strong> {orgBank}
                                        </div>
                                    )}
                                    <div>
                                        <strong>Account Name:</strong> {orgName}
                                    </div>
                                    {orgIban && (
                                        <div className="font-mono text-[11.5px]">
                                            <strong>IBAN:</strong> {orgIban}
                                        </div>
                                    )}
                                    {orgSwift && (
                                        <div className="font-mono text-[11.5px]">
                                            <strong>SWIFT:</strong> {orgSwift}
                                        </div>
                                    )}
                                </div>
                            )}
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {requestedLabel && (
                                    <span
                                        className="rounded px-2 py-0.5 text-[11px] font-semibold text-white"
                                        style={{ backgroundColor: accent }}
                                    >
                                        Preferred: {requestedLabel}
                                    </span>
                                )}
                                {(requestedPaymentMethods && requestedPaymentMethods.length > 0
                                    ? requestedPaymentMethods.map((m) =>
                                          formatRequestedPaymentMethodLabel(m),
                                      )
                                    : ['Visa / Mastercard', 'Stripe', 'Bank Transfer', 'PayPal']
                                ).map((m) => (
                                    <span
                                        key={m}
                                        className="rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#374151]"
                                    >
                                        {m}
                                    </span>
                                ))}
                            </div>
                            {paymentInstructions && (
                                <p className="whitespace-pre-line text-[11.5px] text-[#4B5563]">
                                    {paymentInstructions}
                                </p>
                            )}
                        </div>
                        {showQrCode && (
                            <div className="flex flex-col items-center gap-1 text-center">
                                <QrPlaceholderSvg value={paymentUrl || number} />
                                <span className="text-[10px] font-medium text-[#6B7280]">
                                    Scan to Pay Online
                                </span>
                            </div>
                        )}
                    </div>
                );

            case 'notes_terms':
                if (!notes && !termsConditions) return null;
                return (
                    <div
                        key={key}
                        className="grid grid-cols-1 gap-4 border-t border-[#E5E7EB] pt-4 text-[12px] text-[#4B5563] sm:grid-cols-2"
                    >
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
                );

            case 'signatures': {
                if (!showSignatures) return null;
                const renderSignatureMark = (
                    data: string | null | undefined,
                    altLabel: string,
                ) => {
                    if (!data) return null;
                    if (data.startsWith('typed:')) {
                        return (
                            <span className="truncate font-serif text-[18px] italic leading-none text-[#102D84]">
                                {data.replace(/^typed:/, '')}
                            </span>
                        );
                    }
                    if (data.startsWith('data:image/')) {
                        return (
                            <img
                                src={data}
                                alt={altLabel}
                                className="max-h-9 object-contain"
                            />
                        );
                    }
                    return null;
                };

                const prepSig = signatures?.prepared;
                const finSig = signatures?.finance;
                const custSig = signatures?.customer;

                return (
                    <div
                        key={key}
                        className="grid grid-cols-1 gap-6 border-t border-[#E5E7EB] pt-5 text-[11.5px] text-[#6B7280] sm:grid-cols-3"
                    >
                        <div>
                            <div className="flex min-h-10 items-end border-b border-[#D1D5DB] pb-1">
                                {renderSignatureMark(prepSig?.data, 'Prepared By signature')}
                            </div>
                            <div className="mt-1.5 font-semibold text-[#111827]">
                                Prepared By
                            </div>
                            <div>
                                {prepSig?.signedAt ? (
                                    <>
                                        {prepSig.name || salesOwner || orgName} ·{' '}
                                        {fmtDate(prepSig.signedAt)}
                                    </>
                                ) : (
                                    salesOwner || orgName
                                )}
                            </div>
                        </div>
                        <div>
                            <div className="flex min-h-10 items-end border-b border-[#D1D5DB] pb-1">
                                {renderSignatureMark(finSig?.data, 'Approved By signature')}
                            </div>
                            <div className="mt-1.5 font-semibold text-[#111827]">
                                Approved By
                            </div>
                            <div>
                                {finSig?.signedAt ? (
                                    <>
                                        {finSig.name || 'Finance & Operations'} ·{' '}
                                        {fmtDate(finSig.signedAt)}
                                    </>
                                ) : (
                                    <>Finance &amp; Operations</>
                                )}
                            </div>
                        </div>
                        <div>
                            <div className="flex min-h-10 items-end border-b border-[#D1D5DB] pb-1">
                                {renderSignatureMark(custSig?.data, 'Customer Acceptance signature')}
                            </div>
                            <div className="mt-1.5 font-semibold text-[#111827]">
                                Customer Acceptance
                            </div>
                            <div>
                                {custSig?.signedAt ? (
                                    <>
                                        {custSig.name ||
                                            clientContactName ||
                                            clientCompanyName ||
                                            'Authorized Signatory'}{' '}
                                        · {fmtDate(custSig.signedAt)}
                                    </>
                                ) : (
                                    <>
                                        {clientContactName ||
                                            clientCompanyName ||
                                            'Authorized Signatory'}{' '}
                                        · Date
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                );
            }
        }
    };

    const footerNote = studioConfig?.customFooterNote || theme?.footer_note;

    return (
        <div
            className={`crm-document relative mx-auto w-full bg-white text-[#1A1A1A] shadow-sm ring-1 ring-black/10 print:shadow-none print:ring-0 ${
                compact
                    ? 'rounded-xl'
                    : studioConfig?.pdfSettings.paperSize === 'a4_landscape'
                      ? 'max-w-[1040px] rounded-xl'
                      : 'max-w-[820px] rounded-xl'
            } overflow-hidden ${fontClass}`}
        >
            {watermark !== 'none' && (
                <div
                    className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center opacity-[0.06]"
                    aria-hidden="true"
                >
                    <span className="-rotate-24 text-[84px] font-black uppercase tracking-widest text-[#111827]">
                        {watermark}
                    </span>
                </div>
            )}

            {/* Top Accent Strip for split/modern styles */}
            {!isDarkHeader && headerStyle !== 'minimal' && (
                <div className="h-2 w-full" style={{ backgroundColor: accent }} />
            )}

            {/* Header */}
            <div
                className={`${compact ? 'px-6 py-5' : 'px-8 py-6 sm:px-10'} ${
                    isDarkHeader
                        ? 'text-white'
                        : headerStyle === 'bordered'
                          ? 'border-b-2 border-[#1A1A1A]'
                          : 'border-b border-[#E5E7EB]'
                }`}
                style={
                    isDarkHeader
                        ? {
                              backgroundColor:
                                  headerStyle === 'dark' ? '#0F172A' : accent,
                          }
                        : undefined
                }
            >
                <div className="flex flex-wrap items-start justify-between gap-6">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-3">
                            {showLogo && theme?.org_logo_url && (
                                <img
                                    src={theme.org_logo_url}
                                    alt={orgName}
                                    className="h-9 max-w-[140px] rounded bg-white/95 object-contain p-0.5"
                                />
                            )}
                            <div
                                className={`text-[18px] font-bold tracking-tight ${
                                    isDarkHeader ? 'text-white' : 'text-[#111827]'
                                }`}
                            >
                                {orgName}
                            </div>
                        </div>
                        <div
                            className={`flex flex-wrap gap-3 text-[11.5px] ${
                                isDarkHeader ? 'text-white/80' : 'text-[#6B7280]'
                            }`}
                        >
                            {showCompanyEmail && orgEmail && <span>{orgEmail}</span>}
                            {showCompanyWebsite && orgWebsite && <span>{orgWebsite}</span>}
                            {showCompanyVat && orgTrn && <span>TRN: {orgTrn}</span>}
                        </div>
                    </div>

                    <div className="text-right">
                        <div
                            className={`text-[24px] font-extrabold tracking-wider ${
                                isDarkHeader
                                    ? 'text-white'
                                    : headerStyle === 'minimal'
                                      ? 'font-semibold tracking-widest text-[#111827]'
                                      : ''
                            }`}
                            style={
                                !isDarkHeader && headerStyle !== 'minimal'
                                    ? { color: accent }
                                    : undefined
                            }
                        >
                            {docLabel}
                        </div>
                        <div
                            className={`mt-1 text-[14px] font-semibold ${
                                isDarkHeader ? 'text-white/95' : 'text-[#111827]'
                            }`}
                        >
                            {number}
                        </div>
                        <div className="mt-1.5">
                            <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                                    isDarkHeader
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
            <div className={compact ? 'space-y-5 px-6 py-5' : 'space-y-6 px-8 py-6 sm:px-10'}>
                {title && (
                    <div className="border-l-4 pl-3" style={{ borderColor: accent }}>
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                            Subject / Engagement
                        </div>
                        <div className="text-[15px] font-semibold text-[#111827]">{title}</div>
                    </div>
                )}

                {blockOrder.map((key) => renderBlock(key))}

                {footerNote && (
                    <div className="border-t border-[#E5E7EB] pt-3 text-center text-[11.5px] text-[#6B7280]">
                        {footerNote}
                    </div>
                )}
            </div>
        </div>
    );
}
