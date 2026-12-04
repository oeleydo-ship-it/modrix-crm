<?php

namespace App\Console\Commands;

use App\Models\Organization;
use App\Models\User;
use App\Models\WhatsAppConversation;
use App\Models\WhatsAppFollowup;
use App\Services\WhatsAppService;
use App\Support\TenantContext;
use Illuminate\Console\Command;

class ProcessWhatsAppFollowups extends Command
{
    protected $signature = 'whatsapp:process-followups';

    protected $description = 'Send due scheduled WhatsApp follow-up messages';

    public function handle(WhatsAppService $whatsapp): int
    {
        $due = WhatsAppFollowup::withoutGlobalScopes()
            ->where('status', 'scheduled')
            ->where('send_at', '<=', now())
            ->orderBy('send_at')
            ->get();

        $sentCount = 0;
        $failedCount = 0;

        foreach ($due as $followup) {
            $org = Organization::query()->find($followup->org_id);
            if (! $org) {
                $followup->update([
                    'status' => 'failed',
                    'error_message' => 'Organization not found.',
                ]);
                $failedCount++;

                continue;
            }

            try {
                TenantContext::set($org);

                $conversation = WhatsAppConversation::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->find($followup->conversation_id);

                if (! $conversation) {
                    $followup->update([
                        'status' => 'failed',
                        'error_message' => 'Conversation not found.',
                    ]);
                    $failedCount++;

                    continue;
                }

                $sender = $followup->created_by ? User::query()->find($followup->created_by) : null;

                $message = $whatsapp->sendTextMessage(
                    $org,
                    $conversation,
                    $sender,
                    $followup->message_body,
                );

                if ($message->status === 'failed') {
                    $followup->update([
                        'status' => 'failed',
                        'error_message' => $message->error_message ?: 'Failed to send WhatsApp message.',
                    ]);
                    $failedCount++;
                } else {
                    $followup->update([
                        'status' => 'sent',
                        'sent_at' => now(),
                        'error_message' => null,
                    ]);
                    $sentCount++;
                }
            } catch (\Throwable $e) {
                $followup->update([
                    'status' => 'failed',
                    'error_message' => $e->getMessage(),
                ]);
                $failedCount++;
            } finally {
                TenantContext::clear();
            }
        }

        $this->info("Processed WhatsApp follow-ups: {$sentCount} sent, {$failedCount} failed.");

        return self::SUCCESS;
    }
}
