<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PortalComment extends Model
{
    use BelongsToOrganization;

    public const TYPES = ['quote', 'invoice', 'contract'];

    protected $fillable = [
        'org_id',
        'client_portal_id',
        'contact_id',
        'user_id',
        'commentable_type',
        'commentable_id',
        'author_name',
        'author_type',
        'body',
    ];

    public function portal(): BelongsTo
    {
        return $this->belongsTo(ClientPortal::class, 'client_portal_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
