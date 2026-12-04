<?php

namespace App\Http\Controllers;

use App\Models\AppNotification;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $orgId = TenantContext::id();
        $user = $request->user();
        abort_if(! $orgId || ! $user, 403, 'No active organization.');

        $baseQuery = AppNotification::query()
            ->where('user_id', $user->id);

        $notifications = (clone $baseQuery)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(30)
            ->get();

        $unreadCount = (clone $baseQuery)
            ->unread()
            ->count();

        return response()->json([
            'notifications' => $notifications,
            'unread_count' => $unreadCount,
        ]);
    }

    public function markRead(Request $request, int $id): JsonResponse
    {
        $orgId = TenantContext::id();
        $user = $request->user();
        abort_if(! $orgId || ! $user, 403, 'No active organization.');

        $notification = AppNotification::query()
            ->where('user_id', $user->id)
            ->findOrFail($id);

        if ($notification->read_at === null) {
            $notification->update(['read_at' => now()]);
        }

        $unreadCount = AppNotification::query()
            ->where('user_id', $user->id)
            ->unread()
            ->count();

        return response()->json([
            'notification' => $notification->fresh(),
            'unread_count' => $unreadCount,
        ]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $orgId = TenantContext::id();
        $user = $request->user();
        abort_if(! $orgId || ! $user, 403, 'No active organization.');

        AppNotification::query()
            ->where('user_id', $user->id)
            ->unread()
            ->update(['read_at' => now()]);

        return response()->json([
            'unread_count' => 0,
        ]);
    }
}
