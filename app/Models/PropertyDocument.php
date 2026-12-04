<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PropertyDocument extends Model
{
    use BelongsToOrganization;

    public const CATEGORIES = [
        'title_deed',
        'rental_agreement',
        'lease_agreement',
        'certificate',
        'inspection_report',
        'ownership_doc',
        'tenant_doc',
        'other',
    ];

    protected $fillable = [
        'org_id',
        'property_id',
        'agreement_id',
        'owner_id',
        'category',
        'title',
        'file_path',
        'file_name',
        'file_size',
        'uploaded_by',
    ];

    protected $appends = [
        'file_url',
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
        ];
    }

    public function getFileUrlAttribute(): ?string
    {
        $path = $this->file_path;
        if (! is_string($path) || trim($path) === '') {
            return null;
        }

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://') || str_starts_with($path, '/')) {
            return $path;
        }

        return '/storage/'.ltrim($path, '/');
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function agreement(): BelongsTo
    {
        return $this->belongsTo(PropertyAgreement::class, 'agreement_id');
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(PropertyOwner::class, 'owner_id');
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
