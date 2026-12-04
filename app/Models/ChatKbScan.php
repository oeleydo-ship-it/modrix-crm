<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ChatKbScan extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'website_id',
        'created_by',
        'target_url',
        'scan_mode',
        'max_pages',
        'default_category',
        'auto_publish',
        'is_public',
        'ai_summarize',
        'status',
        'pages_discovered',
        'pages_scanned',
        'articles_created',
        'articles_updated',
        'articles_unchanged',
        'pages_skipped',
        'scan_log',
        'error_message',
        'started_at',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'max_pages' => 'integer',
            'auto_publish' => 'boolean',
            'is_public' => 'boolean',
            'ai_summarize' => 'boolean',
            'pages_discovered' => 'integer',
            'pages_scanned' => 'integer',
            'articles_created' => 'integer',
            'articles_updated' => 'integer',
            'articles_unchanged' => 'integer',
            'pages_skipped' => 'integer',
            'scan_log' => 'array',
            'started_at' => 'datetime',
            'completed_at' => 'datetime',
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

    public function articles(): HasMany
    {
        return $this->hasMany(ChatKbArticle::class, 'scan_id');
    }
}
