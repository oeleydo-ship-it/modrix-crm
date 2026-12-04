<?php

namespace App\Http\Controllers;

use App\Models\Contact;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\WhatsAppAccount;
use App\Models\WhatsAppConversation;
use App\Models\WhatsAppFollowup;
use App\Services\WhatsAppService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class WhatsAppChatController extends Controller
{
    public function saveAccount(Request $request): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'display_name' => ['nullable', 'string', 'max:160'],
            'phone_number' => ['required', 'string', 'max:40'],
            'phone_number_id' => ['required', 'string', 'max:120'],
            'waba_id' => ['nullable', 'string', 'max:120'],
            'webhook_verify_token' => ['nullable', 'string', 'max:120'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $existing = WhatsAppAccount::query()->where('org_id', $org->id)->first();

        $verifyToken = trim((string) ($validated['webhook_verify_token'] ?? ''));
        if ($verifyToken === '') {
            $verifyToken = $existing?->webhook_verify_token ?: 'wa_'.Str::random(24);
        }

        WhatsAppAccount::updateOrCreate(
            ['org_id' => $org->id],
            [
                'display_name' => trim((string) ($validated['display_name'] ?? '')) ?: $org->name,
                'phone_number' => WhatsAppService::normalizePhone($validated['phone_number']),
                'phone_number_id' => trim($validated['phone_number_id']),
                'waba_id' => trim((string) ($validated['waba_id'] ?? '')) ?: null,
                'access_token' => null,
                'webhook_verify_token' => $verifyToken,
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'last_synced_at' => now(),
            ]
        );

        return back()->with('success', 'Workspace WhatsApp number connected.');
    }

    public function startConversation(Request $request): JsonResponse|RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $org->id),
            ],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'contact_name' => ['nullable', 'string', 'max:160'],
        ]);

        $contact = ! empty($validated['contact_id'])
            ? Contact::query()->find((int) $validated['contact_id'])
            : null;

        $rawPhone = trim((string) ($validated['phone_number'] ?? $contact?->phone ?? ''));
        $phone = WhatsAppService::normalizePhone($rawPhone);

        if ($phone === '') {
            if ($request->expectsJson()) {
                return response()->json(['message' => 'A valid client phone number is required.'], 422);
            }

            return back()->with('error', 'A valid client phone number is required.');
        }

        $account = WhatsAppAccount::query()->where('org_id', $org->id)->first();
        $conversation = WhatsAppConversation::query()
            ->where('org_id', $org->id)
            ->where('phone_number', $phone)
            ->first();

        if (! $conversation) {
            $conversation = WhatsAppConversation::create([
                'org_id' => $org->id,
                'whatsapp_account_id' => $account?->id,
                'contact_id' => $contact?->id,
                'phone_number' => $phone,
                'contact_name' => trim((string) ($validated['contact_name'] ?? '')) ?: ($contact?->name ?: $phone),
                'status' => 'open',
                'unread_count' => 0,
                'last_message_at' => now(),
            ]);
        }

        $conversation->load([
            'contact:id,name,phone,email,company_id',
            'contact.company:id,name',
            'assignedUser:id,name,email,avatar_color,title',
            'latestMessage',
        ]);

        if ($request->expectsJson()) {
            return response()->json(['conversation' => $conversation], 201);
        }

        return back()->with('success', 'WhatsApp client conversation opened.');
    }

    public function assign(Request $request, WhatsAppConversation $conversation): JsonResponse|RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');
        abort_if((int) $conversation->org_id !== (int) $org->id, 404);

        $validated = $request->validate([
            'assigned_user_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $org->id),
            ],
        ]);

        $conversation->update([
            'assigned_user_id' => $validated['assigned_user_id'] ?? null,
        ]);

        $conversation->load([
            'contact:id,name,phone,email,company_id',
            'contact.company:id,name',
            'assignedUser:id,name,email,avatar_color,title',
            'latestMessage',
        ]);

        if ($request->expectsJson()) {
            return response()->json(['conversation' => $conversation]);
        }

        return back()->with('success', 'WhatsApp conversation assignment updated.');
    }

    public function messages(WhatsAppConversation $conversation): JsonResponse
    {
        $conversation->update(['unread_count' => 0]);

        $messages = $conversation->messages()
            ->with('user:id,name,email,avatar_color,title')
            ->get();

        return response()->json([
            'conversation_id' => $conversation->id,
            'messages' => $messages,
        ]);
    }

    public function sendMessage(
        Request $request,
        WhatsAppConversation $conversation,
        WhatsAppService $whatsapp,
    ): JsonResponse|RedirectResponse {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'body' => ['required_without:attachment', 'nullable', 'string', 'max:4096'],
            'attachment' => ['nullable', 'file', 'max:16384'],
        ]);

        $attachment = null;
        if ($request->hasFile('attachment')) {
            $file = $request->file('attachment');
            $path = $file->store("whatsapp/{$org->id}", 'public');
            $mime = (string) ($file->getMimeType() ?: '');
            $attachment = [
                'url' => '/storage/'.$path,
                'type' => str_starts_with($mime, 'image/') ? 'image' : 'document',
                'name' => $file->getClientOriginalName(),
            ];
        }

        $message = $whatsapp->sendTextMessage(
            $org,
            $conversation,
            $request->user(),
            trim((string) ($validated['body'] ?? '')),
            $attachment,
        );

        if ($request->expectsJson()) {
            return response()->json(['message' => $message], 201);
        }

        return back();
    }

    public function followups(WhatsAppConversation $conversation): JsonResponse
    {
        $followups = WhatsAppFollowup::query()
            ->where('conversation_id', $conversation->id)
            ->with('creator:id,name')
            ->orderBy('send_at')
            ->get();

        return response()->json([
            'followups' => $followups,
        ]);
    }

    public function storeFollowup(Request $request, WhatsAppConversation $conversation): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'message_body' => ['required', 'string', 'max:4096'],
            'send_at' => ['required', 'date'],
            'cancel_on_reply' => ['sometimes', 'boolean'],
        ]);

        $followup = WhatsAppFollowup::create([
            'org_id' => $org->id,
            'conversation_id' => $conversation->id,
            'created_by' => $request->user()?->id,
            'message_body' => trim($validated['message_body']),
            'send_at' => Carbon::parse($validated['send_at']),
            'status' => 'scheduled',
            'cancel_on_reply' => array_key_exists('cancel_on_reply', $validated)
                ? (bool) $validated['cancel_on_reply']
                : true,
        ]);

        $followup->load('creator:id,name');

        return response()->json(['followup' => $followup], 201);
    }

    public function sendFollowupNow(
        Request $request,
        WhatsAppFollowup $followup,
        WhatsAppService $whatsapp,
    ): JsonResponse {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $conversation = $followup->conversation;
        abort_if(! $conversation, 404, 'Conversation not found.');

        $message = $whatsapp->sendTextMessage(
            $org,
            $conversation,
            $request->user(),
            $followup->message_body,
        );

        if ($message->status === 'failed') {
            $followup->update([
                'status' => 'failed',
                'error_message' => $message->error_message ?: 'Failed to send WhatsApp message.',
            ]);
        } else {
            $followup->update([
                'status' => 'sent',
                'sent_at' => now(),
                'error_message' => null,
            ]);
        }

        $followup->load('creator:id,name');

        return response()->json([
            'followup' => $followup,
            'message' => $message,
        ]);
    }

    public function destroyFollowup(WhatsAppFollowup $followup): JsonResponse
    {
        $followup->delete();

        return response()->json(['ok' => true]);
    }

    public function verifyWebhook(Request $request, int $org): Response
    {
        $mode = (string) $request->query('hub_mode', $request->query('hub.mode', ''));
        $token = (string) $request->query('hub_verify_token', $request->query('hub.verify_token', ''));
        $challenge = (string) $request->query('hub_challenge', $request->query('hub.challenge', ''));

        $account = WhatsAppAccount::withoutGlobalScopes()->where('org_id', $org)->first();
        $platformVerify = (string) (PlatformSetting::whatsappConfig(false)['webhook_verify_token'] ?? '');

        $expected = $account?->webhook_verify_token ?: $platformVerify;

        if ($mode === 'subscribe' && $expected !== '' && hash_equals($expected, $token)) {
            return response($challenge, 200, ['Content-Type' => 'text/plain']);
        }

        return response('Forbidden', 403);
    }

    public function receiveWebhook(Request $request, int $org, WhatsAppService $whatsapp): JsonResponse
    {
        $organization = Organization::query()->find($org);
        if (! $organization) {
            return response()->json(['ok' => false], 404);
        }

        $count = $whatsapp->handleInboundWebhook($organization, $request->all());

        return response()->json(['ok' => true, 'processed' => $count]);
    }
}
