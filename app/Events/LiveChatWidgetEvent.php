<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class LiveChatWidgetEvent implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<string, mixed>  $payload
     */
    public function __construct(
        public string $visitorToken,
        public string $type,
        public array $payload,
    ) {}

    public function broadcastOn(): array
    {
        return [
            new Channel("livechat.visitor.{$this->visitorToken}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'livechat.widget.event';
    }
}
