<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class WhatsAppMessageReceived implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<string, mixed>  $message
     */
    public function __construct(
        public int $orgId,
        public int $conversationId,
        public array $message,
    ) {}

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("chat.org.{$this->orgId}.whatsapp"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'whatsapp.message.received';
    }
}
