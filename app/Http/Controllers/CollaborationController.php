<?php

namespace App\Http\Controllers;

use App\Events\ChatMessageSent;
use App\Models\ChatChannel;
use App\Models\ChatChannelMember;
use App\Models\ChatMessage;
use App\Models\Contact;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Models\WhatsAppConversation;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class CollaborationController extends Controller
{
    private const USER_SELECT = 'id,name,email,avatar_color,title';

    public function index(Request $request): Response
    {
        [$org, $chatSettings] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        $this->ensureDefaultGeneralChannel($org, $user);

        $channels = $this->visibleChannelsFor($org, $user);

        $requestedChannel = $request->query('channel');
        $activeChannelModel = null;

        if ($requestedChannel !== null && $requestedChannel !== '') {
            $activeChannelModel = $channels->first(function (ChatChannel $ch) use ($requestedChannel): bool {
                return (string) $ch->id === (string) $requestedChannel || $ch->slug === (string) $requestedChannel;
            });
        }

        if (! $activeChannelModel) {
            $activeChannelModel = $channels->first();
        }

        $messages = [];
        if ($activeChannelModel) {
            $this->ensureMemberAndMarkRead($org, $activeChannelModel, $user);
            $activeChannelModel->setAttribute('unread_count', 0);
            $activeChannelModel->loadCount('members');
            $activeChannelModel->load(['members.user:'.self::USER_SELECT]);

            $messages = $this->loadChannelMessages($activeChannelModel);
        }

        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        $whatsappAccount = WhatsAppAccount::query()->where('org_id', $org->id)->first();
        $whatsappConversations = WhatsAppConversation::query()
            ->where('org_id', $org->id)
            ->with([
                'contact:id,name,phone,email,company_id',
                'contact.company:id,name',
                'assignedUser:'.self::USER_SELECT,
                'latestMessage',
            ])
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->get();
        $whatsappContacts = Contact::query()
            ->where('org_id', $org->id)
            ->orderBy('name')
            ->get(['id', 'name', 'phone', 'email', 'company_id']);

        return Inertia::render('Collaboration/Index', [
            'channels' => $channels->values()->all(),
            'activeChannel' => $activeChannelModel,
            'messages' => $messages,
            'members' => $members,
            'chatSettings' => $chatSettings,
            'whatsappAccount' => $whatsappAccount,
            'whatsappConversations' => $whatsappConversations,
            'whatsappContacts' => $whatsappContacts,
            'whatsappWebhookUrl' => url("/webhooks/whatsapp/{$org->id}"),
            'platformWhatsappEnabled' => (bool) (PlatformSetting::whatsappConfig(true)['enabled'] ?? false),
            'echoConfig' => PlatformSetting::echoClientConfig(),
        ]);
    }

    public function messages(Request $request, ChatChannel $channel): JsonResponse
    {
        [$org] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        $this->authorizeChannelAccess($org, $channel, $user);

        $afterId = $request->integer('after_id');
        $search = trim((string) $request->query('search', ''));

        $messages = $this->loadChannelMessages($channel, $afterId > 0 ? $afterId : null, $search);

        return response()->json([
            'channel_id' => $channel->id,
            'messages' => $messages,
        ]);
    }

    public function storeChannel(Request $request): RedirectResponse|JsonResponse
    {
        [$org, $chatSettings] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'type' => ['nullable', 'string', Rule::in([
                ChatChannel::TYPE_CHANNEL,
                ChatChannel::TYPE_PRIVATE,
                ChatChannel::TYPE_ANNOUNCEMENT,
            ])],
            'description' => ['nullable', 'string', 'max:1000'],
            'member_ids' => ['nullable', 'array'],
            'member_ids.*' => ['integer'],
        ]);

        $type = $validated['type'] ?? ChatChannel::TYPE_CHANNEL;
        if ($type === ChatChannel::TYPE_PRIVATE && ! (bool) ($chatSettings['allow_private_channels'] ?? true)) {
            abort(403, 'Private channels are disabled by workspace settings.');
        }

        $name = trim($validated['name']);
        $slug = $this->generateUniqueSlug($org->id, $name);

        $channel = DB::transaction(function () use ($org, $user, $name, $slug, $type, $validated): ChatChannel {
            $channel = ChatChannel::create([
                'org_id' => $org->id,
                'name' => $name,
                'slug' => $slug,
                'type' => $type,
                'description' => isset($validated['description']) ? trim((string) $validated['description']) : null,
                'created_by' => $user->id,
                'is_archived' => false,
            ]);

            $orgUserIds = $org->users()->pluck('users.id')->map(fn ($id) => (int) $id)->all();

            if ($type === ChatChannel::TYPE_PRIVATE) {
                $requestedIds = collect($validated['member_ids'] ?? [])
                    ->map(fn ($id) => (int) $id)
                    ->filter(fn (int $id) => in_array($id, $orgUserIds, true))
                    ->push($user->id)
                    ->unique()
                    ->values()
                    ->all();
                $memberIds = $requestedIds;
            } else {
                $memberIds = collect($orgUserIds)->push($user->id)->unique()->values()->all();
            }

            $now = now();
            $rows = [];
            foreach ($memberIds as $memberId) {
                $rows[] = [
                    'org_id' => $org->id,
                    'channel_id' => $channel->id,
                    'user_id' => $memberId,
                    'role' => $memberId === $user->id ? 'owner' : 'member',
                    'last_read_at' => $memberId === $user->id ? $now : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
            if ($rows !== []) {
                ChatChannelMember::insert($rows);
            }

            return $channel;
        });

        $channel->loadCount('members');
        $channel->load(['members.user:'.self::USER_SELECT, 'latestMessage.user:'.self::USER_SELECT]);

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['channel' => $channel], 201);
        }

        return redirect()->route('chat.index', ['channel' => $channel->id]);
    }

    public function startDirect(Request $request): RedirectResponse|JsonResponse
    {
        [$org, $chatSettings] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        if (! (bool) ($chatSettings['allow_direct_messages'] ?? true)) {
            abort(403, 'Direct messages are disabled by workspace settings.');
        }

        $validated = $request->validate([
            'user_id' => ['required', 'integer'],
        ]);

        $targetUserId = (int) $validated['user_id'];
        $targetUser = $org->users()->where('users.id', $targetUserId)->first();
        abort_if(! $targetUser, 422, 'Selected user is not a member of this workspace.');

        $participantIds = $targetUserId === $user->id
            ? [$user->id]
            : [$user->id, $targetUserId];
        sort($participantIds);

        $existing = ChatChannel::query()
            ->where('type', ChatChannel::TYPE_DIRECT)
            ->where('is_archived', false)
            ->whereHas('members', fn ($q) => $q->where('user_id', $user->id))
            ->whereHas('members', fn ($q) => $q->where('user_id', $targetUserId))
            ->withCount('members')
            ->get()
            ->first(fn (ChatChannel $ch) => (int) $ch->members_count === count($participantIds));

        if ($existing) {
            if ($this->wantsJsonResponse($request)) {
                $existing->load(['members.user:'.self::USER_SELECT, 'latestMessage.user:'.self::USER_SELECT]);

                return response()->json(['channel' => $existing]);
            }

            return redirect()->route('chat.index', ['channel' => $existing->id]);
        }

        $channel = DB::transaction(function () use ($org, $user, $targetUser, $participantIds): ChatChannel {
            $slug = 'dm-'.implode('-', $participantIds);

            $channel = ChatChannel::create([
                'org_id' => $org->id,
                'name' => $targetUser->name,
                'slug' => $this->generateUniqueSlug($org->id, $slug),
                'type' => ChatChannel::TYPE_DIRECT,
                'description' => null,
                'created_by' => $user->id,
                'is_archived' => false,
            ]);

            $now = now();
            $rows = [];
            foreach ($participantIds as $participantId) {
                $rows[] = [
                    'org_id' => $org->id,
                    'channel_id' => $channel->id,
                    'user_id' => $participantId,
                    'role' => 'member',
                    'last_read_at' => $participantId === $user->id ? $now : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
            if ($rows !== []) {
                ChatChannelMember::insert($rows);
            }

            return $channel;
        });

        $channel->loadCount('members');
        $channel->load(['members.user:'.self::USER_SELECT, 'latestMessage.user:'.self::USER_SELECT]);

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['channel' => $channel], 201);
        }

        return redirect()->route('chat.index', ['channel' => $channel->id]);
    }

    public function storeMessage(Request $request, ChatChannel $channel): RedirectResponse|JsonResponse
    {
        [$org, $chatSettings] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        $this->authorizeChannelAccess($org, $channel, $user);

        $maxMb = max(1, (int) ($chatSettings['max_attachment_mb'] ?? 10));
        $maxKb = $maxMb * 1024;

        $validated = $request->validate([
            'body' => ['nullable', 'string', 'max:10000', 'required_without:attachment'],
            'parent_id' => ['nullable', 'integer'],
            'attachment' => ['nullable', 'file', "max:{$maxKb}"],
        ]);

        $attachments = null;
        if ($request->hasFile('attachment')) {
            if (! (bool) ($chatSettings['allow_file_attachments'] ?? true)) {
                abort(403, 'File attachments are disabled by workspace settings.');
            }

            $file = $request->file('attachment');
            $storedPath = $file->store("chat/{$org->id}", 'public');

            $attachments = [[
                'name' => $file->getClientOriginalName(),
                'url' => '/storage/'.ltrim((string) $storedPath, '/'),
                'size' => (int) $file->getSize(),
                'mime' => (string) ($file->getClientMimeType() ?: 'application/octet-stream'),
            ]];
        }

        $parentId = null;
        if (! empty($validated['parent_id'])) {
            $parentExists = ChatMessage::query()
                ->where('id', (int) $validated['parent_id'])
                ->where('channel_id', $channel->id)
                ->exists();
            if ($parentExists) {
                $parentId = (int) $validated['parent_id'];
            }
        }

        $body = trim((string) ($validated['body'] ?? ''));

        $message = ChatMessage::create([
            'org_id' => $org->id,
            'channel_id' => $channel->id,
            'user_id' => $user->id,
            'parent_id' => $parentId,
            'body' => $body,
            'attachments' => $attachments,
            'reactions' => null,
            'is_pinned' => false,
        ]);

        $this->ensureMemberAndMarkRead($org, $channel, $user);

        $message->load([
            'user:'.self::USER_SELECT,
            'parent:id,body,user_id',
            'parent.user:'.self::USER_SELECT,
        ]);

        try {
            broadcast(new ChatMessageSent($org->id, $channel->id, $message->toArray()))->toOthers();
        } catch (\Throwable) {
            // Safe fallback when broadcast server is not active
        }

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['message' => $message], 201);
        }

        return back();
    }

    public function updateMessage(Request $request, ChatMessage $message): RedirectResponse|JsonResponse
    {
        [$org, $chatSettings] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        if (! (bool) ($chatSettings['allow_message_edit'] ?? true)) {
            abort(403, 'Editing messages is disabled by workspace settings.');
        }

        abort_if((int) $message->org_id !== (int) $org->id, 404);
        abort_if((int) $message->user_id !== (int) $user->id, 403, 'You can only edit your own messages.');

        $validated = $request->validate([
            'body' => ['required', 'string', 'max:10000'],
        ]);

        $message->update([
            'body' => trim($validated['body']),
            'edited_at' => now(),
        ]);

        $message->load([
            'user:'.self::USER_SELECT,
            'parent:id,body,user_id',
            'parent.user:'.self::USER_SELECT,
        ]);

        try {
            broadcast(new ChatMessageSent($org->id, $channel->id, $message->toArray()))->toOthers();
        } catch (\Throwable) {
            // Safe fallback when broadcast server is not active
        }

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['message' => $message]);
        }

        return back();
    }

    public function destroyMessage(Request $request, ChatMessage $message): RedirectResponse|JsonResponse
    {
        [$org, $chatSettings] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        if (! (bool) ($chatSettings['allow_message_delete'] ?? true)) {
            abort(403, 'Deleting messages is disabled by workspace settings.');
        }

        abort_if((int) $message->org_id !== (int) $org->id, 404);

        $pivotRole = $org->users()->where('users.id', $user->id)->first()?->pivot?->role;
        $isOrgAdmin = in_array($pivotRole, ['owner', 'admin'], true);

        abort_if(
            (int) $message->user_id !== (int) $user->id && ! $isOrgAdmin,
            403,
            'You are not allowed to delete this message.'
        );

        $messageId = $message->id;
        $message->delete();

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['deleted' => true, 'id' => $messageId]);
        }

        return back();
    }

    public function togglePin(Request $request, ChatMessage $message): RedirectResponse|JsonResponse
    {
        [$org, $chatSettings] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        if (! (bool) ($chatSettings['allow_pinned_messages'] ?? true)) {
            abort(403, 'Pinned messages are disabled by workspace settings.');
        }

        abort_if((int) $message->org_id !== (int) $org->id, 404);
        $channel = $message->channel;
        abort_if(! $channel, 404);

        $this->authorizeChannelAccess($org, $channel, $user);

        $message->update([
            'is_pinned' => ! $message->is_pinned,
        ]);

        $message->load([
            'user:'.self::USER_SELECT,
            'parent:id,body,user_id',
            'parent.user:'.self::USER_SELECT,
        ]);

        try {
            broadcast(new ChatMessageSent($org->id, $channel->id, $message->toArray()))->toOthers();
        } catch (\Throwable) {
            // Safe fallback when broadcast server is not active
        }

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['message' => $message]);
        }

        return back();
    }

    public function toggleReaction(Request $request, ChatMessage $message): RedirectResponse|JsonResponse
    {
        [$org, $chatSettings] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        if (! (bool) ($chatSettings['allow_reactions'] ?? true)) {
            abort(403, 'Message reactions are disabled by workspace settings.');
        }

        abort_if((int) $message->org_id !== (int) $org->id, 404);
        $channel = $message->channel;
        abort_if(! $channel, 404);

        $this->authorizeChannelAccess($org, $channel, $user);

        $validated = $request->validate([
            'emoji' => ['required', 'string', 'max:16'],
        ]);

        $emoji = trim($validated['emoji']);
        $reactions = is_array($message->reactions) ? $message->reactions : [];
        $userIds = array_values(array_unique(array_map('intval', is_array($reactions[$emoji] ?? null) ? $reactions[$emoji] : [])));

        if (in_array($user->id, $userIds, true)) {
            $userIds = array_values(array_filter($userIds, fn (int $id) => $id !== $user->id));
        } else {
            $userIds[] = $user->id;
        }

        if ($userIds === []) {
            unset($reactions[$emoji]);
        } else {
            $reactions[$emoji] = $userIds;
        }

        $message->update([
            'reactions' => $reactions === [] ? null : $reactions,
        ]);

        $message->load([
            'user:'.self::USER_SELECT,
            'parent:id,body,user_id',
            'parent.user:'.self::USER_SELECT,
        ]);

        try {
            broadcast(new ChatMessageSent($org->id, $channel->id, $message->toArray()))->toOthers();
        } catch (\Throwable) {
            // Safe fallback when broadcast server is not active
        }

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['message' => $message]);
        }

        return back();
    }

    public function markRead(Request $request, ChatChannel $channel): RedirectResponse|JsonResponse
    {
        [$org] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        $this->authorizeChannelAccess($org, $channel, $user);
        $this->ensureMemberAndMarkRead($org, $channel, $user);

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['ok' => true, 'channel_id' => $channel->id]);
        }

        return back();
    }

    public function addMember(Request $request, ChatChannel $channel): RedirectResponse|JsonResponse
    {
        [$org] = $this->resolveOrgAndSettings();
        /** @var User $user */
        $user = $request->user();

        $this->authorizeChannelAccess($org, $channel, $user);

        $validated = $request->validate([
            'user_id' => ['required', 'integer'],
        ]);

        $targetUserId = (int) $validated['user_id'];
        $belongsToOrg = $org->users()->where('users.id', $targetUserId)->exists();
        abort_if(! $belongsToOrg, 422, 'Selected user is not a member of this workspace.');

        $member = ChatChannelMember::firstOrCreate(
            [
                'org_id' => $org->id,
                'channel_id' => $channel->id,
                'user_id' => $targetUserId,
            ],
            [
                'role' => 'member',
            ]
        );

        $member->load('user:'.self::USER_SELECT);

        if ($this->wantsJsonResponse($request)) {
            return response()->json(['member' => $member], 201);
        }

        return back();
    }

    /**
     * @return array{0: Organization, 1: array<string, mixed>}
     */
    private function resolveOrgAndSettings(): array
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $setup = $org->resolvedModuleSetup();
        abort_unless((bool) ($setup['modules']['collaboration'] ?? true), 404);

        $defaults = [
            'allow_direct_messages' => true,
            'allow_private_channels' => true,
            'allow_file_attachments' => true,
            'allow_message_edit' => true,
            'allow_message_delete' => true,
            'allow_reactions' => true,
            'allow_pinned_messages' => true,
            'max_attachment_mb' => 10,
            'retention_days' => 365,
        ];

        $saved = is_array($setup['collaboration'] ?? null) ? $setup['collaboration'] : [];

        return [$org, array_merge($defaults, $saved)];
    }

    private function ensureDefaultGeneralChannel(Organization $org, User $user): void
    {
        if (ChatChannel::query()->exists()) {
            return;
        }

        DB::transaction(function () use ($org, $user): void {
            if (ChatChannel::query()->exists()) {
                return;
            }

            $general = ChatChannel::create([
                'org_id' => $org->id,
                'name' => 'general',
                'slug' => 'general',
                'type' => ChatChannel::TYPE_CHANNEL,
                'description' => 'Company-wide updates and team discussion',
                'created_by' => $user->id,
                'is_archived' => false,
            ]);

            $memberIds = $org->users()->pluck('users.id')->map(fn ($id) => (int) $id)->push($user->id)->unique();
            $now = now();
            $rows = [];

            foreach ($memberIds as $memberId) {
                $rows[] = [
                    'org_id' => $org->id,
                    'channel_id' => $general->id,
                    'user_id' => $memberId,
                    'role' => $memberId === $user->id ? 'owner' : 'member',
                    'last_read_at' => $memberId === $user->id ? $now : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            if ($rows !== []) {
                ChatChannelMember::insert($rows);
            }
        });
    }

    /**
     * @return Collection<int, ChatChannel>
     */
    private function visibleChannelsFor(Organization $org, User $user): Collection
    {
        $channels = ChatChannel::query()
            ->where('is_archived', false)
            ->where(function ($q) use ($user): void {
                $q->whereIn('type', [ChatChannel::TYPE_CHANNEL, ChatChannel::TYPE_ANNOUNCEMENT])
                    ->orWhereHas('members', fn ($mq) => $mq->where('user_id', $user->id));
            })
            ->withCount('members')
            ->with([
                'members.user:'.self::USER_SELECT,
                'latestMessage.user:'.self::USER_SELECT,
            ])
            ->orderByRaw("CASE WHEN slug = 'general' THEN 0 WHEN type = 'announcement' THEN 1 WHEN type = 'channel' THEN 2 WHEN type = 'private' THEN 3 ELSE 4 END")
            ->orderBy('name')
            ->get();

        $memberships = ChatChannelMember::query()
            ->where('user_id', $user->id)
            ->whereIn('channel_id', $channels->pluck('id'))
            ->get()
            ->keyBy('channel_id');

        foreach ($channels as $channel) {
            $membership = $memberships->get($channel->id);
            $unreadQuery = ChatMessage::query()
                ->where('channel_id', $channel->id)
                ->where(function ($q) use ($user): void {
                    $q->whereNull('user_id')->orWhere('user_id', '!=', $user->id);
                });

            if ($membership && $membership->last_read_at !== null) {
                $unreadQuery->where('created_at', '>', $membership->last_read_at);
            }

            $channel->setAttribute('unread_count', $unreadQuery->count());
        }

        return $channels;
    }

    /**
     * @return array<int, ChatMessage>
     */
    private function loadChannelMessages(ChatChannel $channel, ?int $afterId = null, string $search = ''): array
    {
        $query = ChatMessage::query()
            ->where('channel_id', $channel->id)
            ->with([
                'user:'.self::USER_SELECT,
                'parent:id,body,user_id',
                'parent.user:'.self::USER_SELECT,
            ]);

        if ($afterId !== null && $afterId > 0) {
            $query->where('id', '>', $afterId)->orderBy('id');

            return $query->get()->all();
        }

        if ($search !== '') {
            $query->where('body', 'like', '%'.$search.'%');
        }

        return $query
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->reverse()
            ->values()
            ->all();
    }

    private function authorizeChannelAccess(Organization $org, ChatChannel $channel, User $user): void
    {
        abort_if((int) $channel->org_id !== (int) $org->id, 404);

        if (in_array($channel->type, [ChatChannel::TYPE_PRIVATE, ChatChannel::TYPE_DIRECT], true)) {
            $isMember = ChatChannelMember::query()
                ->where('channel_id', $channel->id)
                ->where('user_id', $user->id)
                ->exists();

            abort_unless($isMember, 403, 'You do not have access to this channel.');
        }
    }

    private function ensureMemberAndMarkRead(Organization $org, ChatChannel $channel, User $user): void
    {
        ChatChannelMember::updateOrCreate(
            [
                'org_id' => $org->id,
                'channel_id' => $channel->id,
                'user_id' => $user->id,
            ],
            [
                'last_read_at' => now(),
            ]
        );
    }

    private function generateUniqueSlug(int $orgId, string $name): string
    {
        $base = Str::slug($name);
        if ($base === '') {
            $base = 'channel';
        }
        $base = Str::limit($base, 120, '');

        $slug = $base;
        $counter = 2;

        while (ChatChannel::query()->where('org_id', $orgId)->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$counter;
            $counter++;
        }

        return $slug;
    }

    private function wantsJsonResponse(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
