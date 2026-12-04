import React from 'react';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import DocumentA4Sheet from '@/Components/Invoicing/DocumentA4Sheet';
import type { Invoice } from '@/types/invoicing';
import type { DocumentThemeConfig } from '@/types/setup';

interface InvoicePrintProps {
    invoice: Invoice;
    documentTheme?: Partial<DocumentThemeConfig> | null;
}

export default function InvoicePrint({ invoice, documentTheme = null }: InvoicePrintProps) {
    const balanceDue = Math.max(
        0,
        Number(invoice.total || 0) - Number(invoice.amount_paid || 0),
    );

    return (
        <>
            <Head title={`Print ${invoice.number}`} />
            <style>{`
                @media print {
                    body {
                        background: #ffffff !important;
                        color: #0f172a !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                }
            `}</style>

            <div className="min-h-screen bg-[var(--crm-canvas)] px-4 py-8 text-slate-900 print:bg-white print:p-0">
                <div className="no-print mx-auto mb-6 flex max-w-[820px] items-center justify-between">
                    <Link
                        href={`/invoices/${invoice.id}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back to Invoice
                    </Link>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Printer className="h-3.5 w-3.5" />
                        Print / Save PDF
                    </button>
                </div>

                <DocumentA4Sheet
                    kind="invoice"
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
                    lineItems={invoice.line_items ?? []}
                    subtotal={invoice.subtotal}
                    taxRate={invoice.tax_rate}
                    taxTotal={invoice.tax_total}
                    discount={invoice.discount}
                    total={invoice.total}
                    amountPaid={invoice.amount_paid}
                    balanceDue={balanceDue}
                    preferredPaymentMethod={invoice.preferred_payment_method}
                    requestedPaymentMethods={invoice.requested_payment_methods}
                    paymentGatewayName={invoice.payment_gateway?.display_name}
                    paymentInstructions={invoice.payment_instructions}
                    notes={invoice.notes}
                    termsConditions={invoice.terms_conditions}
                    theme={documentTheme}
                />
            </div>
        </>
    );
}
