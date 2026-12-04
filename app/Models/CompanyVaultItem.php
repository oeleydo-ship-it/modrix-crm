<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Crypt;

class CompanyVaultItem extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'company_id',
        'created_by',
        'title',
        'username',
        'secret_encrypted',
        'host_url',
        'notes',
    ];

    protected $hidden = [
        'secret_encrypted',
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function setSecret(string $plain): static
    {
        $this->secret_encrypted = Crypt::encryptString($plain);

        return $this;
    }

    public function revealSecret(): string
    {
        return Crypt::decryptString((string) $this->secret_encrypted);
    }
}
