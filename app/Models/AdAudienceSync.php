<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AdAudienceSync extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'contact_list_id',
        'ad_account_id',
        'platform',
        'audience_name',
        'external_audience_id',
        'matched_count',
        'status',
        'last_error',
        'synced_at',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'matched_count' => 'integer',
            'synced_at' => 'datetime',
        ];
    }

    public function contactList(): BelongsTo
    {
        return $this->belongsTo(ContactList::class, 'contact_list_id');
    }

    public function adAccount(): BelongsTo
    {
        return $this->belongsTo(AdAccount::class, 'ad_account_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
