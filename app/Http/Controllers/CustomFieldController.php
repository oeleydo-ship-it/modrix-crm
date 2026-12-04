<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\CustomFieldDefinition;
use App\Models\CustomFieldValue;
use App\Models\Deal;
use App\Models\Project;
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
            ->orderBy('entity_type')
            ->orderBy('position')
            ->orderBy('id')
            ->get();

        return Inertia::render('CustomFields/Index', [
            'definitions' => $definitions,
            'entityTypes' => CustomFieldDefinition::ENTITY_TYPES,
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
            'field_type' => ['required', Rule::in(CustomFieldDefinition::FIELD_TYPES)],
            'options' => ['nullable', 'array'],
            'options.*' => ['string', 'max:100'],
            'required' => ['boolean'],
            'position' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ]);

        $options = $this->sanitizeOptions($validated['field_type'], $validated['options'] ?? null);

        $definition = CustomFieldDefinition::create([
            'entity_type' => $validated['entity_type'],
            'name' => trim($validated['name']),
            'key' => $validated['key'],
            'field_type' => $validated['field_type'],
            'options' => $options,
            'required' => (bool) ($validated['required'] ?? false),
            'position' => (int) ($validated['position'] ?? 0),
        ]);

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
            'field_type' => ['required', Rule::in(CustomFieldDefinition::FIELD_TYPES)],
            'options' => ['nullable', 'array'],
            'options.*' => ['string', 'max:100'],
            'required' => ['boolean'],
            'position' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ]);

        $options = $this->sanitizeOptions($validated['field_type'], $validated['options'] ?? null);

        $customField->update([
            'name' => trim($validated['name']),
            'key' => $validated['key'] ?? $customField->key,
            'field_type' => $validated['field_type'],
            'options' => $options,
            'required' => (bool) ($validated['required'] ?? false),
            'position' => (int) ($validated['position'] ?? $customField->position),
        ]);

        $audit->record('custom_field.updated', 'custom_field_definition', $customField->id, [
            'entity_type' => $customField->entity_type,
            'key' => $customField->key,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'definition' => $customField->fresh(),
                'message' => "Custom field \"{$customField->name}\" updated.",
            ]);
        }

        return redirect()->back()->with('success', "Custom field \"{$customField->name}\" updated.");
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
            $valuesMap[(string) $def->id] = $storedValues->get($def->id)?->value;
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

        // Enforce required fields if present in payload or missing entirely
        foreach ($definitions as $definition) {
            if (! $definition->required) {
                continue;
            }
            if (array_key_exists($definition->id, $normalizedByDefId)) {
                $val = $normalizedByDefId[$definition->id];
                if ($val === null || $val === '') {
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
            default => null,
        };
    }

    /**
     * @param  array<int, string>|null  $rawOptions
     * @return array<int, string>|null
     */
    private function sanitizeOptions(string $fieldType, ?array $rawOptions): ?array
    {
        if ($fieldType !== 'select') {
            return null;
        }

        $options = array_values(array_unique(array_filter(
            array_map(fn ($o) => trim((string) $o), $rawOptions ?? []),
            fn ($o) => $o !== ''
        )));

        if ($options === []) {
            throw ValidationException::withMessages([
                'options' => 'Select fields require at least one option.',
            ]);
        }

        return $options;
    }

    private function validateAndNormalizeValue(CustomFieldDefinition $def, mixed $rawVal, string $errorKey): ?string
    {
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

        if ($def->field_type === 'number' && ! is_numeric($strVal)) {
            throw ValidationException::withMessages([
                $errorKey => "{$def->name} must be a valid number.",
            ]);
        }

        if ($def->field_type === 'date' && strtotime($strVal) === false) {
            throw ValidationException::withMessages([
                $errorKey => "{$def->name} must be a valid date.",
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
