<?php

namespace App\Services;

use App\Models\Webhook;
use App\Support\TenantContext;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class WebhookService
{
    public function dispatch(string $event, array $payload): void
    {
        $orgId = TenantContext::id();

        if ($orgId === null) {
            return;
        }

        try {
            app(AutomationEngine::class)->evaluate($event, $payload);
        } catch (Throwable $e) {
            Log::warning('Automation evaluation failed', [
                'event' => $event,
                'org_id' => $orgId,
                'error' => $e->getMessage(),
            ]);
        }

        $webhooks = Webhook::query()
            ->where('org_id', $orgId)
            ->where('active', true)
            ->get();

        if ($webhooks->isEmpty()) {
            return;
        }

        $envelope = [
            'event' => $event,
            'org_id' => $orgId,
            'timestamp' => now()->toIso8601String(),
            'data' => $payload,
        ];

        $jsonBody = json_encode($envelope, JSON_THROW_ON_ERROR);

        foreach ($webhooks as $webhook) {
            $events = $webhook->events ?? [];

            if (! in_array($event, $events, true) && ! in_array('*', $events, true)) {
                continue;
            }

            $signature = hash_hmac('sha256', $jsonBody, (string) $webhook->secret_prefix);

            try {
                $res = Http::timeout(4)
                    ->withHeaders([
                        'Content-Type' => 'application/json',
                        'X-Modrix-Event' => $event,
                        'X-Modrix-Signature' => 'sha256='.$signature,
                    ])
                    ->withBody($jsonBody, 'application/json')
                    ->post($webhook->url);

                $webhook->updateQuietly([
                    'last_triggered_at' => now(),
                    'last_status_code' => $res->status(),
                    'last_error' => $res->successful() ? null : 'HTTP '.$res->status(),
                ]);
            } catch (Throwable $e) {
                $webhook->updateQuietly([
                    'last_triggered_at' => now(),
                    'last_status_code' => null,
                    'last_error' => mb_substr($e->getMessage(), 0, 480),
                ]);

                Log::warning('Webhook delivery failed', [
                    'webhook_id' => $webhook->id,
                    'event' => $event,
                    'url' => $webhook->url,
                    'error' => $e->getMessage(),
                ]);
            }
        }
    }
}
