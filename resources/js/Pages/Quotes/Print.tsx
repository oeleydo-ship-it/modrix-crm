import React from 'react';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import DocumentA4Sheet from '@/Components/Invoicing/DocumentA4Sheet';
import type { Quote } from '@/types/invoicing';
import type { DocumentThemeConfig } from '@/types/setup';

interface QuotePrintProps {
    quote: Quote & {
        organization?: { name: string } | null;
    };
    documentTheme?: Partial<DocumentThemeConfig> | null;
}

export default function QuotePrint({ quote, documentTheme = null }: QuotePrintProps) {
    return (
        <>
            <Head title={`Print ${quote.number}`} />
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
                        href={`/quotes/${quote.id}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back to Quote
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
                    kind="quote"
                    number={quote.number}
                    status={quote.status}
                    title={quote.title}
                    issueDate={quote.issue_date}
                    dueOrValidDate={quote.valid_until}
                    currency={quote.currency}
                    poNumber={quote.po_number}
                    reference={quote.reference}
                    clientCompanyName={quote.company?.name}
                    clientContactName={quote.contact?.name}
                    clientContactEmail={quote.contact?.email}
                    lineItems={quote.line_items ?? []}
                    subtotal={quote.subtotal}
                    taxRate={quote.tax_rate}
                    taxTotal={quote.tax_total}
                    discount={quote.discount}
                    total={quote.total}
                    preferredPaymentMethod={quote.preferred_payment_method}
                    requestedPaymentMethods={quote.requested_payment_methods}
                    paymentGatewayName={quote.payment_gateway?.display_name}
                    paymentInstructions={quote.payment_instructions}
                    notes={quote.notes}
                    termsConditions={quote.terms_conditions}
                    theme={documentTheme}
                />
            </div>
        </>
    );
}
