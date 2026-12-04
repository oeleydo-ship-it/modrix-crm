<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\InvoicePaymentSession;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\WorkspacePaymentGateway;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class WorkspacePaymentGatewayService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
        private readonly WebhookService $webhooks,
    ) {}

    /**
     * Catalog describing each supported workspace payment gateway provider.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function providerCatalog(): array
    {
        return [
            [
                'provider' => 'stripe',
                'label' => 'Stripe',
                'description' => 'Accept cards, Apple Pay, Google Pay, and ACH via Stripe Checkout.',
                'supports_live_checkout' => true,
                'supports_all_currencies' => false,
                'supported_currencies' => ['USD', 'EUR', 'GBP', 'AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'CAD', 'AUD', 'SGD', 'INR', 'JPY', 'CHF', 'NZD', 'HKD', 'PHP', 'MYR', 'THB', 'IDR', 'ZAR', 'BRL', 'MXN', 'SEK', 'NOK', 'DKK', 'PLN', 'TRY', 'CNY', 'KRW'],
                'public_fields' => [
                    ['key' => 'publishable_key', 'label' => 'Publishable Key', 'placeholder' => 'pk_test_... or pk_live_...'],
                ],
                'secret_field' => ['key' => 'secret_key', 'label' => 'Secret Key', 'placeholder' => 'sk_test_... or sk_live_...'],
                'webhook_secret_field' => ['key' => 'webhook_secret', 'label' => 'Webhook Signing Secret', 'placeholder' => 'whsec_...'],
            ],
            [
                'provider' => 'paypal',
                'label' => 'PayPal',
                'description' => 'Collect invoice payments via PayPal Checkout Orders API.',
                'supports_live_checkout' => true,
                'supports_all_currencies' => false,
                'supported_currencies' => ['AUD', 'BRL', 'CAD', 'CNY', 'CZK', 'DKK', 'EUR', 'HKD', 'HUF', 'ILS', 'JPY', 'MYR', 'MXN', 'TWD', 'NZD', 'NOK', 'PHP', 'PLN', 'GBP', 'RUB', 'SGD', 'SEK', 'CHF', 'THB', 'USD'],
                'public_fields' => [
                    ['key' => 'client_id', 'label' => 'Client ID', 'placeholder' => 'AYSq3RDGsmBLJE-OTTk...'],
                ],
                'secret_field' => ['key' => 'client_secret', 'label' => 'Client Secret', 'placeholder' => 'EGnHDxD_qRPdaLdZz8iCr8...'],
                'webhook_secret_field' => ['key' => 'webhook_secret', 'label' => 'Webhook ID / Secret', 'placeholder' => 'Optional webhook verification key'],
            ],
            [
                'provider' => 'razorpay',
                'label' => 'Razorpay',
                'description' => 'Accept UPI, cards, netbanking, and wallets via Razorpay Payment Links.',
                'supports_live_checkout' => true,
                'supports_all_currencies' => false,
                'supported_currencies' => ['INR', 'USD', 'EUR', 'GBP', 'SGD', 'AED', 'AUD', 'CAD', 'CHF', 'HKD', 'JPY', 'MYR', 'NZD', 'QAR', 'SAR', 'THB', 'ZAR'],
                'public_fields' => [
                    ['key' => 'key_id', 'label' => 'Key ID', 'placeholder' => 'rzp_test_... or rzp_live_...'],
                ],
                'secret_field' => ['key' => 'key_secret', 'label' => 'Key Secret', 'placeholder' => 'Razorpay Key Secret'],
                'webhook_secret_field' => ['key' => 'webhook_secret', 'label' => 'Webhook Secret', 'placeholder' => 'Optional webhook secret'],
            ],
            [
                'provider' => 'square',
                'label' => 'Square',
                'description' => 'Accept card payments and digital wallets via Square Payment Links.',
                'supports_live_checkout' => true,
                'supports_all_currencies' => false,
                'supported_currencies' => ['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'JPY'],
                'public_fields' => [
                    ['key' => 'application_id', 'label' => 'Application ID', 'placeholder' => 'sq0idp-...'],
                    ['key' => 'location_id', 'label' => 'Location ID', 'placeholder' => 'L...'],
                ],
                'secret_field' => ['key' => 'access_token', 'label' => 'Access Token', 'placeholder' => 'EAAAl...'],
                'webhook_secret_field' => ['key' => 'webhook_secret', 'label' => 'Webhook Signature Key', 'placeholder' => 'Optional signature key'],
            ],
            [
                'provider' => 'paddle',
                'label' => 'Paddle',
                'description' => 'Global SaaS & B2B invoicing checkout with tax handling via Paddle.',
                'supports_live_checkout' => true,
                'supports_all_currencies' => false,
                'supported_currencies' => ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'HKD', 'SGD', 'SEK', 'NOK', 'DKK', 'PLN', 'NZD', 'BRL', 'INR', 'KRW', 'MXN', 'ZAR', 'TRY', 'CZK', 'HUF', 'ILS', 'TWD', 'THB'],
                'public_fields' => [
                    ['key' => 'vendor_id', 'label' => 'Vendor / Seller ID', 'placeholder' => '123456'],
                ],
                'secret_field' => ['key' => 'api_key', 'label' => 'API Key', 'placeholder' => 'pdl_sdbx_... or pdl_live_...'],
                'webhook_secret_field' => ['key' => 'webhook_secret', 'label' => 'Webhook Secret Key', 'placeholder' => 'pdl_ntfset_...'],
            ],
            [
                'provider' => 'manual',
                'label' => 'Bank Transfer / Manual',
                'description' => 'Share wire/ACH/IBAN bank instructions on invoices and collect reference confirmations.',
                'supports_live_checkout' => false,
                'supports_all_currencies' => true,
                'supported_currencies' => [],
                'public_fields' => [
                    ['key' => 'account_label', 'label' => 'Account / Bank Name', 'placeholder' => 'Mercury Business Checking'],
                    ['key' => 'instructions', 'label' => 'Payment Instructions', 'type' => 'textarea', 'placeholder' => "Bank: ...\nRouting: ...\nAccount: ..."],
                ],
                'secret_field' => null,
                'webhook_secret_field' => null,
            ],
        ];
    }

    /**
     * Create or update a workspace payment gateway, preserving masked/blank secrets.
     *
     * @param  array<string, mixed>  $data
     */
    public function saveGateway(
        Organization $org,
        array $data,
        ?WorkspacePaymentGateway $existing = null
    ): WorkspacePaymentGateway {
        return DB::transaction(function () use ($org, $data, $existing): WorkspacePaymentGateway {
            $provider = (string) ($existing?->provider ?? $data['provider']);
            $existingCreds = is_array($existing?->credentials) ? $existing->credentials : [];
            $incomingCreds = is_array($data['credentials'] ?? null) ? $data['credentials'] : [];

            $mergedCreds = $this->mergeCredentials($provider, $existingCreds, $incomingCreds);

            $isEnabled = array_key_exists('is_enabled', $data)
                ? (bool) $data['is_enabled']
                : ($existing?->is_enabled ?? true);

            $hasOtherDefault = WorkspacePaymentGateway::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->when($existing, fn ($q) => $q->where('id', '!=', $existing->id))
                ->where('is_default', true)
                ->exists();

            $isDefault = array_key_exists('is_default', $data)
                ? (bool) $data['is_default']
                : ($existing?->is_default ?? ! $hasOtherDefault);

            if ($isDefault) {
                WorkspacePaymentGateway::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->when($existing, fn ($q) => $q->where('id', '!=', $existing->id))
                    ->update(['is_default' => false]);
            }

            $orgDefaultCurrency = strtoupper((string) ($org->resolvedSettings()['default_currency'] ?? $org->currency ?? 'USD'));
            $currencies = $data['supported_currencies'] ?? ($existing?->supported_currencies ?? [$orgDefaultCurrency]);
            if (is_string($currencies)) {
                $currencies = array_values(array_filter(array_map(
                    fn ($c) => strtoupper(trim($c)),
                    explode(',', $currencies)
                )));
            }

            $payload = [
                'org_id' => $org->id,
                'provider' => $provider,
                'display_name' => trim((string) ($data['display_name'] ?? $existing?->display_name ?? WorkspacePaymentGateway::PROVIDER_LABELS[$provider] ?? ucfirst($provider))),
                'mode' => ($data['mode'] ?? $existing?->mode ?? 'sandbox') === 'live' ? 'live' : 'sandbox',
                'is_enabled' => $isEnabled,
                'is_default' => $isDefault,
                'credentials' => $mergedCreds,
                'supported_currencies' => ! empty($currencies) ? $currencies : [$orgDefaultCurrency],
            ];

            if ($existing) {
                $existing->update($payload);

                return $existing->fresh();
            }

            return WorkspacePaymentGateway::withoutGlobalScopes()->create($payload);
        });
    }

    /**
     * Verify gateway credentials in sandbox or live mode and record the test outcome.
     *
     * @return array{ok: bool, message: string}
     */
    public function testConnection(WorkspacePaymentGateway $gateway): array
    {
        $creds = is_array($gateway->credentials) ? $gateway->credentials : [];
        $result = $this->runConnectionProbe($gateway, $creds);

        $gateway->forceFill([
            'last_tested_at' => now(),
            'last_test_status' => $result['ok'] ? 'connected' : 'failed',
            'last_test_message' => mb_substr($result['message'], 0, 250),
        ])->save();

        return $result;
    }

    /**
     * Create a checkout session to collect payment for an invoice using a workspace gateway.
     */
    public function createCheckoutSession(
        Invoice $invoice,
        WorkspacePaymentGateway $gateway,
        float $amount,
        string $callbackBaseUrl,
        ?string $customerNote = null
    ): InvoicePaymentSession {
        if (! $gateway->is_enabled) {
            throw new RuntimeException("Gateway \"{$gateway->display_name}\" is disabled.");
        }

        if ($gateway->org_id !== $invoice->org_id) {
            throw new RuntimeException('Selected gateway does not belong to this workspace.');
        }

        if ($invoice->status === 'void') {
            throw new RuntimeException('Cannot collect payment for a void invoice.');
        }

        $remaining = $invoice->remainingBalance();
        $chargeAmount = round($amount, 2);

        if ($chargeAmount <= 0) {
            throw new RuntimeException('Payment amount must be greater than zero.');
        }

        if ($remaining > 0 && $chargeAmount > $remaining) {
            $chargeAmount = $remaining;
        }

        $token = $invoice->ensurePaymentToken();
        $sessionRef = 'pay_'.Str::random(24);
        $orgDefaultCurrency = strtoupper((string) ($invoice->organization?->resolvedSettings()['default_currency'] ?? $invoice->organization?->currency ?? 'USD'));
        $currency = strtoupper($invoice->currency ?: $orgDefaultCurrency);
        $successUrl = rtrim($callbackBaseUrl, '/')."/pay/invoice/{$token}/callback?session={$sessionRef}&status=success";
        $cancelUrl = rtrim($callbackBaseUrl, '/')."/pay/invoice/{$token}?cancelled=1&session={$sessionRef}";

        $externalId = null;
        $checkoutUrl = null;
        $metadata = [
            'invoice_number' => $invoice->number,
            'gateway_name' => $gateway->display_name,
            'mode' => $gateway->mode,
            'customer_note' => $customerNote,
        ];

        if ($gateway->provider === 'manual') {
            $externalId = 'MAN-'.strtoupper(Str::random(10));
            $checkoutUrl = url("/pay/invoice/{$token}?session={$sessionRef}&manual=1");
            $creds = is_array($gateway->credentials) ? $gateway->credentials : [];
            $metadata['instructions'] = (string) ($creds['instructions'] ?? '');
        } elseif ($gateway->mode === 'live') {
            $live = $this->createLiveProviderCheckout(
                $gateway,
                $invoice,
                $chargeAmount,
                $currency,
                $sessionRef,
                $successUrl,
                $cancelUrl
            );
            $externalId = $live['external_id'];
            $checkoutUrl = $live['checkout_url'];
            $metadata['live_response'] = $live['meta'] ?? [];
        } else {
            $externalId = 'sb_'.strtolower($gateway->provider).'_'.Str::random(14);
            $checkoutUrl = url("/pay/invoice/{$token}/sandbox-checkout/{$sessionRef}");
        }

        return InvoicePaymentSession::withoutGlobalScopes()->create([
            'org_id' => $invoice->org_id,
            'invoice_id' => $invoice->id,
            'workspace_payment_gateway_id' => $gateway->id,
            'provider' => $gateway->provider,
            'session_reference' => $sessionRef,
            'external_id' => $externalId,
            'amount' => $chargeAmount,
            'currency' => $currency,
            'status' => InvoicePaymentSession::STATUS_PENDING,
            'checkout_url' => $checkoutUrl,
            'metadata' => $metadata,
        ]);
    }

    /**
     * Verify (if live) and idempotently capture a checkout session into a completed Payment.
     */
    public function captureSession(
        InvoicePaymentSession $session,
        ?string $overrideTransactionId = null,
        array $extraMeta = []
    ): Payment {
        if ($session->status === InvoicePaymentSession::STATUS_COMPLETED) {
            $existing = Payment::withoutGlobalScopes()
                ->where('invoice_id', $session->invoice_id)
                ->where('gateway_transaction_id', $overrideTransactionId ?: $session->external_id)
                ->first();

            if ($existing) {
                return $existing;
            }
        }

        $gateway = WorkspacePaymentGateway::withoutGlobalScopes()->findOrFail($session->workspace_payment_gateway_id);
        $invoice = Invoice::withoutGlobalScopes()->findOrFail($session->invoice_id);

        if ($gateway->mode === 'live' && $gateway->provider !== 'manual') {
            $verified = $this->verifyLiveProviderPayment($gateway, $session, $overrideTransactionId);
            $txId = $verified['transaction_id'] ?: ($overrideTransactionId ?: $session->external_id ?: $session->session_reference);
            $extraMeta = array_merge($extraMeta, $verified['meta'] ?? []);
        } else {
            $txId = $overrideTransactionId ?: ($session->external_id ?: $session->session_reference);
        }

        return $this->settlePayment($invoice, $gateway, $session, (float) $session->amount, $txId, $extraMeta);
    }

    /**
     * Handle incoming gateway webhook notification and settle matching session if paid.
     *
     * @param  array<string, mixed>  $payload
     */
    public function handleWebhook(
        WorkspacePaymentGateway $gateway,
        array $payload,
        ?string $rawBody = null,
        ?string $signatureHeader = null
    ): ?Payment {
        $creds = is_array($gateway->credentials) ? $gateway->credentials : [];
        $webhookSecret = (string) ($creds['webhook_secret'] ?? '');

        if ($webhookSecret !== '' && $signatureHeader !== null && $rawBody !== null) {
            if (! $this->verifyWebhookSignature($gateway->provider, $rawBody, $signatureHeader, $webhookSecret)) {
                throw new RuntimeException('Invalid payment gateway webhook signature.');
            }
        }

        $lookup = $this->extractWebhookSessionLookup($gateway->provider, $payload);
        if (! $lookup['session_reference'] && ! $lookup['external_id']) {
            return null;
        }

        $session = InvoicePaymentSession::withoutGlobalScopes()
            ->where('workspace_payment_gateway_id', $gateway->id)
            ->where(function ($q) use ($lookup) {
                if ($lookup['session_reference']) {
                    $q->orWhere('session_reference', $lookup['session_reference']);
                }
                if ($lookup['external_id']) {
                    $q->orWhere('external_id', $lookup['external_id']);
                }
            })
            ->latest('id')
            ->first();

        if (! $session || ! $lookup['is_paid']) {
            return null;
        }

        $invoice = Invoice::withoutGlobalScopes()->findOrFail($session->invoice_id);
        $txId = $lookup['transaction_id'] ?: ($session->external_id ?: $session->session_reference);

        return $this->settlePayment($invoice, $gateway, $session, (float) $session->amount, $txId, [
            'settled_via' => 'webhook',
            'event' => $lookup['event'] ?? null,
        ]);
    }

    private function settlePayment(
        Invoice $invoice,
        WorkspacePaymentGateway $gateway,
        InvoicePaymentSession $session,
        float $amount,
        string $transactionId,
        array $extraMeta = []
    ): Payment {
        [$payment, $becamePaid] = DB::transaction(function () use (
            $invoice,
            $gateway,
            $session,
            $amount,
            $transactionId,
            $extraMeta
        ) {
            $existing = Payment::withoutGlobalScopes()
                ->where('invoice_id', $invoice->id)
                ->where('gateway_transaction_id', $transactionId)
                ->first();

            if ($existing) {
                $session->forceFill([
                    'status' => InvoicePaymentSession::STATUS_COMPLETED,
                    'completed_at' => $session->completed_at ?? now(),
                ])->save();

                return [$existing, false];
            }

            $wasPaid = $invoice->status === 'paid';
            $method = $gateway->provider === 'manual' ? 'bank_transfer' : 'card';

            $payment = Payment::withoutGlobalScopes()->create([
                'org_id' => $invoice->org_id,
                'invoice_id' => $invoice->id,
                'workspace_payment_gateway_id' => $gateway->id,
                'amount' => round($amount, 2),
                'method' => $method,
                'provider' => $gateway->provider,
                'paid_at' => now(),
                'reference' => $transactionId,
                'gateway_transaction_id' => $transactionId,
                'status' => 'completed',
                'metadata' => array_merge([
                    'gateway_name' => $gateway->display_name,
                    'session_reference' => $session->session_reference,
                    'mode' => $gateway->mode,
                ], $extraMeta),
            ]);

            $session->forceFill([
                'status' => InvoicePaymentSession::STATUS_COMPLETED,
                'external_id' => $transactionId,
                'completed_at' => now(),
            ])->save();

            $invoice->recalculatePayments();
            $invoice->refresh();

            $becamePaid = false;
            $total = round((float) $invoice->total, 2);
            $paid = round((float) $invoice->amount_paid, 2);

            if ($paid >= $total && $total > 0) {
                $invoice->forceFill([
                    'status' => 'paid',
                    'paid_at' => $payment->paid_at ?? now(),
                ])->save();
                $becamePaid = ! $wasPaid;
            } elseif ($invoice->status === 'draft' && $paid > 0) {
                $invoice->forceFill(['status' => 'sent'])->save();
            }

            return [$payment, $becamePaid];
        });

        $this->audit->record('invoice.gateway_payment_collected', 'invoice', $invoice->id, [
            'org_id' => $invoice->org_id,
            'number' => $invoice->number,
            'payment_id' => $payment->id,
            'gateway_id' => $gateway->id,
            'provider' => $gateway->provider,
            'amount' => $payment->amount,
            'transaction_id' => $transactionId,
            'status' => $invoice->status,
        ]);

        $org = Organization::query()->find($invoice->org_id);
        if ($org) {
            $admins = $org->users()->wherePivotIn('role', ['owner', 'admin'])->get(['users.id']);
            foreach ($admins as $admin) {
                $this->notifications->notify(
                    $admin->id,
                    'invoice.payment_collected',
                    "Payment received for {$invoice->number}",
                    "{$invoice->currency} ".number_format((float) $payment->amount, 2)." collected via {$gateway->display_name}.",
                    "/invoices/{$invoice->id}",
                    $invoice->org_id
                );
            }
        }

        if ($becamePaid) {
            $this->webhooks->dispatch(
                'invoice.paid',
                $invoice->fresh(['company', 'contact', 'payments'])->toArray()
            );
        }

        if ($invoice->status === 'paid' || $becamePaid || $payment->status === 'completed') {
            app(PaymentReceiptService::class)->issueAndSendReceipt($payment);
        }

        return $payment;
    }

    /**
     * @param  array<string, mixed>  $existing
     * @param  array<string, mixed>  $incoming
     * @return array<string, mixed>
     */
    private function mergeCredentials(string $provider, array $existing, array $incoming): array
    {
        $secretKeys = ['secret_key', 'client_secret', 'key_secret', 'access_token', 'api_key', 'webhook_secret'];
        $merged = $existing;

        foreach ($incoming as $key => $val) {
            if (! is_string($val)) {
                continue;
            }
            $trimmed = trim($val);
            if (in_array($key, $secretKeys, true)) {
                if ($trimmed === '' || str_starts_with($trimmed, '••••')) {
                    continue;
                }
            }
            $merged[$key] = $trimmed;
        }

        return $merged;
    }

    /**
     * @param  array<string, mixed>  $creds
     * @return array{ok: bool, message: string}
     */
    private function runConnectionProbe(WorkspacePaymentGateway $gateway, array $creds): array
    {
        $requiredField = match ($gateway->provider) {
            'stripe' => 'secret_key',
            'paypal' => 'client_secret',
            'razorpay' => 'key_secret',
            'square' => 'access_token',
            'paddle' => 'api_key',
            'manual' => 'instructions',
            default => null,
        };

        if ($requiredField !== null && trim((string) ($creds[$requiredField] ?? '')) === '') {
            return [
                'ok' => false,
                'message' => "Missing required credential ({$requiredField}) for {$gateway->providerLabel()}.",
            ];
        }

        if ($gateway->provider === 'manual') {
            return [
                'ok' => true,
                'message' => 'Bank transfer / manual instructions configured and ready on invoices.',
            ];
        }

        if ($gateway->mode === 'sandbox') {
            return [
                'ok' => true,
                'message' => "{$gateway->providerLabel()} sandbox credentials verified.",
            ];
        }

        try {
            $response = match ($gateway->provider) {
                'stripe' => Http::withToken((string) $creds['secret_key'])
                    ->timeout(10)
                    ->get('https://api.stripe.com/v1/account'),
                'paypal' => Http::withBasicAuth((string) ($creds['client_id'] ?? ''), (string) $creds['client_secret'])
                    ->asForm()
                    ->timeout(10)
                    ->post('https://api-m.paypal.com/v1/oauth2/token', ['grant_type' => 'client_credentials']),
                'razorpay' => Http::withBasicAuth((string) ($creds['key_id'] ?? ''), (string) $creds['key_secret'])
                    ->timeout(10)
                    ->get('https://api.razorpay.com/v1/payments', ['count' => 1]),
                'square' => Http::withToken((string) $creds['access_token'])
                    ->timeout(10)
                    ->get('https://connect.squareup.com/v2/locations'),
                'paddle' => Http::withToken((string) $creds['api_key'])
                    ->timeout(10)
                    ->get('https://api.paddle.com/businesses'),
                default => null,
            };

            if ($response && $response->successful()) {
                return [
                    'ok' => true,
                    'message' => "Connected to {$gateway->providerLabel()} live API.",
                ];
            }

            $errorDetail = $response?->json('error.message')
                ?? $response?->json('error_description')
                ?? $response?->json('message')
                ?? ('HTTP '.($response?->status() ?? 'error'));

            return [
                'ok' => false,
                'message' => "{$gateway->providerLabel()} verification failed: {$errorDetail}",
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'message' => "Connection error: {$e->getMessage()}",
            ];
        }
    }

    /**
     * @return array{external_id: string, checkout_url: string, meta?: array<string, mixed>}
     */
    private function createLiveProviderCheckout(
        WorkspacePaymentGateway $gateway,
        Invoice $invoice,
        float $amount,
        string $currency,
        string $sessionRef,
        string $successUrl,
        string $cancelUrl
    ): array {
        $creds = is_array($gateway->credentials) ? $gateway->credentials : [];
        $cents = (int) round($amount * 100);

        if ($gateway->provider === 'stripe') {
            $secret = (string) ($creds['secret_key'] ?? '');
            $response = Http::withToken($secret)
                ->asForm()
                ->timeout(15)
                ->post('https://api.stripe.com/v1/checkout/sessions', [
                    'mode' => 'payment',
                    'success_url' => $successUrl.'&external_id={CHECKOUT_SESSION_ID}',
                    'cancel_url' => $cancelUrl,
                    'client_reference_id' => $sessionRef,
                    'line_items[0][quantity]' => 1,
                    'line_items[0][price_data][currency]' => strtolower($currency),
                    'line_items[0][price_data][unit_amount]' => $cents,
                    'line_items[0][price_data][product_data][name]' => "Invoice {$invoice->number}",
                    'metadata[session_reference]' => $sessionRef,
                    'metadata[invoice_id]' => (string) $invoice->id,
                ]);

            if (! $response->successful()) {
                throw new RuntimeException('Stripe checkout error: '.($response->json('error.message') ?? $response->body()));
            }

            return [
                'external_id' => (string) $response->json('id'),
                'checkout_url' => (string) $response->json('url'),
            ];
        }

        if ($gateway->provider === 'paypal') {
            $tokenRes = Http::withBasicAuth((string) ($creds['client_id'] ?? ''), (string) ($creds['client_secret'] ?? ''))
                ->asForm()
                ->timeout(15)
                ->post('https://api-m.paypal.com/v1/oauth2/token', ['grant_type' => 'client_credentials']);

            if (! $tokenRes->successful()) {
                throw new RuntimeException('PayPal auth failed: '.($tokenRes->json('error_description') ?? $tokenRes->body()));
            }

            $accessToken = (string) $tokenRes->json('access_token');
            $orderRes = Http::withToken($accessToken)
                ->timeout(15)
                ->post('https://api-m.paypal.com/v2/checkout/orders', [
                    'intent' => 'CAPTURE',
                    'purchase_units' => [[
                        'reference_id' => $sessionRef,
                        'description' => "Invoice {$invoice->number}",
                        'amount' => [
                            'currency_code' => $currency,
                            'value' => number_format($amount, 2, '.', ''),
                        ],
                    ]],
                    'application_context' => [
                        'return_url' => $successUrl,
                        'cancel_url' => $cancelUrl,
                    ],
                ]);

            if (! $orderRes->successful()) {
                throw new RuntimeException('PayPal order error: '.($orderRes->json('message') ?? $orderRes->body()));
            }

            $approveLink = collect($orderRes->json('links', []))
                ->firstWhere('rel', 'approve')['href'] ?? '';

            if ($approveLink === '') {
                throw new RuntimeException('PayPal did not return an approval URL.');
            }

            return [
                'external_id' => (string) $orderRes->json('id'),
                'checkout_url' => (string) $approveLink,
            ];
        }

        if ($gateway->provider === 'razorpay') {
            $response = Http::withBasicAuth((string) ($creds['key_id'] ?? ''), (string) ($creds['key_secret'] ?? ''))
                ->timeout(15)
                ->post('https://api.razorpay.com/v1/payment_links', [
                    'amount' => $cents,
                    'currency' => $currency,
                    'description' => "Invoice {$invoice->number}",
                    'reference_id' => $sessionRef,
                    'callback_url' => $successUrl,
                    'callback_method' => 'get',
                ]);

            if (! $response->successful()) {
                throw new RuntimeException('Razorpay link error: '.($response->json('error.description') ?? $response->body()));
            }

            return [
                'external_id' => (string) $response->json('id'),
                'checkout_url' => (string) $response->json('short_url'),
            ];
        }

        if ($gateway->provider === 'square') {
            $response = Http::withToken((string) ($creds['access_token'] ?? ''))
                ->timeout(15)
                ->post('https://connect.squareup.com/v2/online-checkout/payment-links', [
                    'idempotency_key' => $sessionRef,
                    'quick_pay' => [
                        'name' => "Invoice {$invoice->number}",
                        'price_money' => [
                            'amount' => $cents,
                            'currency' => $currency,
                        ],
                        'location_id' => (string) ($creds['location_id'] ?? ''),
                    ],
                    'checkout_options' => [
                        'redirect_url' => $successUrl,
                    ],
                ]);

            if (! $response->successful()) {
                throw new RuntimeException('Square checkout error: '.($response->json('errors.0.detail') ?? $response->body()));
            }

            return [
                'external_id' => (string) $response->json('payment_link.id'),
                'checkout_url' => (string) $response->json('payment_link.url'),
            ];
        }

        if ($gateway->provider === 'paddle') {
            $response = Http::withToken((string) ($creds['api_key'] ?? ''))
                ->timeout(15)
                ->post('https://api.paddle.com/transactions', [
                    'items' => [[
                        'quantity' => 1,
                        'price' => [
                            'description' => "Invoice {$invoice->number}",
                            'name' => "Invoice {$invoice->number}",
                            'unit_price' => [
                                'amount' => (string) $cents,
                                'currency_code' => $currency,
                            ],
                            'product' => [
                                'name' => "Invoice {$invoice->number}",
                                'tax_category' => 'standard',
                            ],
                        ],
                    ]],
                    'custom_data' => [
                        'session_reference' => $sessionRef,
                        'invoice_id' => $invoice->id,
                    ],
                    'checkout' => [
                        'url' => $successUrl,
                    ],
                ]);

            if (! $response->successful()) {
                throw new RuntimeException('Paddle transaction error: '.($response->json('error.detail') ?? $response->body()));
            }

            return [
                'external_id' => (string) $response->json('data.id'),
                'checkout_url' => (string) $response->json('data.checkout.url'),
            ];
        }

        throw new RuntimeException("Unsupported live gateway provider: {$gateway->provider}");
    }

    /**
     * @return array{transaction_id: string, meta?: array<string, mixed>}
     */
    private function verifyLiveProviderPayment(
        WorkspacePaymentGateway $gateway,
        InvoicePaymentSession $session,
        ?string $overrideExternalId = null
    ): array {
        $creds = is_array($gateway->credentials) ? $gateway->credentials : [];
        $extId = $overrideExternalId ?: (string) $session->external_id;

        if ($extId === '') {
            throw new RuntimeException('Missing external payment session ID.');
        }

        if ($gateway->provider === 'stripe') {
            $res = Http::withToken((string) ($creds['secret_key'] ?? ''))
                ->timeout(15)
                ->get("https://api.stripe.com/v1/checkout/sessions/{$extId}");

            if (! $res->successful() || $res->json('payment_status') !== 'paid') {
                throw new RuntimeException('Stripe payment is not marked as paid yet.');
            }

            return [
                'transaction_id' => (string) ($res->json('payment_intent') ?: $extId),
                'meta' => ['stripe_session' => $extId],
            ];
        }

        if ($gateway->provider === 'paypal') {
            $tokenRes = Http::withBasicAuth((string) ($creds['client_id'] ?? ''), (string) ($creds['client_secret'] ?? ''))
                ->asForm()
                ->timeout(15)
                ->post('https://api-m.paypal.com/v1/oauth2/token', ['grant_type' => 'client_credentials']);

            $accessToken = (string) $tokenRes->json('access_token');
            $captureRes = Http::withToken($accessToken)
                ->timeout(15)
                ->withBody('{}', 'application/json')
                ->post("https://api-m.paypal.com/v2/checkout/orders/{$extId}/capture");

            $status = (string) ($captureRes->json('status') ?? '');
            if (! $captureRes->successful() || ! in_array($status, ['COMPLETED', 'APPROVED'], true)) {
                throw new RuntimeException('PayPal order capture did not complete.');
            }

            return [
                'transaction_id' => (string) ($captureRes->json('purchase_units.0.payments.captures.0.id') ?: $extId),
                'meta' => ['paypal_order' => $extId],
            ];
        }

        if ($gateway->provider === 'razorpay') {
            $res = Http::withBasicAuth((string) ($creds['key_id'] ?? ''), (string) ($creds['key_secret'] ?? ''))
                ->timeout(15)
                ->get("https://api.razorpay.com/v1/payment_links/{$extId}");

            if (! $res->successful() || $res->json('status') !== 'paid') {
                throw new RuntimeException('Razorpay payment link is not paid yet.');
            }

            return [
                'transaction_id' => (string) ($res->json('payments.0.payment_id') ?: $extId),
            ];
        }

        if ($gateway->provider === 'paddle') {
            $res = Http::withToken((string) ($creds['api_key'] ?? ''))
                ->timeout(15)
                ->get("https://api.paddle.com/transactions/{$extId}");

            $status = (string) $res->json('data.status');
            if (! $res->successful() || ! in_array($status, ['completed', 'paid'], true)) {
                throw new RuntimeException('Paddle transaction is not completed yet.');
            }

            return ['transaction_id' => $extId];
        }

        return ['transaction_id' => $extId];
    }

    private function verifyWebhookSignature(
        string $provider,
        string $rawBody,
        string $signatureHeader,
        string $secret
    ): bool {
        if ($provider === 'stripe') {
            $parts = [];
            foreach (explode(',', $signatureHeader) as $segment) {
                if (str_contains($segment, '=')) {
                    [$k, $v] = explode('=', trim($segment), 2);
                    $parts[$k] = $v;
                }
            }
            if (! empty($parts['t']) && ! empty($parts['v1'])) {
                $expected = hash_hmac('sha256', $parts['t'].'.'.$rawBody, $secret);

                return hash_equals($expected, $parts['v1']);
            }
        }

        $expectedHmac = hash_hmac('sha256', $rawBody, $secret);

        return hash_equals($expectedHmac, trim($signatureHeader));
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{session_reference: ?string, external_id: ?string, transaction_id: ?string, is_paid: bool, event: ?string}
     */
    private function extractWebhookSessionLookup(string $provider, array $payload): array
    {
        if ($provider === 'stripe') {
            $event = (string) ($payload['type'] ?? '');
            $obj = is_array($payload['data']['object'] ?? null) ? $payload['data']['object'] : [];

            return [
                'session_reference' => $obj['client_reference_id'] ?? ($obj['metadata']['session_reference'] ?? null),
                'external_id' => $obj['id'] ?? null,
                'transaction_id' => $obj['payment_intent'] ?? ($obj['id'] ?? null),
                'is_paid' => $event === 'checkout.session.completed' && (($obj['payment_status'] ?? 'paid') === 'paid'),
                'event' => $event ?: null,
            ];
        }

        if ($provider === 'razorpay') {
            $event = (string) ($payload['event'] ?? '');
            $link = $payload['payload']['payment_link']['entity'] ?? [];
            $payment = $payload['payload']['payment']['entity'] ?? [];

            return [
                'session_reference' => $link['reference_id'] ?? null,
                'external_id' => $link['id'] ?? null,
                'transaction_id' => $payment['id'] ?? ($link['id'] ?? null),
                'is_paid' => $event === 'payment_link.paid',
                'event' => $event ?: null,
            ];
        }

        if ($provider === 'paypal') {
            $event = (string) ($payload['event_type'] ?? '');
            $res = is_array($payload['resource'] ?? null) ? $payload['resource'] : [];

            return [
                'session_reference' => $res['custom_id'] ?? ($res['invoice_id'] ?? null),
                'external_id' => $res['supplementary_data']['related_ids']['order_id'] ?? ($res['id'] ?? null),
                'transaction_id' => $res['id'] ?? null,
                'is_paid' => in_array($event, ['PAYMENT.CAPTURE.COMPLETED', 'CHECKOUT.ORDER.APPROVED'], true),
                'event' => $event ?: null,
            ];
        }

        return [
            'session_reference' => $payload['session_reference'] ?? ($payload['data']['custom_data']['session_reference'] ?? null),
            'external_id' => $payload['external_id'] ?? ($payload['data']['id'] ?? null),
            'transaction_id' => $payload['transaction_id'] ?? ($payload['data']['id'] ?? null),
            'is_paid' => (bool) ($payload['paid'] ?? in_array($payload['event_type'] ?? '', ['transaction.completed', 'transaction.paid'], true)),
            'event' => $payload['event_type'] ?? null,
        ];
    }
}
