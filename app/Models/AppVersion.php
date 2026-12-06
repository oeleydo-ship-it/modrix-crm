<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One installed or applied release of ModrixCRM (platform-wide, not tenant scoped).
 *
 * @property string $version
 * @property string|null $previous_version
 * @property string $type
 * @property int $migrations_run
 * @property string $source
 */
class AppVersion extends Model
{
    public const TYPE_INSTALL = 'install';

    public const TYPE_UPDATE = 'update';

    public const TYPE_BASELINE = 'baseline';

    protected $fillable = [
        'version',
        'previous_version',
        'type',
        'migrations_run',
        'applied_by',
        'source',
        'notes',
        'applied_at',
    ];

    protected function casts(): array
    {
        return [
            'migrations_run' => 'integer',
            'applied_at' => 'datetime',
        ];
    }

    public function appliedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'applied_by');
    }
}
