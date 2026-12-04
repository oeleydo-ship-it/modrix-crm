<?php

namespace App\Services;

use App\Mail\ContactTemplateMail;
use App\Models\Activity;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\EmailTemplate;
use App\Models\Sequence;
use App\Models\SequenceEnrollment;
use App\Models\SequenceStep;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Mail;

class SequenceService
{
    /**
     * Process all due active sequence enrollments (optionally scoped by org and/or sequence).
     * Returns the number of sequence step emails sent.
     */
    public function processDueEnrollments(?int $orgId = null, ?int $sequenceId = null): int
    {
        $now = now();
        $sentCount = 0;

        $enrollments = SequenceEnrollment::withoutGlobalScopes()
            ->where('status', 'active')
            ->whereNotNull('next_send_at')
            ->where('next_send_at', '<=', $now)
            ->when($orgId !== null, fn ($q) => $q->where('org_id', $orgId))
            ->when($sequenceId !== null, fn ($q) => $q->where('sequence_id', $sequenceId))
            ->whereHas('sequence', fn ($q) => $q->withoutGlobalScopes()->where('active', true))
            ->with([
                'sequence' => fn ($q) => $q->withoutGlobalScopes()->with([
                    'organization.users',
                    'steps' => fn ($sq) => $sq->withoutGlobalScopes()->orderBy('step_order'),
                ]),
                'contact' => fn ($q) => $q->withoutGlobalScopes()->with(['company' => fn ($cq) => $cq->withoutGlobalScopes(), 'owner']),
                'enrolledBy',
            ])
            ->orderBy('next_send_at')
            ->get();

        foreach ($enrollments as $enrollment) {
            $sequence = $enrollment->sequence;
            $contact = $enrollment->contact;

            if (! $sequence || ! $contact) {
                continue;
            }

            if (! $contact->email) {
                $enrollment->forceFill([
                    'status' => 'bounced',
                    'next_send_at' => null,
                ])->save();

                continue;
            }

            /** @var Collection<int, SequenceStep> $steps */
            $steps = $sequence->steps->sortBy('step_order')->values();

            $step = $steps->firstWhere('step_order', $enrollment->current_step)
                ?? $steps->first(fn (SequenceStep $s) => $s->step_order >= $enrollment->current_step);

            if (! $step) {
                $enrollment->forceFill([
                    'status' => 'completed',
                    'next_send_at' => null,
                ])->save();

                Sequence::withoutGlobalScopes()
                    ->where('id', $sequence->id)
                    ->increment('completed_count');

                continue;
            }

            $sender = $enrollment->enrolledBy
                ?? $contact->owner
                ?? $sequence->organization?->users()->first()
                ?? new User([
                    'name' => 'ModrixCRM',
                    'email' => (string) config('mail.from.address', 'noreply@modrixcrm.io'),
                ]);

            $deal = Deal::withoutGlobalScopes()
                ->where('org_id', $enrollment->org_id)
                ->where('contact_id', $contact->id)
                ->latest('id')
                ->first();

            $rendered = EmailTemplate::renderMergeFields(
                subject: $step->subject,
                body: $step->body,
                contact: $contact,
                user: $sender,
                deal: $deal,
            );

            Mail::to($contact->email, $contact->name)->send(
                new ContactTemplateMail(
                    emailSubject: $rendered['subject'],
                    emailBody: $rendered['body'],
                    replyToEmail: $sender->email ?: null,
                    replyToName: $sender->name ?: null,
                )
            );

            Activity::withoutGlobalScopes()->create([
                'org_id' => $enrollment->org_id,
                'actor_id' => $sender->id ?? null,
                'contact_id' => $contact->id,
                'deal_id' => $deal?->id,
                'type' => 'email',
                'subject' => $rendered['subject'],
                'body' => $rendered['body'],
            ]);

            Contact::withoutGlobalScopes()
                ->where('id', $contact->id)
                ->update(['last_contacted_at' => $now]);

            $nextStep = $steps->first(fn (SequenceStep $s) => $s->step_order > $step->step_order);

            if ($nextStep) {
                $enrollment->forceFill([
                    'current_step' => $nextStep->step_order,
                    'last_sent_at' => $now,
                    'next_send_at' => $now->copy()->addDays((int) $nextStep->delay_days),
                ])->save();
            } else {
                $enrollment->forceFill([
                    'status' => 'completed',
                    'last_sent_at' => $now,
                    'next_send_at' => null,
                ])->save();

                Sequence::withoutGlobalScopes()
                    ->where('id', $sequence->id)
                    ->increment('completed_count');
            }

            $sentCount++;
        }

        return $sentCount;
    }
}
