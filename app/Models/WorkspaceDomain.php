<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkspaceDomain extends Model
{
    public const TYPE_SUBDOMAIN = 'subdomain';

    public const TYPE_CUSTOM_DOMAIN = 'custom_domain';

    public const STATUS_PENDING_DNS = 'pending_dns';

    public const STATUS_VERIFYING = 'verifying';

    public const STATUS_ACTIVE = 'active';

    public const STATUS_FAILED = 'failed';

    public const SSL_PENDING = 'pending';

    public const SSL_ACTIVE = 'active';

    public const SSL_FAILED = 'failed';

    protected $fillable = [
        'org_id',
        'type',
        'domain',
        'subdomain_label',
        'status',
        'ssl_status',
        'cloudflare_record_id',
        'cloudflare_hostname_id',
        'cname_target',
        'txt_name',
        'txt_value',
        'error_message',
        'last_checked_at',
        'verified_at',
        'is_primary',
    ];

    protected function casts(): array
    {
        return [
            'org_id' => 'integer',
            'last_checked_at' => 'datetime',
            'verified_at' => 'datetime',
            'is_primary' => 'boolean',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'org_id');
    }

    public function scopeForOrg(Builder $query, int $orgId): Builder
    {
        return $query->where('org_id', $orgId);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_ACTIVE);
    }

    public function scopeSubdomains(Builder $query): Builder
    {
        return $query->where('type', self::TYPE_SUBDOMAIN);
    }

    public function scopeCustomDomains(Builder $query): Builder
    {
        return $query->where('type', self::TYPE_CUSTOM_DOMAIN);
    }

    public function isActive(): bool
    {
        return $this->status === self::STATUS_ACTIVE;
    }

    public function isSslActive(): bool
    {
        return $this->ssl_status === self::SSL_ACTIVE;
    }

    public function isSubdomain(): bool
    {
        return $this->type === self::TYPE_SUBDOMAIN;
    }

    public function isCustomDomain(): bool
    {
        return $this->type === self::TYPE_CUSTOM_DOMAIN;
    }
}
