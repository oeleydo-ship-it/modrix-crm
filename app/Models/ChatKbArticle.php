<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class ChatKbArticle extends Model
{
    use BelongsToOrganization, SoftDeletes;

    protected $fillable = [
        'org_id',
        'website_id',
        'created_by',
        'source_type',
        'source_url',
        'title',
        'slug',
        'category',
        'summary',
        'content',
        'content_hash',
        'word_count',
        'status',
        'is_public',
        'views_count',
        'helpful_count',
        'scan_id',
        'last_scanned_at',
    ];

    protected function casts(): array
    {
        return [
            'is_public' => 'boolean',
            'word_count' => 'integer',
            'views_count' => 'integer',
            'helpful_count' => 'integer',
            'last_scanned_at' => 'datetime',
        ];
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(ChatWebsite::class, 'website_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scan(): BelongsTo
    {
        return $this->belongsTo(ChatKbScan::class, 'scan_id');
    }
}
