<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use InvalidArgumentException;

class Segment extends Model
{
    use BelongsToOrganization;

    public const ENTITY_TYPES = ['contact', 'deal', 'company'];

    public const MATCH_MODES = ['all', 'any'];

    public const OPERATORS = ['equals', 'not_equals', 'contains', 'gte', 'lte'];

    /**
     * Whitelisted filterable columns per entity type mapped to their value kind.
     *
     * @var array<string, array<string, 'string'|'numeric'>>
     */
    public const FIELD_TYPES = [
        'contact' => [
            'lead_status' => 'string',
            'lead_score' => 'numeric',
            'company_id' => 'numeric',
            'owner_id' => 'numeric',
            'name' => 'string',
            'email' => 'string',
        ],
        'deal' => [
            'stage' => 'string',
            'value' => 'numeric',
            'probability' => 'numeric',
            'ai_win_score' => 'numeric',
            'owner_id' => 'numeric',
        ],
        'company' => [
            'industry' => 'string',
            'size' => 'string',
            'arr' => 'numeric',
            'location' => 'string',
        ],
    ];

    protected $fillable = [
        'org_id',
        'created_by',
        'name',
        'description',
        'entity_type',
        'match_mode',
        'rules',
        'cached_count',
        'last_evaluated_at',
    ];

    protected function casts(): array
    {
        return [
            'rules' => 'array',
            'cached_count' => 'integer',
            'last_evaluated_at' => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Allowed field names for a given entity type.
     *
     * @return list<string>
     */
    public static function allowedFieldsFor(string $entityType): array
    {
        return array_keys(self::FIELD_TYPES[$entityType] ?? []);
    }

    /**
     * Build a safe, whitelisted, tenant-scoped Eloquent query for this segment
     * and refresh cached_count & last_evaluated_at.
     */
    public function evaluateQuery(bool $persistCounts = true): Builder
    {
        $orgId = $this->org_id ?? TenantContext::id();
        if ($orgId === null) {
            throw new InvalidArgumentException('Cannot evaluate a segment without an organization ID.');
        }

        $query = static::buildQueryFor(
            (string) $this->entity_type,
            (string) ($this->match_mode ?: 'all'),
            is_array($this->rules) ? $this->rules : [],
            (int) $orgId
        );

        if ($persistCounts && $this->exists) {
            $count = (clone $query)->count();
            $now = now();

            $this->forceFill([
                'cached_count' => $count,
                'last_evaluated_at' => $now,
            ])->saveQuietly();
        }

        return $query;
    }

    /**
     * Build a safe whitelisted Eloquent query for arbitrary rule definitions.
     *
     * @param  array<int, array<string, mixed>>  $rules
     */
    public static function buildQueryFor(
        string $entityType,
        string $matchMode,
        array $rules,
        int $orgId
    ): Builder {
        $modelClass = match ($entityType) {
            'contact' => Contact::class,
            'deal' => Deal::class,
            'company' => Company::class,
            default => throw new InvalidArgumentException("Unsupported segment entity type: {$entityType}"),
        };

        $allowedFields = self::FIELD_TYPES[$entityType];
        $mode = $matchMode === 'any' ? 'any' : 'all';

        /** @var Builder $query */
        $query = $modelClass::withoutGlobalScopes()->where('org_id', $orgId);

        $validRules = [];
        foreach ($rules as $rule) {
            if (! is_array($rule)) {
                continue;
            }
            $field = (string) ($rule['field'] ?? '');
            $operator = (string) ($rule['operator'] ?? '');
            $value = $rule['value'] ?? null;

            if (! array_key_exists($field, $allowedFields)) {
                continue;
            }
            if (! in_array($operator, self::OPERATORS, true)) {
                continue;
            }
            if ($value === null || $value === '') {
                continue;
            }

            $validRules[] = [
                'field' => $field,
                'kind' => $allowedFields[$field],
                'operator' => $operator,
                'value' => $value,
            ];
        }

        if ($validRules === []) {
            return $query;
        }

        // Wrap rule predicates in a grouped WHERE so org_id scoping can never be bypassed by ORs.
        $query->where(function (Builder $group) use ($validRules, $mode): void {
            foreach ($validRules as $index => $rule) {
                $boolean = ($mode === 'any' && $index > 0) ? 'or' : 'and';
                static::applyRuleCondition(
                    $group,
                    $rule['field'],
                    $rule['kind'],
                    $rule['operator'],
                    $rule['value'],
                    $boolean
                );
            }
        });

        return $query;
    }

    private static function applyRuleCondition(
        Builder $group,
        string $field,
        string $kind,
        string $operator,
        mixed $rawValue,
        string $boolean
    ): void {
        $isNumeric = $kind === 'numeric';
        $numericValue = is_numeric($rawValue) ? (0 + $rawValue) : $rawValue;
        $stringValue = (string) $rawValue;
        $lowerValue = mb_strtolower($stringValue);

        if ($operator === 'equals') {
            if ($isNumeric) {
                $group->where($field, '=', $numericValue, $boolean);
            } else {
                $group->whereRaw("LOWER(COALESCE({$field}, '')) = ?", [$lowerValue], $boolean);
            }

            return;
        }

        if ($operator === 'not_equals') {
            if ($isNumeric) {
                $group->where(function (Builder $sub) use ($field, $numericValue): void {
                    $sub->whereNull($field)->orWhere($field, '!=', $numericValue);
                }, null, null, $boolean);
            } else {
                $group->whereRaw("LOWER(COALESCE({$field}, '')) != ?", [$lowerValue], $boolean);
            }

            return;
        }

        if ($operator === 'contains') {
            // '!' as the escape character works the same on SQLite, MySQL and PostgreSQL.
            $escaped = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $lowerValue);
            $group->whereRaw("LOWER(COALESCE({$field}, '')) LIKE ? ESCAPE '!'", ["%{$escaped}%"], $boolean);

            return;
        }

        if ($operator === 'gte') {
            $group->where($field, '>=', $isNumeric ? $numericValue : $stringValue, $boolean);

            return;
        }

        if ($operator === 'lte') {
            $group->where($field, '<=', $isNumeric ? $numericValue : $stringValue, $boolean);
        }
    }
}
