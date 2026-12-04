<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\User;
use App\Support\TenantContext;
use Throwable;

class NotificationService
{
    /**
     * Create an in-app notification for a user within the current (or given) organization.
     * Never throws: notification failures must not break the calling request.
     */
    public function notify(
        User|int $user,
        string $type,
        string $title,
        ?string $body = null,
        ?string $url = null,
        ?int $orgId = null,
    ): ?AppNotification {
        $orgId ??= TenantContext::id();
        $userId = $user instanceof User ? $user->id : $user;

        if (! $orgId || ! $userId) {
            return null;
        }

        try {
            return AppNotification::withoutGlobalScopes()->create([
                'org_id' => $orgId,
                'user_id' => $userId,
                'type' => $type,
                'title' => mb_substr($title, 0, 255),
                'body' => $body,
                'url' => $url,
            ]);
        } catch (Throwable $e) {
            report($e);

            return null;
        }
    }
}
