<?php

namespace App\Services;

use App\Events\WhatsAppMessageReceived;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Models\WhatsAppConversation;
use App\Models\WhatsAppFollowup;
use App\Models\WhatsAppMessage;
use Illuminate\Support\Facades\Http;

class WhatsAppService
{
    public static function normalizePhone(string $phone): string
    {
        $digits = preg_replace('/[^\d+]/', '', trim($phone)) ?? '';
        if ($digits === '') {
            return '';
        }

        return str_starts_with($digits, '+') ? $digits : '+'.$digits;
    }

    /**
     * Send an outbound WhatsApp text or media message via Meta WhatsApp Cloud API.
     *
     * @param  array{url: string, type: string, name?: string|null}|null  $attachment
     */
    public function sendTextMessage(
        Organization $org,
        WhatsAppConversation $conversation,
        ?User $sender,
        string $body,
        ?array $attachment = null,
    ): WhatsAppMessage {
        $platform = PlatformSetting::whatsappConfig(false);
        $account = $conversation->account ?: WhatsAppAccount::query()->where('org_id', $org->id)->first();

        $token = $account?->decryptedAccessToken() ?: (string) ($platform['system_access_token'] ?? '');
        $phoneNumberId = (string) ($account?->phone_number_id ?? '');
        $apiVersion = (string) ($platform['api_version'] ?? 'v21.0');
        $baseUrl = rtrim((string) ($platform['graph_base_url'] ?? 'https://graph.facebook.com'), '/');

        $mediaUrl = $attachment['url'] ?? null;
        $mediaType = $attachment['type'] ?? null;
        $mediaName = $attachment['name'] ?? null;

        $status = 'sent';
        $waMessageId = null;
        $errorMessage = null;

        if ($token !== '' && $phoneNumberId !== '' && ! empty($platform['enabled'])) {
            $toDigits = ltrim(self::normalizePhone($conversation->phone_number), '+');
            $endpoint = "{$baseUrl}/{$apiVersion}/{$phoneNumberId}/messages";

            $payload = [
                'messaging_product' => 'whatsapp',
                'recipient_type' => 'individual',
                'to' => $toDigits,
            ];

            if ($mediaUrl && $mediaType === 'image') {
                $imagePayload = ['link' => url($mediaUrl)];
                if ($body !== '') {
                    $imagePayload['caption'] = $body;
                }
                $payload['type'] = 'image';
                $payload['image'] = $imagePayload;
            } elseif ($mediaUrl && $mediaType === 'document') {
                $docPayload = [
                    'link' => url($mediaUrl),
                    'filename' => $mediaName ?: basename($mediaUrl),
                ];
                if ($body !== '') {
                    $docPayload['caption'] = $body;
                }
                $payload['type'] = 'document';
                $payload['document'] = $docPayload;
            } else {
                $payload['type'] = 'text';
                $payload['text'] = [
                    'preview_url' => true,
                    'body' => $body,
                ];
            }

            try {
                $response = Http::withToken($token)
                    ->timeout(15)
                    ->post($endpoint, $payload);

                if ($response->successful()) {
                    $waMessageId = $response->json('messages.0.id');
                    $status = 'sent';
                } else {
                    $status = 'failed';
                    $errorMessage = (string) ($response->json('error.message') ?: "HTTP {$response->status()}");
                }
            } catch (\Throwable $e) {
                $status = 'failed';
                $errorMessage = $e->getMessage();
            }
        } else {
            $status = 'queued';
        }

        $message = WhatsAppMessage::create([
            'org_id' => $org->id,
            'conversation_id' => $conversation->id,
            'user_id' => $sender?->id,
            'direction' => 'outbound',
            'body' => $body,
            'media_url' => $mediaUrl,
            'media_type' => $mediaType,
            'media_name' => $mediaName,
            'wa_message_id' => $waMessageId,
            'status' => $status,
            'error_message' => $errorMessage,
            'sent_at' => now(),
        ]);

        $conversation->update([
            'last_message_at' => now(),
            'unread_count' => 0,
        ]);

        $message->load('user:id,name,email,avatar_color,title');

        try {
            broadcast(new WhatsAppMessageReceived($org->id, $conversation->id, $message->toArray()))->toOthers();
        } catch (\Throwable) {
            // Broadcast driver may be offline; polling fallback handles sync
        }

        return $message;
    }

    /**
     * Process an inbound Meta WhatsApp webhook payload for an organization.
     */
    public function handleInboundWebhook(Organization $org, array $payload): int
    {
        $entries = $payload['entry'] ?? [];
        $processed = 0;

        $account = WhatsAppAccount::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->first();

        foreach ($entries as $entry) {
            foreach ($entry['changes'] ?? [] as $change) {
                $value = $change['value'] ?? [];
                $contactsMap = [];
                foreach ($value['contacts'] ?? [] as $c) {
                    if (! empty($c['wa_id'])) {
                        $contactsMap[(string) $c['wa_id']] = (string) ($c['profile']['name'] ?? '');
                    }
                }

                foreach ($value['messages'] ?? [] as $msg) {
                    $fromRaw = (string) ($msg['from'] ?? '');
                    $phone = self::normalizePhone($fromRaw);
                    if ($phone === '') {
                        continue;
                    }

                    $textBody = (string) ($msg['text']['body'] ?? '');
                    if ($textBody === '' && ! empty($msg['type'])) {
                        $textBody = '['.strtoupper((string) $msg['type']).' message received]';
                    }

                    $profileName = $contactsMap[$fromRaw] ?? null;

                    $matchedContact = Contact::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->whereNotNull('phone')
                        ->get(['id', 'name', 'phone'])
                        ->first(fn (Contact $c) => self::normalizePhone((string) $c->phone) === $phone);

                    $conversation = WhatsAppConversation::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('phone_number', $phone)
                        ->first();

                    if (! $conversation) {
                        $conversation = WhatsAppConversation::withoutGlobalScopes()->create([
                            'org_id' => $org->id,
                            'whatsapp_account_id' => $account?->id,
                            'contact_id' => $matchedContact?->id,
                            'phone_number' => $phone,
                            'contact_name' => $matchedContact?->name ?: ($profileName ?: $phone),
                            'status' => 'open',
                            'unread_count' => 1,
                            'last_message_at' => now(),
                        ]);
                    } else {
                        $conversation->update([
                            'contact_id' => $conversation->contact_id ?? $matchedContact?->id,
                            'contact_name' => $conversation->contact_name ?: ($matchedContact?->name ?: $profileName),
                            'unread_count' => $conversation->unread_count + 1,
                            'last_message_at' => now(),
                        ]);
                    }

                    $saved = WhatsAppMessage::withoutGlobalScopes()->create([
                        'org_id' => $org->id,
                        'conversation_id' => $conversation->id,
                        'user_id' => null,
                        'direction' => 'inbound',
                        'body' => $textBody,
                        'wa_message_id' => isset($msg['id']) ? (string) $msg['id'] : null,
                        'status' => 'received',
                        'sent_at' => now(),
                    ]);

                    WhatsAppFollowup::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->where('conversation_id', $conversation->id)
                        ->where('status', 'scheduled')
                        ->where('cancel_on_reply', true)
                        ->update(['status' => 'cancelled']);

                    try {
                        broadcast(new WhatsAppMessageReceived($org->id, $conversation->id, $saved->toArray()));
                    } catch (\Throwable) {
                        // Safe fallback
                    }

                    $processed++;
                }
            }
        }

        return $processed;
    }
}
