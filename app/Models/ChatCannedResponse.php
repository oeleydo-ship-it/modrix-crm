<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatCannedResponse extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'created_by',
        'shortcut',
        'title',
        'category',
        'body',
        'is_shared',
        'usage_count',
    ];

    protected function casts(): array
    {
        return [
            'is_shared' => 'boolean',
            'usage_count' => 'integer',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
