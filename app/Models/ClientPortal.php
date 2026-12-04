<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class ClientPortal extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'company_id',
        'contact_id',
        'name',
        'token',
        'welcome_message',
        'allow_ticket_creation',
        'allow_quote_acceptance',
        'require_password',
        'active',
        'views_count',
        'last_accessed_at',
    ];

    protected static function booted(): void
    {
        static::creating(function (ClientPortal $portal): void {
            if (empty($portal->token)) {
                $portal->token = static::generateUniqueToken();
            }
        });
    }

    public static function generateUniqueToken(): string
    {
        do {
            $token = Str::random(40);
        } while (static::withoutGlobalScopes()->where('token', $token)->exists());

        return $token;
    }

    protected function casts(): array
    {
        return [
            'allow_ticket_creation' => 'boolean',
            'allow_quote_acceptance' => 'boolean',
            'require_password' => 'boolean',
            'active' => 'boolean',
            'views_count' => 'integer',
            'last_accessed_at' => 'datetime',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }
}
