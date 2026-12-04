<?php

namespace App\Services;

use App\Models\PlatformSetting;

class PaymentGatewayService
{
    /**
     * @return array<string, mixed>
     */
    public function getMaskedSettings(): array
    {
        $payment = PlatformSetting::getGroup(PlatformSetting::GROUP_PAYMENT);

        $stripeSecret = (string) ($payment['stripe_secret_key'] ?? '');
        $stripeWebhook = (string) ($payment['stripe_webhook_secret'] ?? '');
        $paypalSecret = (string) ($payment['paypal_client_secret'] ?? '');
        $razorpaySecret = (string) ($payment['razorpay_key_secret'] ?? '');

        return [
            'default_gateway' => (string) ($payment['default_gateway'] ?? 'stripe'),
            'currency' => strtoupper((string) ($payment['currency'] ?? 'USD')),
            'stripe' => [
                'enabled' => (bool) ($payment['stripe_enabled'] ?? false),
                'mode' => ($payment['stripe_mode'] ?? 'test') === 'live' ? 'live' : 'test',
                'publishable_key' => (string) ($payment['stripe_public_key'] ?? ''),
                'has_secret' => $stripeSecret !== '',
                'secret_preview' => PlatformSetting::maskSecret($stripeSecret) ?? '',
                'has_webhook_secret' => $stripeWebhook !== '',
                'webhook_secret_preview' => PlatformSetting::maskSecret($stripeWebhook) ?? '',
            ],
            'paypal' => [
                'enabled' => (bool) ($payment['paypal_enabled'] ?? false),
                'mode' => ($payment['paypal_mode'] ?? 'sandbox') === 'live' ? 'live' : 'sandbox',
                'client_id' => (string) ($payment['paypal_client_id'] ?? ''),
                'has_secret' => $paypalSecret !== '',
                'secret_preview' => PlatformSetting::maskSecret($paypalSecret) ?? '',
            ],
            'razorpay' => [
                'enabled' => (bool) ($payment['razorpay_enabled'] ?? false),
                'mode' => ($payment['razorpay_mode'] ?? 'test') === 'live' ? 'live' : 'test',
                'key_id' => (string) ($payment['razorpay_key_id'] ?? ''),
                'has_secret' => $razorpaySecret !== '',
                'secret_preview' => PlatformSetting::maskSecret($razorpaySecret) ?? '',
            ],
            'manual' => [
                'enabled' => (bool) ($payment['manual_enabled'] ?? false),
                'instructions' => (string) ($payment['manual_instructions'] ?? ''),
            ],
            'plans' => PlatformSetting::plansConfig(),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function updateSettings(array $data): void
    {
        $existing = PlatformSetting::getGroup(PlatformSetting::GROUP_PAYMENT);

        $stripe = is_array($data['stripe'] ?? null) ? $data['stripe'] : [];
        $paypal = is_array($data['paypal'] ?? null) ? $data['paypal'] : [];
        $razorpay = is_array($data['razorpay'] ?? null) ? $data['razorpay'] : [];
        $manual = is_array($data['manual'] ?? null) ? $data['manual'] : [];

        $stripeSecret = $this->resolveSecret(
            $stripe['secret_key'] ?? ($stripe['secret'] ?? null),
            (string) ($existing['stripe_secret_key'] ?? '')
        );
        $stripeWebhook = $this->resolveSecret(
            $stripe['webhook_secret'] ?? null,
            (string) ($existing['stripe_webhook_secret'] ?? '')
        );
        $paypalSecret = $this->resolveSecret(
            $paypal['client_secret'] ?? ($paypal['secret'] ?? null),
            (string) ($existing['paypal_client_secret'] ?? '')
        );
        $razorpaySecret = $this->resolveSecret(
            $razorpay['key_secret'] ?? ($razorpay['secret'] ?? null),
            (string) ($existing['razorpay_key_secret'] ?? '')
        );

        PlatformSetting::setGroup(PlatformSetting::GROUP_PAYMENT, [
            'default_gateway' => (string) ($data['default_gateway'] ?? $existing['default_gateway'] ?? 'stripe'),
            'currency' => strtoupper(trim((string) ($data['currency'] ?? $existing['currency'] ?? 'USD'))),
            'stripe_enabled' => (bool) ($stripe['enabled'] ?? false),
            'stripe_mode' => ($stripe['mode'] ?? 'test') === 'live' ? 'live' : 'test',
            'stripe_public_key' => trim((string) ($stripe['publishable_key'] ?? $stripe['public_key'] ?? '')),
            'stripe_secret_key' => $stripeSecret,
            'stripe_webhook_secret' => $stripeWebhook,
            'paypal_enabled' => (bool) ($paypal['enabled'] ?? false),
            'paypal_mode' => ($paypal['mode'] ?? 'sandbox') === 'live' ? 'live' : 'sandbox',
            'paypal_client_id' => trim((string) ($paypal['client_id'] ?? '')),
            'paypal_client_secret' => $paypalSecret,
            'razorpay_enabled' => (bool) ($razorpay['enabled'] ?? false),
            'razorpay_mode' => ($razorpay['mode'] ?? 'test') === 'live' ? 'live' : 'test',
            'razorpay_key_id' => trim((string) ($razorpay['key_id'] ?? '')),
            'razorpay_key_secret' => $razorpaySecret,
            'manual_enabled' => (bool) ($manual['enabled'] ?? false),
            'manual_instructions' => trim((string) ($manual['instructions'] ?? '')),
        ]);

        if (is_array($data['plans'] ?? null)) {
            PlatformSetting::updatePlans($data['plans']);
        }
    }

    /**
     * @return array{seats: int, ai_credits: int}
     */
    public function planLimits(string $plan): array
    {
        $plans = PlatformSetting::plansConfig();
        $selected = $plans[$plan] ?? $plans['free'];

        return [
            'seats' => (int) $selected['seats_limit'],
            'ai_credits' => (int) $selected['ai_credits_limit'],
        ];
    }

    private function resolveSecret(mixed $incoming, string $existing): string
    {
        if (! is_string($incoming)) {
            return $existing;
        }

        $trimmed = trim($incoming);
        if ($trimmed === '' || str_starts_with($trimmed, '••••')) {
            return $existing;
        }

        return $trimmed;
    }
}
