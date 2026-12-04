<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\CustomFieldDefinition;
use App\Models\CustomFieldValue;
use App\Models\Deal;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\Property;
use App\Models\Quote;
use App\Models\Task;
use App\Models\Ticket;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class CustomFieldController extends Controller
{
    public function index(): Response
    {
        $definitions = CustomFieldDefinition::query()
            ->withCount('values')
            ->orderBy('entity_type')
            ->orderBy('position')
            ->orderBy('id')
            ->get();

        return Inertia::render('CustomFields/Index', [
            'definitions' => $definitions,
            'entityTypes' => CustomFieldDefinition::ENTITY_TYPES,
            'fieldTypes' => CustomFieldDefinition::FIELD_TYPES,
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();

        $entityType = (string) $request->input('entity_type', 'contact');
        if (! $request->filled('key') && $request->filled('name')) {
            $generated = Str::snake(Str::ascii((string) $request->input('name')));
            if ($generated === '' || preg_match('/^[0-9]/', $generated)) {
                $generated = 'field_'.$generated;
            }
            $request->merge(['key' => Str::limit($generated, 64, '')]);
        } elseif ($request->filled('key')) {
            $request->merge([
                'key' => Str::snake(Str::ascii((string) $request->input('key'))),
            ]);
        }

        $validated = $request->validate([
            'entity_type' => ['required', Rule::in(CustomFieldDefinition::ENTITY_TYPES)],
            'section' => ['nullable', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:120'],
            'key' => [
                'required',
                'string',
                'max:64',
                'regex:/^[a-z][a-z0-9_]*$/',
                Rule::unique('custom_field_definitions', 'key')
                    ->where('org_id', $orgId)
                    ->where('entity_type', $entityType),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'placeholder' => ['nullable', 'string', 'max:160'],
            'field_type' => ['required', Rule::in(CustomFieldDefinition::FIELD_TYPES)],
            'options' => ['nullable', 'array'],
            'options.*' => ['string', 'max:100'],
            'default_value' => ['nullable', 'string', 'max:500'],
            'required' => ['boolean'],
            'is_active' => ['boolean'],
            'show_in_table' => ['boolean'],
            'show_in_portal' => ['boolean'],
            'validation_rules' => ['nullable', 'array'],
            'validation_rules.min' => ['nullable', 'numeric'],
            'validation_rules.max' => ['nullable', 'numeric'],
            'position' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ]);

        $options = $this->sanitizeOptions($validated['field_type'], $validated['options'] ?? null);
        $rules = $this->sanitizeValidationRules($validated['validation_rules'] ?? null);

        $definition = CustomFieldDefinition::create([
            'entity_type' => $validated['entity_type'],
            'section' => $this->nullableTrim($validated['section'] ?? null),
            'name' => trim($validated['name']),
            'key' => $validated['key'],
            'description' => $this->nullableTrim($validated['description'] ?? null),
            'placeholder' => $this->nullableTrim($validated['placeholder'] ?? null),
            'field_type' => $validated['field_type'],
            'options' => $options,
            'default_value' => $this->nullableTrim($validated['default_value'] ?? null),
            'required' => (bool) ($validated['required'] ?? false),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
            'show_in_table' => (bool) ($validated['show_in_table'] ?? false),
            'show_in_portal' => (bool) ($validated['show_in_portal'] ?? false),
            'validation_rules' => $rules,
            'position' => (int) ($validated['position'] ?? 0),
        ]);

        $definition->loadCount('values');

        $audit->record('custom_field.created', 'custom_field_definition', $definition->id, [
            'entity_type' => $definition->entity_type,
            'key' => $definition->key,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'definition' => $definition,
                'message' => "Custom field \"{$definition->name}\" created.",
            ], 201);
        }

        return redirect()->back()->with('success', "Custom field \"{$definition->name}\" created.");
    }

    public function update(Request $request, CustomFieldDefinition $customField, AuditService $audit): RedirectResponse|JsonResponse
    {
        $orgId = TenantContext::id();

        if ($request->filled('key')) {
            $request->merge([
                'key' => Str::snake(Str::ascii((string) $request->input('key'))),
            ]);
        }

        $validated = $request->validate([
            'section' => ['nullable', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:120'],
            'key' => [
                'sometimes',
                'required',
                'string',
                'max:64',
                'regex:/^[a-z][a-z0-9_]*$/',
                Rule::unique('custom_field_definitions', 'key')
                    ->where('org_id', $orgId)
                    ->where('entity_type', $customField->entity_type)
                    ->ignore($customField->id),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'placeholder' => ['nullable', 'string', 'max:160'],
            'field_type' => ['required', Rule::in(CustomFieldDefinition::FIELD_TYPES)],
            'options' => ['nullable', 'array'],
            'options.*' => ['string', 'max:100'],
            'default_value' => ['nullable', 'string', 'max:500'],
            'required' => ['boolean'],
            'is_active' => ['boolean'],
            'show_in_table' => ['boolean'],
            'show_in_portal' => ['boolean'],
            'validation_rules' => ['nullable', 'array'],
            'validation_rules.min' => ['nullable', 'numeric'],
            'validation_rules.max' => ['nullable', 'numeric'],
            'position' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ]);

        $options = $this->sanitizeOptions($validated['field_type'], $validated['options'] ?? null);
        $rules = $this->sanitizeValidationRules($validated['validation_rules'] ?? null);

        $customField->update([
            'section' => $this->nullableTrim($validated['section'] ?? null),
            'name' => trim($validated['name']),
            'key' => $validated['key'] ?? $customField->key,
            'description' => $this->nullableTrim($validated['description'] ?? null),
            'placeholder' => $this->nullableTrim($validated['placeholder'] ?? null),
            'field_type' => $validated['field_type'],
            'options' => $options,
            'default_value' => $this->nullableTrim($validated['default_value'] ?? null),
            'required' => (bool) ($validated['required'] ?? false),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $customField->is_active,
            'show_in_table' => array_key_exists('show_in_table', $validated) ? (bool) $validated['show_in_table'] : $customField->show_in_table,
            'show_in_portal' => array_key_exists('show_in_portal', $validated) ? (bool) $validated['show_in_portal'] : $customField->show_in_portal,
            'validation_rules' => $rules,
            'position' => (int) ($validated['position'] ?? $customField->position),
        ]);

        $fresh = $customField->fresh()->loadCount('values');

        $audit->record('custom_field.updated', 'custom_field_definition', $customField->id, [
            'entity_type' => $customField->entity_type,
            'key' => $customField->key,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'definition' => $fresh,
                'message' => "Custom field \"{$customField->name}\" updated.",
            ]);
        }

        return redirect()->back()->with('success', "Custom field \"{$customField->name}\" updated.");
    }

    public function toggle(Request $request, CustomFieldDefinition $customField, AuditService $audit): RedirectResponse|JsonResponse
    {
        $customField->update([
            'is_active' => ! $customField->is_active,
        ]);

        $fresh = $customField->fresh()->loadCount('values');

        $audit->record('custom_field.toggled', 'custom_field_definition', $customField->id, [
            'is_active' => $fresh->is_active,
        ]);

        $statusLabel = $fresh->is_active ? 'enabled' : 'disabled';

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'definition' => $fresh,
                'message' => "Custom field \"{$fresh->name}\" {$statusLabel}.",
            ]);
        }

        return redirect()->back()->with('success', "Custom field \"{$fresh->name}\" {$statusLabel}.");
    }

    public function reorder(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'entity_type' => ['required', Rule::in(CustomFieldDefinition::ENTITY_TYPES)],
            'ordered_ids' => ['required', 'array', 'min:1'],
            'ordered_ids.*' => ['integer'],
        ]);

        $definitions = CustomFieldDefinition::query()
            ->where('entity_type', $validated['entity_type'])
            ->whereIn('id', $validated['ordered_ids'])
            ->get()
            ->keyBy('id');

        foreach ($validated['ordered_ids'] as $index => $id) {
            if ($def = $definitions->get((int) $id)) {
                $def->update(['position' => $index + 1]);
            }
        }

        return response()->json([
            'message' => 'Field order updated.',
        ]);
    }

    public function destroy(Request $request, CustomFieldDefinition $customField, AuditService $audit): RedirectResponse|JsonResponse
    {
        $name = $customField->name;
        $id = $customField->id;

        $customField->delete();

        $audit->record('custom_field.deleted', 'custom_field_definition', $id, [
            'name' => $name,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'deleted_id' => $id,
                'message' => "Custom field \"{$name}\" deleted.",
            ]);
        }

        return redirect()->back()->with('success', "Custom field \"{$name}\" deleted.");
    }

    public function values(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'entity_type' => ['required', Rule::in(CustomFieldDefinition::ENTITY_TYPES)],
            'entity_id' => ['required', 'integer', 'min:1'],
        ]);

        $entityType = $validated['entity_type'];
        $entityId = (int) $validated['entity_id'];

        $entity = $this->resolveEntity($entityType, $entityId);
        if (! $entity) {
            abort(404);
        }

        $definitions = CustomFieldDefinition::query()
            ->where('entity_type', $entityType)
            ->where('is_active', true)
            ->orderBy('position')
            ->orderBy('id')
            ->get();

        $storedValues = CustomFieldValue::query()
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->get()
            ->keyBy('definition_id');

        $valuesMap = [];
        foreach ($definitions as $def) {
            $stored = $storedValues->get($def->id);
            $valuesMap[(string) $def->id] = $stored ? $stored->value : $def->default_value;
        }

        return response()->json([
            'definitions' => $definitions,
            'values' => $valuesMap,
        ]);
    }

    public function saveValues(Request $request, AuditService $audit): JsonResponse
    {
        $validated = $request->validate([
            'entity_type' => ['required', Rule::in(CustomFieldDefinition::ENTITY_TYPES)],
            'entity_id' => ['required', 'integer', 'min:1'],
            'values' => ['present', 'array'],
        ]);

        $entityType = $validated['entity_type'];
        $entityId = (int) $validated['entity_id'];

        $entity = $this->resolveEntity($entityType, $entityId);
        if (! $entity) {
            abort(404);
        }

        $definitions = CustomFieldDefinition::query()
            ->where('entity_type', $entityType)
            ->where('is_active', true)
            ->orderBy('position')
            ->orderBy('id')
            ->get();

        $byId = $definitions->keyBy('id');
        $byKey = $definitions->keyBy('key');

        $normalizedByDefId = [];

        foreach ($validated['values'] as $identifier => $rawVal) {
            $definition = is_numeric($identifier)
                ? $byId->get((int) $identifier)
                : $byKey->get((string) $identifier);

            if (! $definition) {
                throw ValidationException::withMessages([
                    "values.{$identifier}" => 'Invalid custom field definition for this organization and entity type.',
                ]);
            }

            $normalized = $this->validateAndNormalizeValue($definition, $rawVal, "values.{$identifier}");
            $normalizedByDefId[$definition->id] = $normalized;
        }

        // Enforce required fields if present in payload
        foreach ($definitions as $definition) {
            if (! $definition->required) {
                continue;
            }
            if (array_key_exists($definition->id, $normalizedByDefId)) {
                $val = $normalizedByDefId[$definition->id];
                $isEmptyMulti = $definition->field_type === 'multiselect' && ($val === null || $val === '' || $val === '[]');
                if ($val === null || $val === '' || $isEmptyMulti) {
                    throw ValidationException::withMessages([
                        "values.{$definition->id}" => "{$definition->name} is required.",
                    ]);
                }
            }
        }

        $orgId = TenantContext::id();

        foreach ($normalizedByDefId as $definitionId => $value) {
            CustomFieldValue::updateOrCreate(
                [
                    'definition_id' => $definitionId,
                    'entity_type' => $entityType,
                    'entity_id' => $entityId,
                ],
                [
                    'org_id' => $orgId,
                    'value' => $value,
                ],
            );
        }

        $audit->record('custom_field_values.updated', $entityType, $entityId, [
            'count' => count($normalizedByDefId),
        ]);

        $freshValues = CustomFieldValue::query()
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->get()
            ->keyBy('definition_id');

        $valuesMap = [];
        foreach ($definitions as $def) {
            $valuesMap[(string) $def->id] = $freshValues->get($def->id)?->value;
        }

        return response()->json([
            'message' => 'Custom fields saved.',
            'values' => $valuesMap,
        ]);
    }

    private function resolveEntity(string $entityType, int $entityId): ?Model
    {
        return match ($entityType) {
            'contact' => Contact::query()->find($entityId),
            'company' => Company::query()->find($entityId),
            'deal' => Deal::query()->find($entityId),
            'project' => Project::query()->find($entityId),
            'property' => Property::query()->find($entityId),
            'ticket' => Ticket::query()->find($entityId),
            'quote' => Quote::query()->find($entityId),
            'invoice' => Invoice::query()->find($entityId),
            'contract' => Contract::query()->find($entityId),
            'task' => Task::query()->find($entityId),
            default => null,
        };
    }

    /**
     * @param  array<int, string>|null  $rawOptions
     * @return array<int, string>|null
     */
    private function sanitizeOptions(string $fieldType, ?array $rawOptions): ?array
    {
        if (! in_array($fieldType, ['select', 'multiselect'], true)) {
            return null;
        }

        $options = array_values(array_unique(array_filter(
            array_map(fn ($o) => trim((string) $o), $rawOptions ?? []),
            fn ($o) => $o !== ''
        )));

        if ($options === []) {
            throw ValidationException::withMessages([
                'options' => 'Select and multi-select fields require at least one option.',
            ]);
        }

        return $options;
    }

    /**
     * @param  array<string, mixed>|null  $rawRules
     * @return array<string, float>|null
     */
    private function sanitizeValidationRules(?array $rawRules): ?array
    {
        if (! is_array($rawRules)) {
            return null;
        }

        $out = [];
        if (isset($rawRules['min']) && $rawRules['min'] !== '' && is_numeric($rawRules['min'])) {
            $out['min'] = (float) $rawRules['min'];
        }
        if (isset($rawRules['max']) && $rawRules['max'] !== '' && is_numeric($rawRules['max'])) {
            $out['max'] = (float) $rawRules['max'];
        }

        return $out !== [] ? $out : null;
    }

    private function nullableTrim(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim($value);

        return $trimmed !== '' ? $trimmed : null;
    }

    private function validateAndNormalizeValue(CustomFieldDefinition $def, mixed $rawVal, string $errorKey): ?string
    {
        if ($def->field_type === 'multiselect') {
            if ($rawVal === null || $rawVal === '' || $rawVal === []) {
                return null;
            }
            $items = is_array($rawVal)
                ? $rawVal
                : (is_string($rawVal) && str_starts_with(trim($rawVal), '[')
                    ? (json_decode($rawVal, true) ?: [])
                    : explode(',', (string) $rawVal));

            $clean = array_values(array_unique(array_filter(
                array_map(fn ($v) => trim((string) $v), is_array($items) ? $items : []),
                fn ($v) => $v !== ''
            )));

            $options = is_array($def->options) ? $def->options : [];
            if ($options !== []) {
                foreach ($clean as $item) {
                    if (! in_array($item, $options, true)) {
                        throw ValidationException::withMessages([
                            $errorKey => "{$def->name} contains an invalid option: {$item}.",
                        ]);
                    }
                }
            }

            return $clean !== [] ? (json_encode($clean) ?: null) : null;
        }

        if ($rawVal === null || $rawVal === '') {
            return $def->field_type === 'boolean' ? '0' : null;
        }

        if ($def->field_type === 'boolean') {
            return filter_var($rawVal, FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
        }

        $strVal = trim((string) $rawVal);
        if ($strVal === '') {
            return null;
        }

        $rules = is_array($def->validation_rules) ? $def->validation_rules : [];

        if (in_array($def->field_type, ['number', 'currency'], true)) {
            if (! is_numeric($strVal)) {
                throw ValidationException::withMessages([
                    $errorKey => "{$def->name} must be a valid number.",
                ]);
            }
            $num = (float) $strVal;
            if (isset($rules['min']) && $num < (float) $rules['min']) {
                throw ValidationException::withMessages([
                    $errorKey => "{$def->name} must be at least {$rules['min']}.",
                ]);
            }
            if (isset($rules['max']) && $num > (float) $rules['max']) {
                throw ValidationException::withMessages([
                    $errorKey => "{$def->name} must not exceed {$rules['max']}.",
                ]);
            }
        }

        if (in_array($def->field_type, ['date', 'datetime'], true) && strtotime($strVal) === false) {
            throw ValidationException::withMessages([
                $errorKey => "{$def->name} must be a valid date.",
            ]);
        }

        if ($def->field_type === 'email' && ! filter_var($strVal, FILTER_VALIDATE_EMAIL)) {
            throw ValidationException::withMessages([
                $errorKey => "{$def->name} must be a valid email address.",
            ]);
        }

        if ($def->field_type === 'url' && ! filter_var($strVal, FILTER_VALIDATE_URL)) {
            throw ValidationException::withMessages([
                $errorKey => "{$def->name} must be a valid URL (including https://).",
            ]);
        }

        if ($def->field_type === 'select') {
            $options = is_array($def->options) ? $def->options : [];
            if ($options !== [] && ! in_array($strVal, $options, true)) {
                throw ValidationException::withMessages([
                    $errorKey => "{$def->name} must be one of the configured options.",
                ]);
            }
        }

        return $strVal;
    }
}
