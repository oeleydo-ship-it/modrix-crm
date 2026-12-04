<?php

use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('chat.org.{orgId}.channel.{channelId}', function (User $user, int $orgId): bool {
    return $user->organizations()->where('organizations.id', $orgId)->exists();
});

Broadcast::channel('chat.org.{orgId}.whatsapp', function (User $user, int $orgId): bool {
    return $user->organizations()->where('organizations.id', $orgId)->exists();
});

Broadcast::channel('chat.org.{orgId}.livechat', function (User $user, int $orgId): bool {
    return $user->organizations()->where('organizations.id', $orgId)->exists();
});
