<?php

namespace App\Http\Controllers;

use App\Models\Contact;
use App\Models\ContactList;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ContactListController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:1000'],
            'color' => ['nullable', 'string', 'max:20'],
            'audience_type' => ['nullable', Rule::in(ContactList::AUDIENCE_TYPES)],
            'contact_ids' => ['nullable', 'array'],
            'contact_ids.*' => ['integer', Rule::exists('contacts', 'id')->where('org_id', $orgId)],
        ]);

        $list = DB::transaction(function () use ($validated, $orgId, $request): ContactList {
            $list = ContactList::create([
                'org_id' => $orgId,
                'name' => trim($validated['name']),
                'description' => isset($validated['description']) ? trim((string) $validated['description']) ?: null : null,
                'color' => $validated['color'] ?? '#6366f1',
                'audience_type' => $validated['audience_type'] ?? 'all',
                'created_by' => $request->user()?->id,
            ]);

            if (! empty($validated['contact_ids'])) {
                $attach = [];
                foreach (array_unique(array_map('intval', $validated['contact_ids'])) as $cid) {
                    $attach[$cid] = [
                        'org_id' => $orgId,
                        'subscribed' => true,
                        'added_at' => now(),
                    ];
                }
                $list->contacts()->syncWithoutDetaching($attach);
            }

            return $list;
        });

        $list->loadCount(['contacts', 'subscribedContacts']);

        $this->audit->record('contact_list.created', 'contact_list', $list->id, [
            'name' => $list->name,
            'audience_type' => $list->audience_type,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'list' => $list,
                'message' => "Group \"{$list->name}\" created.",
            ], 201);
        }

        return redirect()->back()->with('success', "Contact group \"{$list->name}\" created.");
    }

    public function update(Request $request, ContactList $contactList): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contactList->org_id !== $orgId, 404);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:1000'],
            'color' => ['nullable', 'string', 'max:20'],
            'audience_type' => ['nullable', Rule::in(ContactList::AUDIENCE_TYPES)],
        ]);

        $contactList->update([
            'name' => trim($validated['name']),
            'description' => array_key_exists('description', $validated)
                ? (trim((string) $validated['description']) ?: null)
                : $contactList->description,
            'color' => $validated['color'] ?? $contactList->color,
            'audience_type' => $validated['audience_type'] ?? $contactList->audience_type,
        ]);

        $contactList->loadCount(['contacts', 'subscribedContacts']);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'list' => $contactList,
                'message' => "Group \"{$contactList->name}\" updated.",
            ]);
        }

        return redirect()->back()->with('success', "Contact group \"{$contactList->name}\" updated.");
    }

    public function destroy(Request $request, ContactList $contactList): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contactList->org_id !== $orgId, 404);

        $id = $contactList->id;
        $name = $contactList->name;
        $contactList->delete();

        $this->audit->record('contact_list.deleted', 'contact_list', $id, [
            'name' => $name,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'deleted_id' => $id,
                'message' => "Group \"{$name}\" deleted.",
            ]);
        }

        return redirect()->back()->with('success', "Contact group \"{$name}\" deleted.");
    }

    public function addMembers(Request $request, ContactList $contactList): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contactList->org_id !== $orgId, 404);

        $validated = $request->validate([
            'contact_ids' => ['required', 'array', 'min:1'],
            'contact_ids.*' => ['integer', Rule::exists('contacts', 'id')->where('org_id', $orgId)],
        ]);

        $attach = [];
        foreach (array_unique(array_map('intval', $validated['contact_ids'])) as $cid) {
            $attach[$cid] = [
                'org_id' => $orgId,
                'subscribed' => true,
                'added_at' => now(),
            ];
        }

        $contactList->contacts()->syncWithoutDetaching($attach);
        $contactList->loadCount(['contacts', 'subscribedContacts']);

        $count = count($attach);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'list' => $contactList,
                'added_count' => $count,
                'message' => "Added {$count} recipient(s) to \"{$contactList->name}\".",
            ]);
        }

        return redirect()->back()->with('success', "Added {$count} recipient(s) to \"{$contactList->name}\".");
    }

    public function removeMember(
        Request $request,
        ContactList $contactList,
        Contact $contact
    ): RedirectResponse|JsonResponse {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contactList->org_id !== $orgId || $contact->org_id !== $orgId, 404);

        $contactList->contacts()->detach($contact->id);
        $contactList->loadCount(['contacts', 'subscribedContacts']);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'list' => $contactList,
                'message' => "Removed {$contact->name} from \"{$contactList->name}\".",
            ]);
        }

        return redirect()->back()->with('success', "Removed {$contact->name} from \"{$contactList->name}\".");
    }

    public function toggleSubscription(
        Request $request,
        ContactList $contactList,
        Contact $contact
    ): RedirectResponse|JsonResponse {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contactList->org_id !== $orgId || $contact->org_id !== $orgId, 404);

        $pivot = $contactList->contacts()->where('contacts.id', $contact->id)->first()?->pivot;
        abort_if(! $pivot, 404);

        $next = ! (bool) $pivot->subscribed;
        $contactList->contacts()->updateExistingPivot($contact->id, [
            'subscribed' => $next,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['subscribed' => $next]);
        }

        return redirect()->back()->with('success', $next ? 'Marked subscribed.' : 'Marked unsubscribed.');
    }
}
