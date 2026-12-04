<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FileAttachment extends Model
{
    use BelongsToOrganization;

    public const ATTACHABLE_TYPES = [
        'workspace',
        'company',
        'contact',
        'project',
        'deal',
        'contract',
        'ticket',
        'expense',
        'invoice',
        'quote',
        'property',
        'task',
    ];

    public const CATEGORIES = [
        'photo',
        'pdf',
        'video',
        'receipt',
        'document',
        'other',
    ];

    protected $fillable = [
        'org_id',
        'attachable_type',
        'attachable_id',
        'uploaded_by',
        'original_name',
        'stored_path',
        'mime_type',
        'category',
        'folder',
        'size_bytes',
        'visible_to_client',
        'description',
    ];

    protected $appends = [
        'readable_size',
    ];

    public static function detectCategory(?string $mimeType, string $originalName, ?string $attachableType = null): string
    {
        if ($attachableType === 'expense') {
            return 'receipt';
        }

        $lowerName = mb_strtolower($originalName);
        if (str_contains($lowerName, 'receipt') || str_contains($lowerName, 'voucher') || str_contains($lowerName, 'bill')) {
            return 'receipt';
        }

        $mime = mb_strtolower((string) $mimeType);
        $ext = mb_strtolower((string) pathinfo($originalName, PATHINFO_EXTENSION));

        if (str_starts_with($mime, 'image/') || in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif'], true)) {
            return 'photo';
        }

        if (str_starts_with($mime, 'video/') || in_array($ext, ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v'], true)) {
            return 'video';
        }

        if ($mime === 'application/pdf' || $ext === 'pdf') {
            return 'pdf';
        }

        return 'document';
    }

    protected function casts(): array
    {
        return [
            'attachable_id' => 'integer',
            'size_bytes' => 'integer',
            'visible_to_client' => 'boolean',
        ];
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function readableSize(): string
    {
        $bytes = max(0, (int) $this->size_bytes);
        if ($bytes < 1024) {
            return $bytes.' B';
        }
        $units = ['KB', 'MB', 'GB', 'TB'];
        $value = $bytes / 1024;
        $idx = 0;
        while ($value >= 1024 && $idx < count($units) - 1) {
            $value /= 1024;
            $idx++;
        }

        return number_format($value, $value >= 10 ? 1 : 2).' '.$units[$idx];
    }

    public function getReadableSizeAttribute(): string
    {
        return $this->readableSize();
    }
}
