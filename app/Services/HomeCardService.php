<?php

namespace App\Services;

use App\Models\Contact;
use App\Models\Deal;
use App\Models\RecentView;
use App\Models\Ticket;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/** Data for the record cards on the home page. A card is null when its module is off. */
class HomeCardService
{
    private const ROWS = 6;

    private const RECENT_RECORDS = 20;

    /** @return array<string, mixed> */
    public function build(User $user): array
    {
        $modules = TenantContext::organization()?->resolvedModuleSetup()['modules'] ?? [];
        $shows = fn (string $module, string $permission): bool => ($modules[$module] ?? true)
            && TenantContext::hasPermission($permission);

        return [
            'as_of' => now()->toIso8601String(),
            'leads' => $shows('contacts', 'crm.view') ? $this->leads($user) : null,
            'deals' => $shows('deals', 'deals.view') ? $this->deals($user) : null,
            'contacts' => $shows('contacts', 'crm.view') ? $this->contacts($user) : null,
            'tickets' => $shows('tickets', 'tickets.view') ? $this->tickets($user) : null,
            'recent' => $this->recentRecords($user, $shows),
        ];
    }

    /** @return array<string, mixed> */
    private function leads(User $user): array
    {
        $open = fn (): Builder => Contact::query()
            ->with('company:id,name')
            ->where('is_lead', true)
            ->where('lead_status', '!=', 'churned');
        $rows = fn (Builder $query): Collection => $query->latest('id')->limit(self::ROWS)
            ->get(['id', 'company_id', 'company_name', 'name', 'lead_status'])
            ->map(fn (Contact $lead) => [
                'id' => $lead->id,
                'name' => $lead->name,
                'company' => $lead->company?->name ?? $lead->company_name,
                'status' => $lead->lead_status,
            ]);

        return [
            'any' => Contact::query()->where('is_lead', true)->exists(),
            'mine' => $rows($open()->where('owner_id', $user->id)),
            'open' => $rows($open()),
            'hot' => $rows($open()->where('lead_score', '>=', 80)),
        ];
    }

    /** @return array<string, mixed> */
    private function deals(User $user): array
    {
        $open = fn (): Builder => Deal::query()->whereNotIn('stage', ['won', 'lost']);
        $rows = fn (Builder $query): Collection => $query->latest('id')->limit(self::ROWS)
            ->get(['id', 'title', 'value', 'stage'])
            ->map(fn (Deal $deal) => [
                'id' => $deal->id,
                'title' => $deal->title,
                'value' => (float) $deal->value,
                'stage' => $deal->stage,
            ]);

        return [
            'any' => Deal::query()->exists(),
            'mine' => $rows($open()->where('owner_id', $user->id)),
            'open' => $rows($open()),
            'updated' => $rows(Deal::query()->latest('updated_at')),
        ];
    }

    /** @return array<string, mixed> */
    private function contacts(User $user): array
    {
        $all = fn (): Builder => Contact::query()->where('is_lead', false);
        $rows = fn (Builder $query): Collection => $query->latest('id')->limit(self::ROWS)
            ->get(['id', 'name', 'email'])
            ->map(fn (Contact $contact) => [
                'id' => $contact->id,
                'name' => $contact->name,
                'email' => $contact->email,
            ]);

        return [
            'mine' => $rows($all()->where('owner_id', $user->id)),
            'all' => $rows($all()),
            'customers' => $rows($all()->where('lead_status', 'customer')),
        ];
    }

    /** @return array<string, array<string, int>> ticket counts by priority */
    private function tickets(User $user): array
    {
        $counts = fn (Builder $query): array => $query->toBase()
            ->selectRaw('priority, COUNT(*) as total')
            ->groupBy('priority')
            ->pluck('total', 'priority')
            ->map(fn ($total) => (int) $total)
            ->all();
        $unsolved = fn (): Builder => Ticket::query()->whereNotIn('status', ['resolved', 'closed']);

        return [
            'new' => $counts(Ticket::query()->where('status', 'open')),
            'open' => $counts($unsolved()),
            'mine' => $counts($unsolved()->where('assignee_id', $user->id)),
        ];
    }

    /** @return list<array{type: string, id: int, label: string, url: string}> */
    private function recentRecords(User $user, callable $shows): array
    {
        $types = array_keys(array_filter([
            'contact' => $shows('contacts', 'crm.view'),
            'company' => $shows('companies', 'crm.view'),
            'ticket' => $shows('tickets', 'tickets.view'),
            'project' => $shows('projects', 'projects.view'),
            'quote' => $shows('quotes', 'quotes.view'),
            'invoice' => $shows('invoices', 'invoices.view'),
        ]));

        $views = rescue(fn () => RecentView::query()
            ->where('user_id', $user->id)
            ->whereIn('record_type', $types)
            ->latest('viewed_at')
            ->latest('id')
            ->limit(self::RECENT_RECORDS)
            ->get(), collect());

        // The workspace scope on each model also drops deleted records.
        $records = $views->groupBy('record_type')->map(
            fn (Collection $group, string $type) => RecentView::TYPES[$type]::query()
                ->whereKey($group->pluck('record_id')->all())
                ->get()
                ->keyBy('id')
        );

        return $views->map(function (RecentView $view) use ($records) {
            $record = $records[$view->record_type]->get($view->record_id);
            if (! $record) {
                return null;
            }

            [$type, $path] = match ($view->record_type) {
                'contact' => $record->is_lead ? ['lead', 'leads'] : ['contact', 'contacts'],
                'company' => ['company', 'companies'],
                default => [$view->record_type, $view->record_type.'s'],
            };

            return [
                'type' => $type,
                'id' => $record->id,
                'label' => (string) ($record->number ?? $record->name),
                'url' => "/{$path}/{$record->id}",
            ];
        })->filter()->values()->all();
    }
}
