<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

class RecentView extends Model
{
    use BelongsToOrganization;

    public const TYPES = [
        'contact' => Contact::class,
        'company' => Company::class,
        'ticket' => Ticket::class,
        'project' => Project::class,
        'quote' => Quote::class,
        'invoice' => Invoice::class,
    ];

    public $timestamps = false;

    protected $fillable = ['org_id', 'user_id', 'record_type', 'record_id', 'viewed_at'];

    protected function casts(): array
    {
        return ['viewed_at' => 'datetime'];
    }

    /** Remember that the signed-in user opened this record. Never blocks the page. */
    public static function record(Model $record): void
    {
        $type = array_search($record::class, self::TYPES, true);
        $orgId = TenantContext::id();
        $userId = Auth::id();

        if ($type === false || $orgId === null || $userId === null) {
            return;
        }

        rescue(fn () => self::query()->upsert(
            [[
                'org_id' => $orgId,
                'user_id' => $userId,
                'record_type' => $type,
                'record_id' => $record->getKey(),
                'viewed_at' => now(),
            ]],
            ['org_id', 'user_id', 'record_type', 'record_id'],
            ['viewed_at'],
        ));
    }
}
