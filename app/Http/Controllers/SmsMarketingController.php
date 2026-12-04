<?php

namespace App\Http\Controllers;

use App\Models\Contact;
use App\Models\ContactList;
use App\Models\PlatformSetting;
use App\Models\SmsCampaign;
use App\Models\SmsLog;
use App\Services\SmsService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SmsMarketingController extends Controller
{
    public function index(): Response
    {
        $campaigns = SmsCampaign::query()
            ->with(['creator:id,name', 'contactList:id,name'])
            ->latest('id')
            ->get();

        $logs = SmsLog::query()
            ->with(['contact:id,name,phone,is_lead', 'campaign:id,name', 'sender:id,name'])
            ->latest('id')
            ->limit(100)
            ->get();

        $totalSent = SmsLog::query()->where('status', 'sent')->count();
        $totalFailed = SmsLog::query()->where('status', 'failed')->count();
        $totalLogs = $totalSent + $totalFailed;

        $contactLists = ContactList::query()
            ->withCount('contacts')
            ->orderBy('name')
            ->get(['id', 'name', 'audience_type']);

        $phoneContacts = Contact::query()
            ->with('company:id,name')
            ->whereNotNull('phone')
            ->where('phone', '!=', '')
            ->orderBy('name')
            ->limit(250)
            ->get(['id', 'company_id', 'name', 'phone', 'is_lead']);

        $smsCfg = PlatformSetting::smsConfig(true);

        return Inertia::render('SmsMarketing/Index', [
            'campaigns' => $campaigns,
            'logs' => $logs,
            'contactLists' => $contactLists,
            'phoneContacts' => $phoneContacts,
            'stats' => [
                'total_sent' => $totalSent,
                'total_failed' => $totalFailed,
                'delivery_rate' => $totalLogs > 0 ? round(($totalSent / $totalLogs) * 100, 1) : 100,
                'campaigns_count' => $campaigns->count(),
                'reachable_contacts' => Contact::query()->where('is_lead', false)->whereNotNull('phone')->where('phone', '!=', '')->count(),
                'reachable_leads' => Contact::query()->where('is_lead', true)->whereNotNull('phone')->where('phone', '!=', '')->count(),
            ],
            'smsGateway' => [
                'enabled' => (bool) ($smsCfg['enabled'] ?? false),
                'driver' => (string) ($smsCfg['driver'] ?? 'log'),
                'from_number' => (string) ($smsCfg['from_number'] ?? ''),
            ],
        ]);
    }

    public function storeCampaign(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'message' => ['required', 'string', 'max:1600'],
            'audience_type' => ['required', 'in:all_contacts,all_leads,contact_list'],
            'contact_list_id' => ['nullable', 'integer', 'exists:contact_lists,id'],
        ]);

        if ($validated['audience_type'] === 'contact_list' && empty($validated['contact_list_id'])) {
            return redirect()->back()->withErrors(['contact_list_id' => 'Please select a contact list.']);
        }

        $campaign = SmsCampaign::create([
            'org_id' => $orgId,
            'created_by' => $request->user()?->id,
            'name' => trim($validated['name']),
            'message' => trim($validated['message']),
            'audience_type' => $validated['audience_type'],
            'contact_list_id' => $validated['audience_type'] === 'contact_list' ? $validated['contact_list_id'] : null,
            'status' => 'draft',
        ]);

        return redirect()->back()->with('success', "SMS campaign \"{$campaign->name}\" created.");
    }

    public function updateCampaign(Request $request, SmsCampaign $campaign): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'message' => ['required', 'string', 'max:1600'],
            'audience_type' => ['required', 'in:all_contacts,all_leads,contact_list'],
            'contact_list_id' => ['nullable', 'integer', 'exists:contact_lists,id'],
        ]);

        $campaign->update([
            'name' => trim($validated['name']),
            'message' => trim($validated['message']),
            'audience_type' => $validated['audience_type'],
            'contact_list_id' => $validated['audience_type'] === 'contact_list' ? $validated['contact_list_id'] : null,
        ]);

        return redirect()->back()->with('success', "SMS campaign \"{$campaign->name}\" updated.");
    }

    public function sendCampaign(Request $request, SmsCampaign $campaign, SmsService $sms): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $campaign->org_id !== $orgId, 404);

        $recipients = match ($campaign->audience_type) {
            'all_leads' => Contact::query()
                ->with('company:id,name')
                ->where('is_lead', true)
                ->whereNotNull('phone')
                ->where('phone', '!=', '')
                ->get(),
            'contact_list' => $campaign->contact_list_id
                ? Contact::query()
                    ->with('company:id,name')
                    ->whereHas('contactLists', fn ($q) => $q->where('contact_lists.id', $campaign->contact_list_id))
                    ->whereNotNull('phone')
                    ->where('phone', '!=', '')
                    ->get()
                : collect(),
            default => Contact::query()
                ->with('company:id,name')
                ->where('is_lead', false)
                ->whereNotNull('phone')
                ->where('phone', '!=', '')
                ->get(),
        };

        if ($recipients->isEmpty()) {
            return redirect()->back()->with('error', 'No recipients with a valid phone number were found for this audience.');
        }

        $campaign->update([
            'status' => 'sending',
            'total_recipients' => $recipients->count(),
        ]);

        $sentCount = 0;
        $failedCount = 0;

        foreach ($recipients as $contact) {
            $renderedMessage = str_replace(
                ['{{name}}', '{{company}}'],
                [$contact->name ?? '', $contact->company?->name ?? ''],
                $campaign->message,
            );

            $log = $sms->send(
                toPhone: (string) $contact->phone,
                message: $renderedMessage,
                orgId: $orgId,
                contactId: $contact->id,
                campaignId: $campaign->id,
                sentBy: $request->user()?->id,
                throwOnError: false,
            );

            if ($log->status === 'sent') {
                $sentCount++;
            } else {
                $failedCount++;
            }
        }

        $campaign->update([
            'status' => $sentCount > 0 ? 'sent' : 'failed',
            'sent_count' => $sentCount,
            'failed_count' => $failedCount,
            'sent_at' => now(),
        ]);

        return redirect()->back()->with(
            $sentCount > 0 ? 'success' : 'error',
            "SMS campaign \"{$campaign->name}\" finished: {$sentCount} sent, {$failedCount} failed.",
        );
    }

    public function destroyCampaign(SmsCampaign $campaign): RedirectResponse
    {
        $name = $campaign->name;
        $campaign->delete();

        return redirect()->back()->with('success', "SMS campaign \"{$name}\" deleted.");
    }

    public function quickSend(Request $request, SmsService $sms): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403);

        $validated = $request->validate([
            'contact_id' => ['nullable', 'integer'],
            'to_phone' => ['nullable', 'string', 'max:40'],
            'message' => ['required', 'string', 'max:1600'],
        ]);

        $contact = null;
        if (! empty($validated['contact_id'])) {
            $contact = Contact::query()->findOrFail((int) $validated['contact_id']);
        }

        $toPhone = trim((string) ($validated['to_phone'] ?? ''));
        if ($toPhone === '' && $contact) {
            $toPhone = (string) ($contact->phone ?? '');
        }

        if ($toPhone === '') {
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json(['message' => 'A phone number is required to send an SMS.'], 422);
            }

            return redirect()->back()->with('error', 'A phone number is required to send an SMS.');
        }

        $log = $sms->send(
            toPhone: $toPhone,
            message: trim($validated['message']),
            orgId: $orgId,
            contactId: $contact?->id,
            campaignId: null,
            sentBy: $request->user()?->id,
            throwOnError: false,
        );

        if ($log->status === 'failed') {
            $errMsg = $log->error_message ?: 'Failed to send SMS.';
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json(['message' => $errMsg, 'log' => $log], 422);
            }

            return redirect()->back()->with('error', $errMsg);
        }

        $recipientLabel = $contact ? $contact->name : $log->to_phone;
        $successMsg = "SMS sent to {$recipientLabel}.";

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['message' => $successMsg, 'log' => $log]);
        }

        return redirect()->back()->with('success', $successMsg);
    }
}
