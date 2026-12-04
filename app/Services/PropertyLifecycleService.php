<?php

namespace App\Services;

use App\Models\Deal;
use App\Models\Organization;
use App\Models\Property;
use App\Models\PropertyActivity;
use App\Models\PropertyAgreement;
use App\Models\PropertyOwner;
use App\Models\PropertyPayment;
use App\Models\PropertyOffer;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PropertyLifecycleService
{
    public function __construct(
        private readonly NotificationService $notifications,
    ) {}

    /**
     * Activate a rental/lease agreement, prevent conflicting active agreements on the same property,
     * mark property as Occupied ('leased'), sync tenant & dates, generate scheduled payments,
     * log activity, and send notification.
     */
    public function activateAgreement(PropertyAgreement $agreement, ?int $actorUserId = null): PropertyAgreement
    {
        return DB::transaction(function () use ($agreement, $actorUserId): PropertyAgreement {
            $property = Property::query()->lockForUpdate()->findOrFail($agreement->property_id);

            $conflicting = PropertyAgreement::query()
                ->where('property_id', $property->id)
                ->where('id', '!=', $agreement->id)
                ->when($agreement->parent_agreement_id, fn ($q) => $q->where('id', '!=', $agreement->parent_agreement_id))
                ->whereIn('status', PropertyAgreement::ACTIVE_STATUSES)
                ->first();

            if ($conflicting) {
                throw ValidationException::withMessages([
                    'agreement' => "Property {$property->code} already has an active agreement ({$conflicting->agreement_number}). Terminate or renew the existing agreement first.",
                ]);
            }

            $startDate = Carbon::parse($agreement->start_date)->startOfDay();
            $endDate = Carbon::parse($agreement->end_date)->startOfDay();
            $nextRenewal = $agreement->next_renewal_date
                ? Carbon::parse($agreement->next_renewal_date)->startOfDay()
                : $endDate->copy();

            $daysRemaining = (int) Carbon::today()->diffInDays($endDate, false);
            $activeStatus = ($daysRemaining >= 0 && $daysRemaining <= 60) ? 'expiring_soon' : 'active';

            $agreement->update([
                'status' => $activeStatus,
                'next_renewal_date' => $nextRenewal->toDateString(),
                'landlord_company_id' => $agreement->landlord_company_id ?? $property->owner_company_id,
                'landlord_contact_id' => $agreement->landlord_contact_id ?? $property->owner_contact_id,
            ]);

            $monthlyEquivalent = $agreement->monthlyEquivalentAmount();

            $propertyUpdate = [
                'status' => 'leased',
                'tenant_contact_id' => $agreement->tenant_contact_id,
                'current_agreement_id' => $agreement->id,
                'rented_at' => $startDate->toDateString(),
                'lease_start_date' => $startDate->toDateString(),
                'lease_end_date' => $endDate->toDateString(),
                'next_renewal_date' => $nextRenewal->toDateString(),
                'monthly_rent' => $monthlyEquivalent > 0 ? $monthlyEquivalent : $property->monthly_rent,
                'rental_frequency' => $agreement->payment_frequency ?: $property->rental_frequency,
            ];

            if ($agreement->rental_type === 'lease') {
                $propertyUpdate['is_for_lease'] = true;
                $propertyUpdate['lease_amount'] = $agreement->rental_amount;
                $propertyUpdate['lease_frequency'] = $agreement->payment_frequency;
                $propertyUpdate['lease_duration_months'] = $agreement->duration_months;
            }

            if ($agreement->security_deposit !== null) {
                $propertyUpdate['security_deposit'] = $agreement->security_deposit;
            }

            $property->update($propertyUpdate);

            $this->generatePaymentSchedule($agreement);

            PropertyActivity::create([
                'org_id' => $property->org_id,
                'property_id' => $property->id,
                'user_id' => $actorUserId ?? $property->agent_user_id,
                'contact_id' => $agreement->tenant_contact_id,
                'activity_type' => 'lease',
                'status' => 'completed',
                'title' => "Agreement {$agreement->agreement_number} (v{$agreement->version}) activated",
                'scheduled_at' => now(),
                'cost' => $agreement->rental_amount,
                'notes' => "Property marked as Occupied from {$startDate->toDateString()} to {$endDate->toDateString()}.",
            ]);

            $notifyTarget = $actorUserId ?? $property->agent_user_id;
            if ($notifyTarget) {
                $this->notifications->notify(
                    $notifyTarget,
                    'property.agreement_activated',
                    "Agreement {$agreement->agreement_number} Activated",
                    "Property {$property->code} ({$property->name}) is now occupied under agreement {$agreement->agreement_number}.",
                    "/properties/{$property->id}",
                    $property->org_id
                );
            }

            return $agreement->fresh(['tenantContact', 'tenantCompany', 'landlordContact', 'landlordCompany', 'payments']);
        });
    }

    /**
     * Renew an existing agreement without overwriting historical record:
     * marks old agreement 'renewed', creates a new linked PropertyAgreement (parent_agreement_id, version + 1),
     * activates it, keeps property Occupied, and generates new payment schedule.
     *
     * @param  array<string, mixed>  $data
     */
    public function renewAgreement(PropertyAgreement $oldAgreement, array $data, ?int $actorUserId = null): PropertyAgreement
    {
        return DB::transaction(function () use ($oldAgreement, $data, $actorUserId): PropertyAgreement {
            $property = Property::query()->lockForUpdate()->findOrFail($oldAgreement->property_id);

            $oldEnd = $oldAgreement->end_date ? Carbon::parse($oldAgreement->end_date) : Carbon::today();
            $startDate = ! empty($data['start_date'])
                ? Carbon::parse((string) $data['start_date'])->startOfDay()
                : $oldEnd->copy()->addDay()->startOfDay();

            $durationMonths = max(1, (int) ($data['duration_months'] ?? $oldAgreement->duration_months ?? 12));
            $endDate = ! empty($data['end_date'])
                ? Carbon::parse((string) $data['end_date'])->startOfDay()
                : $startDate->copy()->addMonths($durationMonths)->subDay();

            $nextRenewalDate = ! empty($data['next_renewal_date'])
                ? Carbon::parse((string) $data['next_renewal_date'])->toDateString()
                : $endDate->toDateString();

            $oldAgreement->update([
                'status' => 'renewed',
            ]);

            $newVersion = ((int) $oldAgreement->version) + 1;

            $newAgreement = PropertyAgreement::create([
                'org_id' => $oldAgreement->org_id,
                'property_id' => $property->id,
                'parent_agreement_id' => $oldAgreement->id,
                'version' => $newVersion,
                'landlord_company_id' => $data['landlord_company_id'] ?? $oldAgreement->landlord_company_id ?? $property->owner_company_id,
                'landlord_contact_id' => $data['landlord_contact_id'] ?? $oldAgreement->landlord_contact_id ?? $property->owner_contact_id,
                'tenant_company_id' => $data['tenant_company_id'] ?? $oldAgreement->tenant_company_id,
                'tenant_contact_id' => $data['tenant_contact_id'] ?? $oldAgreement->tenant_contact_id,
                'rental_type' => $data['rental_type'] ?? $oldAgreement->rental_type ?? 'rent',
                'rental_amount' => $data['rental_amount'] ?? $oldAgreement->rental_amount,
                'currency' => $data['currency'] ?? $oldAgreement->currency ?? $property->currency ?? 'USD',
                'payment_frequency' => $data['payment_frequency'] ?? $oldAgreement->payment_frequency ?? 'monthly',
                'security_deposit' => array_key_exists('security_deposit', $data)
                    ? $data['security_deposit']
                    : $oldAgreement->security_deposit,
                'start_date' => $startDate->toDateString(),
                'end_date' => $endDate->toDateString(),
                'duration_months' => $durationMonths,
                'payment_due_day' => (int) ($data['payment_due_day'] ?? $oldAgreement->payment_due_day ?? 1),
                'next_renewal_date' => $nextRenewalDate,
                'status' => 'draft',
                'renewal_terms' => $data['renewal_terms'] ?? $oldAgreement->renewal_terms,
                'additional_conditions' => $data['additional_conditions'] ?? $oldAgreement->additional_conditions,
                'notes' => $data['notes'] ?? "Renewal of {$oldAgreement->agreement_number} (v{$oldAgreement->version})",
            ]);

            $activated = $this->activateAgreement($newAgreement, $actorUserId);

            PropertyActivity::create([
                'org_id' => $property->org_id,
                'property_id' => $property->id,
                'user_id' => $actorUserId ?? $property->agent_user_id,
                'contact_id' => $activated->tenant_contact_id,
                'activity_type' => 'renewal',
                'status' => 'completed',
                'title' => "Agreement renewed: {$oldAgreement->agreement_number} → {$activated->agreement_number} (v{$activated->version})",
                'scheduled_at' => now(),
                'cost' => $activated->rental_amount,
                'notes' => $data['renewal_terms'] ?? $data['notes'] ?? null,
            ]);

            return $activated;
        });
    }

    /**
     * Terminate an agreement or record tenant vacating.
     * If no other active agreement exists for the property, resets property status to 'available'
     * and clears current tenant fields while preserving historical agreements.
     *
     * @param  array<string, mixed>  $data
     */
    public function terminateAgreement(PropertyAgreement $agreement, array $data = [], ?int $actorUserId = null): PropertyAgreement
    {
        return DB::transaction(function () use ($agreement, $data, $actorUserId): PropertyAgreement {
            $property = Property::query()->lockForUpdate()->findOrFail($agreement->property_id);

            $targetStatus = in_array($data['status'] ?? 'terminated', ['terminated', 'expired'], true)
                ? $data['status']
                : 'terminated';
            $vacatedAt = ! empty($data['vacated_at'])
                ? Carbon::parse((string) $data['vacated_at'])->toDateString()
                : Carbon::today()->toDateString();

            $agreement->update([
                'status' => $targetStatus,
                'terminated_at' => now(),
                'vacated_at' => $vacatedAt,
                'termination_reason' => $data['termination_reason'] ?? $agreement->termination_reason,
            ]);

            // Cancel future pending payments due after the vacating date
            PropertyPayment::query()
                ->where('agreement_id', $agreement->id)
                ->where('status', 'pending')
                ->whereDate('due_date', '>', $vacatedAt)
                ->update(['status' => 'cancelled']);

            $otherActive = PropertyAgreement::query()
                ->where('property_id', $property->id)
                ->where('id', '!=', $agreement->id)
                ->whereIn('status', PropertyAgreement::ACTIVE_STATUSES)
                ->latest('start_date')
                ->first();

            if ($otherActive) {
                $property->update([
                    'status' => 'leased',
                    'tenant_contact_id' => $otherActive->tenant_contact_id,
                    'current_agreement_id' => $otherActive->id,
                    'lease_start_date' => $otherActive->start_date,
                    'lease_end_date' => $otherActive->end_date,
                    'next_renewal_date' => $otherActive->next_renewal_date ?? $otherActive->end_date,
                ]);
            } else {
                $property->update([
                    'status' => $property->status === 'sold' ? 'sold' : 'available',
                    'tenant_contact_id' => null,
                    'current_agreement_id' => null,
                    'rented_at' => null,
                    'lease_start_date' => null,
                    'lease_end_date' => null,
                    'next_renewal_date' => null,
                ]);
            }

            PropertyActivity::create([
                'org_id' => $property->org_id,
                'property_id' => $property->id,
                'user_id' => $actorUserId ?? $property->agent_user_id,
                'contact_id' => $agreement->tenant_contact_id,
                'activity_type' => 'termination',
                'status' => 'completed',
                'title' => "Agreement {$agreement->agreement_number} {$targetStatus} (Tenant vacated {$vacatedAt})",
                'scheduled_at' => now(),
                'notes' => $data['termination_reason'] ?? null,
            ]);

            $notifyTarget = $actorUserId ?? $property->agent_user_id;
            if ($notifyTarget) {
                $this->notifications->notify(
                    $notifyTarget,
                    'property.agreement_terminated',
                    "Agreement {$agreement->agreement_number} ".ucfirst($targetStatus),
                    "Property {$property->code} ({$property->name}) is now available.",
                    "/properties/{$property->id}",
                    $property->org_id
                );
            }

            return $agreement->fresh();
        });
    }

    /**
     * Complete a property sale: marks offer completed, updates property status & sale_status to 'sold',
     * sets buyer_contact_id, sold_price, sold_at, optionally updates ownership/deal, logs activity, and notifies.
     *
     * @param  array<string, mixed>  $data
     */
    public function completeSale(Property $property, array $data, ?int $actorUserId = null): Property
    {
        return DB::transaction(function () use ($property, $data, $actorUserId): Property {
            $property = Property::query()->lockForUpdate()->findOrFail($property->id);

            $soldPrice = isset($data['sold_price']) && $data['sold_price'] !== ''
                ? (float) $data['sold_price']
                : (float) ($property->asking_price ?? 0);
            $soldAt = ! empty($data['sold_at'])
                ? Carbon::parse((string) $data['sold_at'])->toDateString()
                : Carbon::today()->toDateString();
            $buyerContactId = $data['buyer_contact_id'] ?? $property->buyer_contact_id;
            $buyerCompanyId = $data['buyer_company_id'] ?? null;
            $dealId = $data['deal_id'] ?? null;

            $offer = null;
            if (! empty($data['offer_id'])) {
                $offer = PropertyOffer::query()
                    ->where('property_id', $property->id)
                    ->find($data['offer_id']);
            }

            if ($offer) {
                $buyerContactId = $buyerContactId ?? $offer->buyer_contact_id;
                $buyerCompanyId = $buyerCompanyId ?? $offer->buyer_company_id;
                $dealId = $dealId ?? $offer->deal_id;
                $soldPrice = $soldPrice > 0 ? $soldPrice : (float) ($offer->negotiated_amount ?? $offer->offer_amount);

                $offer->update([
                    'status' => 'completed',
                    'negotiated_amount' => $soldPrice,
                    'completed_at' => $soldAt,
                    'buyer_contact_id' => $buyerContactId,
                    'buyer_company_id' => $buyerCompanyId,
                    'deal_id' => $dealId,
                ]);
            } elseif ($soldPrice > 0 || $buyerContactId || $buyerCompanyId) {
                $offer = PropertyOffer::create([
                    'org_id' => $property->org_id,
                    'property_id' => $property->id,
                    'buyer_company_id' => $buyerCompanyId,
                    'buyer_contact_id' => $buyerContactId,
                    'deal_id' => $dealId,
                    'agent_user_id' => $actorUserId ?? $property->agent_user_id,
                    'offer_amount' => $property->asking_price ?: $soldPrice,
                    'negotiated_amount' => $soldPrice,
                    'currency' => $property->currency ?: 'USD',
                    'status' => 'completed',
                    'offered_at' => $soldAt,
                    'completed_at' => $soldAt,
                    'notes' => $data['notes'] ?? 'Direct sale completion',
                ]);
            }

            $property->update([
                'status' => 'sold',
                'sale_status' => 'sold',
                'buyer_contact_id' => $buyerContactId,
                'sold_price' => $soldPrice,
                'sold_at' => $soldAt,
            ]);

            if (! empty($data['transfer_ownership']) && ($buyerContactId || $buyerCompanyId)) {
                PropertyOwner::query()
                    ->where('property_id', $property->id)
                    ->where('is_current', true)
                    ->update([
                        'is_current' => false,
                        'is_primary' => false,
                        'end_date' => $soldAt,
                    ]);

                PropertyOwner::create([
                    'org_id' => $property->org_id,
                    'property_id' => $property->id,
                    'company_id' => $buyerCompanyId,
                    'contact_id' => $buyerContactId,
                    'ownership_type' => 'sole_owner',
                    'ownership_percentage' => 100,
                    'start_date' => $soldAt,
                    'is_primary' => true,
                    'is_current' => true,
                    'notes' => 'Transferred upon sale completion',
                ]);

                $property->update([
                    'owner_company_id' => $buyerCompanyId,
                    'owner_contact_id' => $buyerContactId,
                ]);
            }

            if ($dealId) {
                Deal::query()
                    ->where('org_id', $property->org_id)
                    ->where('id', $dealId)
                    ->update([
                        'stage' => 'won',
                        'probability' => 100,
                        'value' => $soldPrice > 0 ? $soldPrice : DB::raw('value'),
                    ]);
            }

            PropertyActivity::create([
                'org_id' => $property->org_id,
                'property_id' => $property->id,
                'user_id' => $actorUserId ?? $property->agent_user_id,
                'contact_id' => $buyerContactId,
                'activity_type' => 'sale',
                'status' => 'completed',
                'title' => "Property {$property->code} marked as Sold",
                'scheduled_at' => now(),
                'cost' => $soldPrice,
                'notes' => $data['notes'] ?? null,
            ]);

            $notifyTarget = $actorUserId ?? $property->agent_user_id;
            if ($notifyTarget) {
                $this->notifications->notify(
                    $notifyTarget,
                    'property.sold',
                    "Property {$property->code} Sold",
                    "{$property->name} was marked as sold for {$property->currency} ".number_format($soldPrice, 2).'.',
                    "/properties/{$property->id}",
                    $property->org_id
                );
            }

            return $property->fresh();
        });
    }

    /**
     * Auto-generate scheduled PropertyPayment rows for an active agreement based on its payment_frequency.
     */
    public function generatePaymentSchedule(PropertyAgreement $agreement): void
    {
        if (PropertyPayment::query()->where('agreement_id', $agreement->id)->exists()) {
            return;
        }

        $start = Carbon::parse($agreement->start_date)->startOfDay();
        $end = Carbon::parse($agreement->end_date)->startOfDay();
        $amount = (float) ($agreement->rental_amount ?? 0);
        if ($amount <= 0) {
            return;
        }

        $stepMonths = match ($agreement->payment_frequency) {
            'yearly' => 12,
            'semi_annual' => 6,
            'quarterly' => 3,
            default => 1,
        };

        $durationMonths = max(1, (int) ($agreement->duration_months ?: max(1, $start->diffInMonths($end) ?: 12)));
        $installments = max(1, (int) ceil($durationMonths / $stepMonths));
        $dueDay = max(1, min(28, (int) ($agreement->payment_due_day ?: $start->day)));
        $today = Carbon::today();

        // Prorate first partial month when monthly billing is anchored to a different due day (e.g. start Nov 25, due day 1 -> Nov 25..Dec 1 = 6/30 days)
        $isProratedMonthly = $agreement->payment_frequency === 'monthly' && $start->day !== $dueDay;
        $nextBillingDate = null;
        if ($isProratedMonthly) {
            if ($start->day < $dueDay) {
                $nextBillingDate = $start->copy()->day(min($dueDay, $start->daysInMonth));
            } else {
                $nextMonth = $start->copy()->addMonthNoOverflow();
                $nextBillingDate = $nextMonth->copy()->day(min($dueDay, $nextMonth->daysInMonth));
            }
        }

        for ($i = 0; $i < $installments; $i++) {
            if ($isProratedMonthly && $nextBillingDate) {
                if ($i === 0) {
                    $cursor = $start->copy();
                } else {
                    $cursor = $nextBillingDate->copy()->addMonthsNoOverflow($i - 1);
                    $cursor->day(min($dueDay, $cursor->daysInMonth));
                }
            } else {
                $cursor = $start->copy()->addMonths($i * $stepMonths);
                if ($i > 0) {
                    $cursor->day(min($dueDay, $cursor->daysInMonth));
                }
            }

            if ($cursor->gt($end) && $i > 0) {
                break;
            }

            $installmentAmount = $amount;
            $note = 'Installment #'.($i + 1)." for {$agreement->agreement_number}";
            if ($isProratedMonthly && $nextBillingDate && $i === 0) {
                $daysCovered = max(1, (int) $start->diffInDays($nextBillingDate));
                $daysInMonth = max(28, $start->daysInMonth);
                $installmentAmount = round($amount * ($daysCovered / $daysInMonth), 2);
                $note = "Prorated installment #1 ({$daysCovered}/{$daysInMonth} days) for {$agreement->agreement_number}";
            }

            $status = $cursor->lt($today) ? 'overdue' : 'pending';

            PropertyPayment::create([
                'org_id' => $agreement->org_id,
                'property_id' => $agreement->property_id,
                'agreement_id' => $agreement->id,
                'tenant_contact_id' => $agreement->tenant_contact_id,
                'amount_due' => $installmentAmount,
                'amount_paid' => 0,
                'currency' => $agreement->currency ?: 'USD',
                'due_date' => $cursor->toDateString(),
                'status' => $status,
                'notes' => $note,
            ]);
        }
    }

    /**
     * Evaluate renewal reminders (90/60/30/7 days configurable) and overdue payment statuses for an organization.
     *
     * @return array{
     *     reminder_days: array<int, int>,
     *     expiring_agreements: array<int, array<string, mixed>>,
     *     overdue_payments_count: int
     * }
     */
    public function evaluateReminders(Organization $org): array
    {
        $propertySetup = $org->resolvedModuleSetup()['properties'] ?? Organization::defaultModuleSetup()['properties'];
        $rawDays = $propertySetup['renewal_reminder_days'] ?? [90, 60, 30, 7];
        $reminderDays = is_array($rawDays)
            ? array_values(array_unique(array_filter(array_map('intval', $rawDays), fn (int $d) => $d > 0)))
            : [90, 60, 30, 7];

        if ($reminderDays === []) {
            $reminderDays = [90, 60, 30, 7];
        }
        rsort($reminderDays);
        $maxWindow = max($reminderDays);
        $today = Carbon::today();

        // Mark pending payments whose due_date has passed as overdue
        PropertyPayment::query()
            ->where('org_id', $org->id)
            ->where('status', 'pending')
            ->whereDate('due_date', '<', $today)
            ->update(['status' => 'overdue']);

        // Update active agreements entering the expiry window
        $cutoff = $today->copy()->addDays($maxWindow);
        $activeAgreements = PropertyAgreement::query()
            ->with(['property:id,code,name,currency', 'tenantContact:id,name,email,phone'])
            ->where('org_id', $org->id)
            ->whereIn('status', PropertyAgreement::ACTIVE_STATUSES)
            ->whereDate('end_date', '<=', $cutoff)
            ->orderBy('end_date')
            ->get();

        $expiringList = [];
        foreach ($activeAgreements as $agr) {
            $end = Carbon::parse($agr->end_date)->startOfDay();
            $daysLeft = (int) $today->diffInDays($end, false);

            if ($daysLeft < 0 && $agr->status !== 'expired') {
                $agr->update(['status' => 'expired']);
            } elseif ($daysLeft >= 0 && $daysLeft <= 60 && $agr->status === 'active') {
                $agr->update(['status' => 'expiring_soon']);
            }

            $matchedInterval = null;
            foreach ($reminderDays as $interval) {
                if ($daysLeft <= $interval) {
                    $matchedInterval = $interval;
                }
            }

            $expiringList[] = [
                'agreement_id' => $agr->id,
                'agreement_number' => $agr->agreement_number,
                'property_id' => $agr->property_id,
                'property_code' => $agr->property?->code,
                'property_name' => $agr->property?->name,
                'tenant_name' => $agr->tenantContact?->name,
                'end_date' => $end->toDateString(),
                'days_remaining' => $daysLeft,
                'is_overdue' => $daysLeft < 0,
                'reminder_bucket' => $matchedInterval,
                'rental_amount' => (float) $agr->rental_amount,
                'payment_frequency' => $agr->payment_frequency,
                'currency' => $agr->currency ?: ($agr->property?->currency ?? 'USD'),
            ];
        }

        $overdueCount = PropertyPayment::query()
            ->where('org_id', $org->id)
            ->where('status', 'overdue')
            ->count();

        return [
            'reminder_days' => $reminderDays,
            'expiring_agreements' => $expiringList,
            'overdue_payments_count' => $overdueCount,
        ];
    }
}
