<?php

namespace App\Services;

use App\Mail\MarketingCampaignMail;
use App\Models\Activity;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\EmailCampaign;
use App\Models\EmailCampaignRecipient;
use App\Models\EmailTemplate;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\Segment;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Throwable;

class EmailMarketingService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly WebhookService $webhooks,
    ) {}

    /**
     * Resolve subscribed contacts/leads matching the campaign's audience target.
     *
     * @param  array<int>|null  $manualContactIds
     * @return Collection<int, Contact>
     */
    public function resolveRecipients(EmailCampaign $campaign, ?array $manualContactIds = null): Collection
    {
        $baseQuery = Contact::withoutGlobalScopes()
            ->where('org_id', $campaign->org_id)
            ->whereNotNull('email')
            ->where('email', '!=', '')
            ->where('email_unsubscribed', false)
            ->with('company:id,name');

        if ($manualContactIds !== null && count($manualContactIds) > 0) {
            $baseQuery->whereIn('id', array_map('intval', $manualContactIds));
        } else {
            switch ($campaign->audience_filter) {
                case 'list':
                    if (! $campaign->contact_list_id) {
                        return collect();
                    }
                    $list = ContactList::withoutGlobalScopes()
                        ->where('org_id', $campaign->org_id)
                        ->find($campaign->contact_list_id);
                    if (! $list) {
                        return collect();
                    }
                    $memberIds = $list->subscribedContacts()->pluck('contacts.id')->all();
                    if (empty($memberIds)) {
                        return collect();
                    }
                    $baseQuery->whereIn('id', $memberIds);
                    break;

                case 'segment':
                    if (! $campaign->segment_id) {
                        return collect();
                    }
                    $segment = Segment::withoutGlobalScopes()
                        ->where('org_id', $campaign->org_id)
                        ->find($campaign->segment_id);
                    if (! $segment || $segment->entity_type !== 'contact') {
                        return collect();
                    }
                    $matchedIds = $segment->evaluateQuery()->pluck('contacts.id')->all();
                    if (empty($matchedIds)) {
                        return collect();
                    }
                    $baseQuery->whereIn('id', $matchedIds);
                    break;

                case 'all_contacts':
                    $baseQuery->where('is_lead', false);
                    break;

                case 'all_leads':
                    $baseQuery->where('is_lead', true);
                    break;

                case 'all_contacts_and_leads':
                    // Both contacts and leads
                    break;

                case 'manual':
                default:
                    return collect();
            }
        }

        // Deduplicate by lowercase email address within this campaign send
        return $baseQuery
            ->orderBy('id')
            ->get()
            ->unique(fn (Contact $c) => mb_strtolower(trim((string) $c->email)))
            ->values();
    }

    /**
     * Send an email marketing campaign to all resolved recipients and record tracking logs.
     *
     * @param  array<int>|null  $manualContactIds
     */
    public function sendCampaign(
        EmailCampaign $campaign,
        User $sender,
        ?array $manualContactIds = null
    ): EmailCampaign {
        PlatformSetting::applyRuntimeConfig();

        $org = Organization::query()->find($campaign->org_id);
        $orgName = $org?->name ?? 'ModrixCRM';
        $recipients = $this->resolveRecipients($campaign, $manualContactIds);

        $campaign->forceFill([
            'status' => 'sending',
            'total_recipients' => $recipients->count(),
            'sent_count' => 0,
            'failed_count' => 0,
        ])->save();

        $sentCount = 0;
        $failedCount = 0;

        foreach ($recipients as $contact) {
            $rendered = $this->renderCampaignCopy($campaign, $contact, $sender, $orgName);
            $trackingToken = Str::random(40);

            $recipientRow = EmailCampaignRecipient::withoutGlobalScopes()->create([
                'org_id' => $campaign->org_id,
                'email_campaign_id' => $campaign->id,
                'contact_id' => $contact->id,
                'recipient_email' => (string) $contact->email,
                'recipient_name' => $contact->name,
                'recipient_type' => $contact->is_lead ? 'lead' : 'contact',
                'tracking_token' => $trackingToken,
                'status' => 'pending',
            ]);

            try {
                Mail::to($contact->email, $contact->name)->send(
                    new MarketingCampaignMail(
                        emailSubject: $rendered['subject'],
                        emailBody: $rendered['body'],
                        organizationName: $orgName,
                        previewText: $campaign->preview_text,
                        fromName: $campaign->from_name ?: $orgName,
                        replyToEmail: $campaign->reply_to ?: $sender->email,
                        trackingPixelUrl: url("/email-marketing/track/open/{$trackingToken}"),
                        unsubscribeUrl: url("/email-marketing/unsubscribe/{$trackingToken}"),
                    )
                );

                $recipientRow->forceFill([
                    'status' => 'sent',
                    'sent_at' => now(),
                ])->save();

                Activity::withoutGlobalScopes()->create([
                    'org_id' => $campaign->org_id,
                    'actor_id' => $sender->id,
                    'contact_id' => $contact->id,
                    'type' => 'email',
                    'subject' => "[Campaign: {$campaign->name}] {$rendered['subject']}",
                    'body' => $rendered['body'],
                ]);

                $contact->forceFill(['last_contacted_at' => now()])->save();
                $sentCount++;
            } catch (Throwable $e) {
                $recipientRow->forceFill([
                    'status' => 'failed',
                    'error_message' => mb_substr($e->getMessage(), 0, 500),
                ])->save();
                $failedCount++;
            }
        }

        $finalStatus = ($recipients->isNotEmpty() && $sentCount === 0 && $failedCount > 0)
            ? 'failed'
            : 'sent';

        $campaign->forceFill([
            'status' => $finalStatus,
            'sent_at' => now(),
            'total_recipients' => $recipients->count(),
            'sent_count' => $sentCount,
            'failed_count' => $failedCount,
        ])->save();

        $this->audit->record('email_campaign.sent', 'email_campaign', $campaign->id, [
            'org_id' => $campaign->org_id,
            'name' => $campaign->name,
            'total_recipients' => $recipients->count(),
            'sent_count' => $sentCount,
            'failed_count' => $failedCount,
        ], $sender->id);

        $this->webhooks->dispatch('email_campaign.sent', [
            'campaign_id' => $campaign->id,
            'name' => $campaign->name,
            'sent_count' => $sentCount,
            'failed_count' => $failedCount,
        ]);

        return $campaign->fresh(['contactList:id,name,color', 'segment:id,name']);
    }

    /**
     * @return array{subject: string, body: string}
     */
    public function renderCampaignCopy(
        EmailCampaign $campaign,
        Contact $contact,
        User $sender,
        string $orgName
    ): array {
        $base = EmailTemplate::renderMergeFields(
            $campaign->subject,
            $campaign->body,
            $contact,
            $sender,
            null
        );

        $replaceOrg = static fn (string $text): string => (string) preg_replace(
            '/\{\{\s*organization\.name\s*\}\}/i',
            $orgName,
            $text
        );

        return [
            'subject' => $replaceOrg($base['subject']),
            'body' => $replaceOrg($base['body']),
        ];
    }
}
