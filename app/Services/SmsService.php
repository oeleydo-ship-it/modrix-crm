<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Contact;
use App\Models\PlatformSetting;
use App\Models\SmsLog;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;

class SmsService
{
    /**
     * Send an SMS using the SuperAdmin platform SMS gateway configuration.
     */
    public function send(
        string $toPhone,
        string $message,
        ?int $orgId = null,
        ?int $contactId = null,
        ?int $campaignId = null,
        ?int $sentBy = null,
        bool $throwOnError = false,
    ): SmsLog {
        $config = PlatformSetting::smsConfig(false);
        $driver = (string) ($config['driver'] ?? 'log');
        $from = trim((string) ($config['from_number'] ?? ''));
        $normalizedTo = $this->normalizePhone($toPhone);

        if ($normalizedTo === '') {
            if ($throwOnError) {
                throw new RuntimeException('Recipient phone number is required.');
            }

            return $this->recordLog(
                orgId: $orgId,
                campaignId: $campaignId,
                contactId: $contactId,
                sentBy: $sentBy,
                toPhone: $toPhone,
                fromPhone: $from ?: null,
                message: $message,
                provider: $driver,
                providerMessageId: null,
                status: 'failed',
                errorMessage: 'Recipient phone number is empty.',
            );
        }

        if (! ($config['enabled'] ?? false) && $driver !== 'log') {
            $err = 'SMS Gateway is disabled in SuperAdmin Settings.';
            if ($throwOnError) {
                throw new RuntimeException($err);
            }

            return $this->recordLog(
                orgId: $orgId,
                campaignId: $campaignId,
                contactId: $contactId,
                sentBy: $sentBy,
                toPhone: $normalizedTo,
                fromPhone: $from ?: null,
                message: $message,
                provider: $driver,
                providerMessageId: null,
                status: 'failed',
                errorMessage: $err,
            );
        }

        try {
            $providerMessageId = match ($driver) {
                'twilio' => $this->sendViaTwilio($config, $normalizedTo, $from, $message),
                'vonage' => $this->sendViaVonage($config, $normalizedTo, $from, $message),
                'custom_http' => $this->sendViaCustomHttp($config, $normalizedTo, $from, $message),
                default => $this->sendViaLog($normalizedTo, $from, $message),
            };

            $log = $this->recordLog(
                orgId: $orgId,
                campaignId: $campaignId,
                contactId: $contactId,
                sentBy: $sentBy,
                toPhone: $normalizedTo,
                fromPhone: $from ?: null,
                message: $message,
                provider: $driver,
                providerMessageId: $providerMessageId,
                status: 'sent',
                errorMessage: null,
            );

            if ($orgId && $contactId) {
                Activity::withoutGlobalScopes()->create([
                    'org_id' => $orgId,
                    'actor_id' => $sentBy,
                    'contact_id' => $contactId,
                    'type' => 'note',
                    'subject' => 'SMS Sent: '.Str::limit($message, 60),
                    'body' => "To: {$normalizedTo}\n\n{$message}",
                ]);

                Contact::withoutGlobalScopes()
                    ->where('id', $contactId)
                    ->where('org_id', $orgId)
                    ->update(['last_contacted_at' => now()]);
            }

            return $log;
        } catch (\Throwable $e) {
            if ($throwOnError) {
                throw $e;
            }

            return $this->recordLog(
                orgId: $orgId,
                campaignId: $campaignId,
                contactId: $contactId,
                sentBy: $sentBy,
                toPhone: $normalizedTo,
                fromPhone: $from ?: null,
                message: $message,
                provider: $driver,
                providerMessageId: null,
                status: 'failed',
                errorMessage: Str::limit($e->getMessage(), 500),
            );
        }
    }

    public function normalizePhone(string $phone): string
    {
        $trimmed = trim($phone);
        if ($trimmed === '') {
            return '';
        }

        $hasPlus = str_starts_with($trimmed, '+');
        $digits = preg_replace('/\D+/', '', $trimmed) ?? '';

        if ($digits === '') {
            return '';
        }

        return $hasPlus ? "+{$digits}" : $digits;
    }

    /**
     * @param array<string, mixed> $config
     */
    private function sendViaTwilio(array $config, string $to, string $from, string $message): string
    {
        $sid = trim((string) ($config['account_sid'] ?? ''));
        $token = trim((string) ($config['auth_token'] ?? ''));

        if ($sid === '' || $token === '' || $from === '') {
            throw new RuntimeException('Twilio Account SID, Auth Token, and From Number are required.');
        }

        $response = Http::asForm()
            ->timeout(15)
            ->withBasicAuth($sid, $token)
            ->post("https://api.twilio.com/2010-04-01/Accounts/{$sid}/Messages.json", [
                'To' => $to,
                'From' => $from,
                'Body' => $message,
            ]);

        if (! $response->successful()) {
            $detail = $response->json('message') ?: $response->body();
            throw new RuntimeException("Twilio error ({$response->status()}): {$detail}");
        }

        return (string) ($response->json('sid') ?? 'twilio-'.Str::random(10));
    }

    /**
     * @param array<string, mixed> $config
     */
    private function sendViaVonage(array $config, string $to, string $from, string $message): string
    {
        $apiKey = trim((string) ($config['account_sid'] ?? ''));
        $apiSecret = trim((string) ($config['auth_token'] ?? ''));

        if ($apiKey === '' || $apiSecret === '' || $from === '') {
            throw new RuntimeException('Vonage API Key, API Secret, and From Sender are required.');
        }

        $response = Http::timeout(15)->post('https://rest.nexmo.com/sms/json', [
            'api_key' => $apiKey,
            'api_secret' => $apiSecret,
            'to' => ltrim($to, '+'),
            'from' => $from,
            'text' => $message,
        ]);

        if (! $response->successful()) {
            throw new RuntimeException("Vonage HTTP error ({$response->status()}).");
        }

        $first = $response->json('messages.0') ?? [];
        if (($first['status'] ?? '1') !== '0') {
            $errText = $first['error-text'] ?? 'Unknown Vonage error';
            throw new RuntimeException("Vonage error: {$errText}");
        }

        return (string) ($first['message-id'] ?? 'vonage-'.Str::random(10));
    }

    /**
     * @param array<string, mixed> $config
     */
    private function sendViaCustomHttp(array $config, string $to, string $from, string $message): string
    {
        $endpoint = trim((string) ($config['custom_endpoint'] ?? ''));
        $apiKey = trim((string) ($config['custom_api_key'] ?? ''));

        if ($endpoint === '') {
            throw new RuntimeException('Custom HTTP SMS Gateway URL is required.');
        }

        $req = Http::timeout(15);
        if ($apiKey !== '') {
            $req = $req->withToken($apiKey);
        }

        $response = $req->post($endpoint, [
            'to' => $to,
            'from' => $from,
            'message' => $message,
        ]);

        if (! $response->successful()) {
            throw new RuntimeException("Custom SMS Gateway error ({$response->status()}): ".$response->body());
        }

        return (string) ($response->json('id') ?? $response->json('message_id') ?? 'http-'.Str::random(10));
    }

    private function sendViaLog(string $to, string $from, string $message): string
    {
        $id = 'log-'.Str::random(12);
        Log::info('[SMS Gateway: Log Driver]', [
            'id' => $id,
            'to' => $to,
            'from' => $from ?: 'ModrixCRM',
            'message' => $message,
        ]);

        return $id;
    }

    private function recordLog(
        ?int $orgId,
        ?int $campaignId,
        ?int $contactId,
        ?int $sentBy,
        string $toPhone,
        ?string $fromPhone,
        string $message,
        string $provider,
        ?string $providerMessageId,
        string $status,
        ?string $errorMessage,
    ): SmsLog {
        return SmsLog::withoutGlobalScopes()->create([
            'org_id' => $orgId,
            'sms_campaign_id' => $campaignId,
            'contact_id' => $contactId,
            'sent_by' => $sentBy,
            'to_phone' => $toPhone,
            'from_phone' => $fromPhone,
            'message' => $message,
            'provider' => $provider,
            'provider_message_id' => $providerMessageId,
            'status' => $status,
            'error_message' => $errorMessage,
            'sent_at' => $status === 'sent' ? now() : null,
        ]);
    }
}
