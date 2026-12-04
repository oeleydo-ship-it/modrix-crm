<?php

namespace App\Http\Controllers;

use App\Models\Invoice;
use App\Models\InvoicePaymentSession;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\WorkspacePaymentGateway;
use App\Services\BillingPdfService;
use App\Services\WorkspacePaymentGatewayService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as LaravelResponse;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;
use Throwable;

class InvoicePaymentController extends Controller
{
    public function __construct(
        private readonly WorkspacePaymentGatewayService $gatewayService,
    ) {}

    /**
     * Initiate a payment collection session from inside the CRM workspace.
     */
    public function collect(Request $request, Invoice $invoice): HttpResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $invoice->org_id !== $orgId, 404);

        $validated = $request->validate([
            'gateway_id' => ['required', 'integer'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'instant_sandbox' => ['nullable', 'boolean'],
            'customer_note' => ['nullable', 'string', 'max:500'],
        ]);

        $gateway = WorkspacePaymentGateway::query()
            ->where('org_id', $orgId)
            ->where('is_enabled', true)
            ->findOrFail((int) $validated['gateway_id']);

        try {
            $session = $this->gatewayService->createCheckoutSession(
                $invoice,
                $gateway,
                (float) $validated['amount'],
                url('/'),
                $validated['customer_note'] ?? null
            );

            if ($gateway->mode === 'sandbox' && ($validated['instant_sandbox'] ?? false)) {
                $payment = $this->gatewayService->captureSession($session);

                return redirect()->back()->with(
                    'success',
                    "Collected {$invoice->currency} ".number_format((float) $payment->amount, 2)." via {$gateway->display_name}."
                );
            }

            if ($gateway->provider === 'manual') {
                return redirect()->back()->with(
                    'success',
                    "Payment link and bank instructions ready for {$invoice->number}."
                );
            }

            if ($gateway->mode === 'live' && $request->header('X-Inertia')) {
                return Inertia::location((string) $session->checkout_url);
            }

            return redirect()->away((string) $session->checkout_url);
        } catch (Throwable $e) {
            return redirect()->back()->with('error', $e->getMessage());
        }
    }

    public function regenerateToken(Invoice $invoice): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $invoice->org_id !== $orgId, 404);

        $invoice->forceFill(['payment_token' => Str::random(32)])->save();

        return redirect()->back()->with('success', "Regenerated payment link for {$invoice->number}.");
    }

    /**
     * Public white-labeled invoice payment page.
     */
    public function publicShow(Request $request, string $token): Response
    {
        $invoice = $this->findInvoiceByTokenOrFail($token);
        $org = Organization::query()->findOrFail($invoice->org_id);

        $gateways = WorkspacePaymentGateway::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('is_enabled', true)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->get()
            ->map(fn (WorkspacePaymentGateway $gw) => $gw->toPublicCheckoutArray())
            ->values();

        $activeSession = null;
        if ($sessionRef = $request->query('session')) {
            $activeSession = InvoicePaymentSession::withoutGlobalScopes()
                ->where('invoice_id', $invoice->id)
                ->where('session_reference', (string) $sessionRef)
                ->first();
        }

        return Inertia::render('Invoices/PublicPay', [
            'invoice' => [
                'id' => $invoice->id,
                'number' => $invoice->number,
                'title' => $invoice->title,
                'payment_token' => $invoice->payment_token,
                'status' => $invoice->status,
                'issue_date' => $invoice->issue_date?->toDateString(),
                'due_date' => $invoice->due_date?->toDateString(),
                'paid_at' => $invoice->paid_at?->toIso8601String(),
                'currency' => $invoice->currency,
                'subtotal' => $invoice->subtotal,
                'tax_rate' => $invoice->tax_rate,
                'tax_total' => $invoice->tax_total,
                'discount' => $invoice->discount,
                'total' => $invoice->total,
                'amount_paid' => $invoice->amount_paid,
                'remaining_balance' => $invoice->remainingBalance(),
                'notes' => $invoice->notes,
                'preferred_payment_method' => $invoice->preferred_payment_method,
                'requested_payment_methods' => $invoice->requested_payment_methods,
                'payment_instructions' => $invoice->payment_instructions,
                'terms_conditions' => $invoice->terms_conditions,
                'po_number' => $invoice->po_number,
                'reference' => $invoice->reference,
                'payment_gateway_id' => $invoice->payment_gateway_id,
                'company' => $invoice->company ? ['id' => $invoice->company->id, 'name' => $invoice->company->name] : null,
                'contact' => $invoice->contact ? ['id' => $invoice->contact->id, 'name' => $invoice->contact->name, 'email' => $invoice->contact->email] : null,
                'line_items' => $invoice->lineItems,
                'payments' => $invoice->payments->map(fn ($p) => [
                    'id' => $p->id,
                    'amount' => $p->amount,
                    'method' => $p->method,
                    'provider' => $p->provider,
                    'gateway' => $p->gateway ? [
                        'id' => $p->gateway->id,
                        'display_name' => $p->gateway->display_name,
                        'provider' => $p->gateway->provider,
                    ] : null,
                    'paid_at' => $p->paid_at?->toIso8601String(),
                    'reference' => $p->reference,
                    'receipt_number' => $p->receipt_number,
                    'receipt_sent_at' => $p->receipt_sent_at?->toIso8601String(),
                ]),
            ],
            'workspace' => [
                'name' => $org->name,
                'logo_url' => $org->resolvedLogoUrl(),
            ],
            'gateways' => $gateways,
            'cancelled' => $request->boolean('cancelled'),
            'activeSession' => $activeSession ? [
                'session_reference' => $activeSession->session_reference,
                'provider' => $activeSession->provider,
                'amount' => $activeSession->amount,
                'currency' => $activeSession->currency,
                'status' => $activeSession->status,
                'instructions' => $activeSession->metadata['instructions'] ?? null,
            ] : null,
            'documentTheme' => $org->documentTemplateConfig(),
        ]);
    }

    /**
     * Customer selects a connected gateway on the public invoice page and starts checkout.
     */
    public function publicCheckout(Request $request, string $token): HttpResponse
    {
        $invoice = $this->findInvoiceByTokenOrFail($token);

        if ($invoice->status === 'void' || $invoice->remainingBalance() <= 0) {
            return redirect("/pay/invoice/{$token}")->with('error', 'This invoice is already paid or void.');
        }

        $validated = $request->validate([
            'gateway_id' => ['required', 'integer'],
            'amount' => ['nullable', 'numeric', 'min:0.01'],
            'customer_note' => ['nullable', 'string', 'max:500'],
        ]);

        $gateway = WorkspacePaymentGateway::withoutGlobalScopes()
            ->where('org_id', $invoice->org_id)
            ->where('is_enabled', true)
            ->findOrFail((int) $validated['gateway_id']);

        $amount = isset($validated['amount'])
            ? (float) $validated['amount']
            : $invoice->remainingBalance();

        try {
            $session = $this->gatewayService->createCheckoutSession(
                $invoice,
                $gateway,
                $amount,
                url('/'),
                $validated['customer_note'] ?? null
            );

            if ($gateway->mode === 'live' && $gateway->provider !== 'manual' && $request->header('X-Inertia')) {
                return Inertia::location((string) $session->checkout_url);
            }

            return redirect()->away((string) $session->checkout_url);
        } catch (Throwable $e) {
            return redirect("/pay/invoice/{$token}")->with('error', $e->getMessage());
        }
    }

    public function sandboxCheckoutPage(string $token, string $sessionReference): Response
    {
        $invoice = $this->findInvoiceByTokenOrFail($token);
        $org = Organization::query()->findOrFail($invoice->org_id);

        $session = InvoicePaymentSession::withoutGlobalScopes()
            ->where('invoice_id', $invoice->id)
            ->where('session_reference', $sessionReference)
            ->with('gateway')
            ->firstOrFail();

        return Inertia::render('Invoices/SandboxCheckout', [
            'invoice' => [
                'number' => $invoice->number,
                'payment_token' => $invoice->payment_token,
                'currency' => $invoice->currency,
                'total' => $invoice->total,
                'remaining_balance' => $invoice->remainingBalance(),
            ],
            'workspace' => [
                'name' => $org->name,
                'logo_url' => $org->resolvedLogoUrl(),
            ],
            'session' => [
                'session_reference' => $session->session_reference,
                'external_id' => $session->external_id,
                'provider' => $session->provider,
                'gateway_name' => $session->gateway?->display_name ?? ucfirst($session->provider),
                'amount' => $session->amount,
                'currency' => $session->currency,
                'status' => $session->status,
            ],
        ]);
    }

    public function sandboxComplete(Request $request, string $token, string $sessionReference): RedirectResponse
    {
        $invoice = $this->findInvoiceByTokenOrFail($token);

        $session = InvoicePaymentSession::withoutGlobalScopes()
            ->where('invoice_id', $invoice->id)
            ->where('session_reference', $sessionReference)
            ->firstOrFail();

        $action = (string) $request->input('action', 'approve');

        if ($action === 'cancel') {
            $session->update(['status' => InvoicePaymentSession::STATUS_CANCELLED]);

            return redirect("/pay/invoice/{$token}?cancelled=1&session={$sessionReference}")
                ->with('error', 'Sandbox payment was cancelled.');
        }

        try {
            $payment = $this->gatewayService->captureSession($session);

            return redirect("/pay/invoice/{$token}")
                ->with('success', "Payment of {$invoice->currency} ".number_format((float) $payment->amount, 2)." confirmed for {$invoice->number}.");
        } catch (Throwable $e) {
            return redirect("/pay/invoice/{$token}")->with('error', $e->getMessage());
        }
    }

    public function publicCallback(Request $request, string $token): RedirectResponse
    {
        $invoice = $this->findInvoiceByTokenOrFail($token);
        $sessionRef = (string) $request->query('session', '');

        $session = InvoicePaymentSession::withoutGlobalScopes()
            ->where('invoice_id', $invoice->id)
            ->where('session_reference', $sessionRef)
            ->firstOrFail();

        $externalId = $request->query('external_id')
            ?? $request->query('token') // PayPal returns ?token=ORDER_ID
            ?? $request->query('razorpay_payment_link_id')
            ?? null;

        try {
            $payment = $this->gatewayService->captureSession(
                $session,
                is_string($externalId) && $externalId !== '' ? $externalId : null
            );

            return redirect("/pay/invoice/{$token}")
                ->with('success', "Payment of {$invoice->currency} ".number_format((float) $payment->amount, 2)." received for {$invoice->number}.");
        } catch (Throwable $e) {
            return redirect("/pay/invoice/{$token}")->with('error', $e->getMessage());
        }
    }

    public function webhook(Request $request, int $gatewayId): JsonResponse
    {
        $gateway = WorkspacePaymentGateway::withoutGlobalScopes()->find($gatewayId);
        if (! $gateway) {
            return response()->json(['error' => 'Gateway not found'], 404);
        }

        $signature = $request->header('Stripe-Signature')
            ?? $request->header('X-Razorpay-Signature')
            ?? $request->header('Paddle-Signature')
            ?? $request->header('X-Gateway-Signature');

        try {
            $payment = $this->gatewayService->handleWebhook(
                $gateway,
                $request->all(),
                $request->getContent(),
                is_string($signature) ? $signature : null
            );

            return response()->json([
                'received' => true,
                'settled_payment_id' => $payment?->id,
            ]);
        } catch (Throwable $e) {
            return response()->json(['error' => $e->getMessage()], 400);
        }
    }

    public function publicReceipt(string $token, ?int $payment = null): Response
    {
        $invoice = $this->findInvoiceByTokenOrFail($token);
        $org = Organization::query()->findOrFail($invoice->org_id);
        $paymentModel = $this->resolveCompletedPaymentForInvoice($invoice, $payment);

        $paymentModel->ensureReceiptNumber();
        $paymentModel->loadMissing('gateway:id,display_name,provider');

        return Inertia::render('Invoices/PublicReceipt', [
            'invoice' => [
                'id' => $invoice->id,
                'number' => $invoice->number,
                'title' => $invoice->title,
                'payment_token' => $invoice->payment_token,
                'status' => $invoice->status,
                'issue_date' => $invoice->issue_date?->toDateString(),
                'due_date' => $invoice->due_date?->toDateString(),
                'paid_at' => $invoice->paid_at?->toIso8601String(),
                'currency' => $invoice->currency,
                'subtotal' => $invoice->subtotal,
                'tax_rate' => $invoice->tax_rate,
                'tax_total' => $invoice->tax_total,
                'discount' => $invoice->discount,
                'total' => $invoice->total,
                'amount_paid' => $invoice->amount_paid,
                'remaining_balance' => $invoice->remainingBalance(),
                'company' => $invoice->company ? ['id' => $invoice->company->id, 'name' => $invoice->company->name] : null,
                'contact' => $invoice->contact ? ['id' => $invoice->contact->id, 'name' => $invoice->contact->name, 'email' => $invoice->contact->email] : null,
                'line_items' => $invoice->lineItems,
            ],
            'payment' => [
                'id' => $paymentModel->id,
                'receipt_number' => $paymentModel->receipt_number,
                'amount' => $paymentModel->amount,
                'method' => $paymentModel->method,
                'provider' => $paymentModel->provider,
                'gateway_name' => $paymentModel->gateway?->display_name,
                'reference' => $paymentModel->reference,
                'paid_at' => $paymentModel->paid_at?->toIso8601String(),
                'status' => $paymentModel->status,
            ],
            'workspace' => [
                'name' => $org->name,
                'logo_url' => $org->resolvedLogoUrl(),
            ],
        ]);
    }

    public function publicReceiptPdf(string $token, BillingPdfService $pdf, ?int $payment = null): LaravelResponse
    {
        $invoice = $this->findInvoiceByTokenOrFail($token);
        $org = Organization::query()->findOrFail($invoice->org_id);
        $paymentModel = $this->resolveCompletedPaymentForInvoice($invoice, $payment);

        $binary = $pdf->renderPaymentReceiptPdf($paymentModel, $org->name);
        $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', $paymentModel->ensureReceiptNumber()).'.pdf';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    private function resolveCompletedPaymentForInvoice(Invoice $invoice, ?int $paymentId): Payment
    {
        $query = $invoice->payments()->where('status', 'completed');
        if ($paymentId !== null) {
            $query->where('id', $paymentId);
        }

        $payment = $query->first();
        abort_if(! $payment, 404);

        return $payment;
    }

    private function findInvoiceByTokenOrFail(string $token): Invoice
    {
        return Invoice::withoutGlobalScopes()
            ->where('payment_token', $token)
            ->with(['company:id,name', 'contact:id,name,email', 'lineItems', 'payments.gateway:id,display_name,provider'])
            ->firstOrFail();
    }
}
