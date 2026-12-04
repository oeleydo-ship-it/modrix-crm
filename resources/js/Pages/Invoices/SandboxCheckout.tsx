import React, { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import {
    CheckCircle2,
    CreditCard,
    FlaskConical,
    ShieldCheck,
    XCircle,
} from 'lucide-react';
import { formatMoney } from '@/Components/Invoicing/BillableHelpers';

interface SandboxCheckoutProps {
    invoice: {
        number: string;
        payment_token: string;
        currency: string;
        total: number | string;
        remaining_balance: number;
    };
    workspace: {
        name: string;
        logo_url?: string | null;
    };
    session: {
        session_reference: string;
        external_id: string | null;
        provider: string;
        gateway_name: string;
        amount: number | string;
        currency: string;
        status: string;
    };
}

export default function SandboxCheckout({
    invoice,
    workspace,
    session,
}: SandboxCheckoutProps) {
    const [processing, setProcessing] = useState(false);

    const submitAction = (action: 'approve' | 'cancel') => {
        setProcessing(true);
        router.post(
            `/pay/invoice/${invoice.payment_token}/sandbox-checkout/${session.session_reference}`,
            { action },
            { onFinish: () => setProcessing(false) },
        );
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7] px-4 py-10 text-[#1F2937]">
            <Head
                title={`Sandbox Checkout — ${invoice.number} (${session.gateway_name})`}
            />

            <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-md">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
                    <div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            <FlaskConical className="h-3 w-3" />
                            Sandbox Test Checkout
                        </span>
                        <h1 className="mt-2 text-[18px] font-semibold text-[#111827]">
                            {session.gateway_name}
                        </h1>
                        <p className="text-[12px] text-[#6B7280]">
                            Merchant: {workspace.name}
                        </p>
                    </div>
                    <CreditCard className="h-7 w-7 text-[#4F46E5]" />
                </div>

                <dl className="mt-4 space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-[13px]">
                    <div className="flex justify-between">
                        <dt className="text-[#6B7280]">Invoice</dt>
                        <dd className="font-semibold text-[#111827]">
                            {invoice.number}
                        </dd>
                    </div>
                    <div className="flex justify-between">
                        <dt className="text-[#6B7280]">Session Ref</dt>
                        <dd className="font-mono text-[12px] text-[#374151]">
                            {session.session_reference}
                        </dd>
                    </div>
                    <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-[15px] font-semibold text-[#111827]">
                        <dt>Amount to Charge</dt>
                        <dd className="tabular-nums">
                            {formatMoney(session.amount, session.currency)}
                        </dd>
                    </div>
                </dl>

                <div className="mt-5 space-y-2.5">
                    <button
                        type="button"
                        disabled={processing}
                        onClick={() => submitAction('approve')}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#008060] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#006E52] disabled:opacity-50"
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        {processing
                            ? 'Authorizing...'
                            : 'Authorize & Complete Payment'}
                    </button>

                    <button
                        type="button"
                        disabled={processing}
                        onClick={() => submitAction('cancel')}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2 text-[13px] font-medium text-[#374151] transition hover:bg-[#F9FAFB] disabled:opacity-50"
                    >
                        <XCircle className="h-4 w-4" />
                        Cancel & Return to Invoice
                    </button>
                </div>

                <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#6B7280]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Simulated gateway checkout — switch gateway mode to Live for real API charges.
                </p>
            </div>
        </div>
    );
}
