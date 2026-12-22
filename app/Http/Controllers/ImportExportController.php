<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ImportExportController extends Controller
{
    private const VALID_LEAD_STATUSES = ['new', 'contacted', 'qualified', 'customer', 'churned'];

    private const CONTACT_ALIASES = [
        'name' => ['name', 'full_name', 'fullname', 'contact_name', 'contact'],
        'email' => ['email', 'email_address', 'e_mail', 'work_email'],
        'phone' => ['phone', 'phone_number', 'mobile', 'telephone'],
        'role_title' => ['role_title', 'title', 'job_title', 'role', 'position'],
        'company' => ['company', 'company_name', 'organization', 'account'],
        'lead_status' => ['lead_status', 'status', 'lifecycle_stage'],
        'lead_score' => ['lead_score', 'score'],
        'tags' => ['tags', 'labels'],
        'notes' => ['notes', 'note', 'description'],
        'salutation' => ['salutation', 'prefix'],
        'website' => ['website', 'url', 'web_site'],
    ];

    private const COMPANY_ALIASES = [
        'name' => ['name', 'company', 'company_name', 'account_name', 'organization'],
        'domain' => ['domain', 'website', 'url', 'web_domain'],
        'industry' => ['industry', 'sector', 'vertical'],
        'size' => ['size', 'employees', 'company_size', 'headcount'],
        'arr' => ['arr', 'revenue', 'annual_revenue', 'mrr'],
        'location' => ['location', 'city', 'hq', 'address', 'country'],
    ];

    public function index(): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        return Inertia::render('Import/Index', [
            'counts' => [
                'contacts' => Contact::query()->count(),
                'companies' => Company::query()->count(),
                'deals' => Deal::query()->count(),
            ],
        ]);
    }

    public function exportContacts(Request $request): StreamedResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $leadStatus = trim((string) $request->query('lead_status', ''));

        $contacts = Contact::query()
            ->with(['company:id,name', 'owner:id,name'])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$like]);
                });
            })
            ->when($leadStatus !== '', fn ($q) => $q->where('lead_status', $leadStatus))
            ->orderBy('id')
            ->get();

        $filename = sprintf('modrix-contacts-%s.csv', now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($contacts): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            fputcsv($handle, [
                'name',
                'email',
                'phone',
                'role_title',
                'company',
                'owner',
                'lead_status',
                'lead_score',
                'tags',
                'notes',
                'last_contacted_at',
                'created_at',
                'salutation',
                'website',
            ]);

            foreach ($contacts as $contact) {
                fputcsv($handle, [
                    $contact->name,
                    $contact->email ?? '',
                    $contact->phone ?? '',
                    $contact->role_title ?? '',
                    $contact->company?->name ?? '',
                    $contact->owner?->name ?? '',
                    $contact->lead_status,
                    $contact->lead_score,
                    implode(', ', (array) ($contact->tags ?? [])),
                    $contact->notes ?? '',
                    $contact->last_contacted_at?->toIso8601String() ?? '',
                    $contact->created_at?->toIso8601String() ?? '',
                    $contact->salutation ?? '',
                    $contact->website ?? '',
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function exportDeals(Request $request): StreamedResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $stage = trim((string) $request->query('stage', ''));

        $deals = Deal::query()
            ->with(['company:id,name', 'contact:id,name,email', 'owner:id,name'])
            ->when($stage !== '', fn ($q) => $q->where('stage', $stage))
            ->orderBy('id')
            ->get();

        $filename = sprintf('modrix-deals-%s.csv', now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($deals): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            fputcsv($handle, [
                'title',
                'value',
                'stage',
                'probability',
                'ai_win_score',
                'expected_close_date',
                'company',
                'contact',
                'owner',
                'notes',
                'created_at',
            ]);

            foreach ($deals as $deal) {
                fputcsv($handle, [
                    $deal->title,
                    number_format((float) $deal->value, 2, '.', ''),
                    $deal->stage,
                    $deal->probability,
                    $deal->ai_win_score ?? '',
                    $deal->expected_close_date?->toDateString() ?? '',
                    $deal->company?->name ?? '',
                    $deal->contact?->name ?? '',
                    $deal->owner?->name ?? '',
                    $deal->notes ?? '',
                    $deal->created_at?->toIso8601String() ?? '',
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function exportCompanies(Request $request): StreamedResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $industry = trim((string) $request->query('industry', ''));

        $companies = Company::query()
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(domain, \'\')) LIKE ?', [$like]);
                });
            })
            ->when($industry !== '', fn ($q) => $q->where('industry', $industry))
            ->orderBy('id')
            ->get();

        $filename = sprintf('modrix-companies-%s.csv', now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($companies): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            fputcsv($handle, [
                'name',
                'domain',
                'industry',
                'size',
                'arr',
                'location',
                'created_at',
            ]);

            foreach ($companies as $company) {
                fputcsv($handle, [
                    $company->name,
                    $company->domain ?? '',
                    $company->industry ?? '',
                    $company->size ?? '',
                    number_format((float) $company->arr, 2, '.', ''),
                    $company->location ?? '',
                    $company->created_at?->toIso8601String() ?? '',
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function importLeads(Request $request, AuditService $audit): JsonResponse|RedirectResponse
    {
        return $this->importContacts($request, $audit, true);
    }

    public function importContacts(Request $request, AuditService $audit, bool $asLead = false): JsonResponse|RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:5120'],
            'mapping' => ['nullable'],
            'duplicate_mode' => ['nullable', 'in:skip,update'],
        ]);

        $duplicateMode = $validated['duplicate_mode'] ?? 'skip';
        [$headers, $rows] = $this->parseCsvFile($request->file('file')->getRealPath());

        if ($headers === []) {
            return $this->importErrorResponse($request, 'The uploaded CSV file is empty or missing a header row.');
        }

        $mapping = $this->resolveColumnMapping($headers, $validated['mapping'] ?? null, self::CONTACT_ALIASES);

        // Preload org contacts & companies to avoid N+1 queries
        $existingByEmail = [];
        foreach (Contact::query()->whereNotNull('email')->get(['id', 'email']) as $c) {
            $norm = mb_strtolower(trim((string) $c->email));
            if ($norm !== '') {
                $existingByEmail[$norm] = $c;
            }
        }

        $companiesByName = [];
        foreach (Company::query()->get(['id', 'name']) as $co) {
            $companiesByName[mb_strtolower(trim($co->name))] = $co->id;
        }

        $imported = 0;
        $updated = 0;
        $skipped = 0;
        $errors = [];

        foreach ($rows as $index => $row) {
            $rowNumber = $index + 2; // 1-based including header row
            $record = $this->extractMappedRow($row, $mapping);

            $name = trim((string) ($record['name'] ?? ''));
            if ($name === '') {
                $errors[] = [
                    'row' => $rowNumber,
                    'message' => 'Contact name is required.',
                    'values' => $record,
                ];

                continue;
            }

            $emailRaw = trim((string) ($record['email'] ?? ''));
            $email = $emailRaw !== '' ? mb_strtolower($emailRaw) : null;
            if ($email !== null && filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
                $errors[] = [
                    'row' => $rowNumber,
                    'message' => "Invalid email address '{$emailRaw}'.",
                    'values' => $record,
                ];

                continue;
            }

            $leadStatusRaw = mb_strtolower(trim((string) ($record['lead_status'] ?? '')));
            $leadStatus = $leadStatusRaw !== '' ? $leadStatusRaw : 'new';
            if (! in_array($leadStatus, self::VALID_LEAD_STATUSES, true)) {
                $errors[] = [
                    'row' => $rowNumber,
                    'message' => "Invalid lead_status '{$leadStatusRaw}'. Expected one of: ".implode(', ', self::VALID_LEAD_STATUSES).'.',
                    'values' => $record,
                ];

                continue;
            }

            $leadScoreRaw = trim((string) ($record['lead_score'] ?? ''));
            $leadScore = 50;
            if ($leadScoreRaw !== '') {
                if (! is_numeric($leadScoreRaw) || (int) $leadScoreRaw < 0 || (int) $leadScoreRaw > 100) {
                    $errors[] = [
                        'row' => $rowNumber,
                        'message' => "Invalid lead_score '{$leadScoreRaw}'. Must be between 0 and 100.",
                        'values' => $record,
                    ];

                    continue;
                }
                $leadScore = (int) $leadScoreRaw;
            }

            $website = trim((string) ($record['website'] ?? ''));
            if ($website !== '' && (mb_strlen($website) > 255 || ! preg_match(Contact::WEBSITE_PATTERN, $website))) {
                $errors[] = [
                    'row' => $rowNumber,
                    'message' => "Invalid website '{$website}'. Use an address such as example.com.",
                    'values' => $record,
                ];

                continue;
            }

            $companyName = mb_strtolower(trim((string) ($record['company'] ?? '')));
            $companyId = $companyName !== '' ? ($companiesByName[$companyName] ?? null) : null;

            $tagsRaw = trim((string) ($record['tags'] ?? ''));
            $tags = $tagsRaw !== ''
                ? array_values(array_filter(array_map('trim', explode(',', $tagsRaw))))
                : null;

            $payload = [
                'name' => $name,
                'email' => $email,
                'phone' => trim((string) ($record['phone'] ?? '')) ?: null,
                'role_title' => trim((string) ($record['role_title'] ?? '')) ?: null,
                'company_id' => $companyId,
                'lead_status' => $leadStatus,
                'lead_score' => $leadScore,
                'tags' => $tags,
                'notes' => trim((string) ($record['notes'] ?? '')) ?: null,
                'salutation' => mb_substr(trim((string) ($record['salutation'] ?? '')), 0, 20) ?: null,
                'website' => $website ?: null,
            ];

            if ($email !== null && isset($existingByEmail[$email])) {
                if ($duplicateMode === 'update') {
                    $existing = $existingByEmail[$email];
                    $existing->update(array_filter($payload, static fn ($v) => $v !== null));
                    $updated++;
                } else {
                    $skipped++;
                }

                continue;
            }

            $created = Contact::create([
                ...$payload,
                'is_lead' => $asLead || $request->boolean('is_lead'),
                'owner_id' => $request->user()->id,
            ]);

            if ($email !== null) {
                $existingByEmail[$email] = $created;
            }
            $imported++;
        }

        $entityLabel = $asLead ? 'Leads' : 'Contacts';
        $audit->record($asLead ? 'import.leads' : 'import.contacts', 'contact', null, [
            'total_rows' => count($rows),
            'imported' => $imported,
            'updated' => $updated,
            'skipped' => $skipped,
            'errors_count' => count($errors),
            'duplicate_mode' => $duplicateMode,
        ]);

        $report = [
            'entity' => $asLead ? 'leads' : 'contacts',
            'total_rows' => count($rows),
            'imported' => $imported,
            'updated' => $updated,
            'skipped' => $skipped,
            'errors' => $errors,
            'message' => "{$entityLabel} import complete: {$imported} imported, {$updated} updated, {$skipped} duplicate(s) skipped, ".count($errors).' error(s).',
        ];

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json($report);
        }

        return redirect()->back()
            ->with('success', $report['message'])
            ->with('importResult', $report);
    }

    public function importCompanies(Request $request, AuditService $audit): JsonResponse|RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:5120'],
            'mapping' => ['nullable'],
            'duplicate_mode' => ['nullable', 'in:skip,update'],
        ]);

        $duplicateMode = $validated['duplicate_mode'] ?? 'skip';
        [$headers, $rows] = $this->parseCsvFile($request->file('file')->getRealPath());

        if ($headers === []) {
            return $this->importErrorResponse($request, 'The uploaded CSV file is empty or missing a header row.');
        }

        $mapping = $this->resolveColumnMapping($headers, $validated['mapping'] ?? null, self::COMPANY_ALIASES);

        // Preload org companies by normalized domain to avoid N+1
        $existingByDomain = [];
        foreach (Company::query()->whereNotNull('domain')->get(['id', 'domain']) as $company) {
            $norm = $this->normalizeDomain((string) $company->domain);
            if ($norm !== '') {
                $existingByDomain[$norm] = $company;
            }
        }

        $imported = 0;
        $updated = 0;
        $skipped = 0;
        $errors = [];

        foreach ($rows as $index => $row) {
            $rowNumber = $index + 2;
            $record = $this->extractMappedRow($row, $mapping);

            $name = trim((string) ($record['name'] ?? ''));
            if ($name === '') {
                $errors[] = [
                    'row' => $rowNumber,
                    'message' => 'Company name is required.',
                    'values' => $record,
                ];

                continue;
            }

            $domainRaw = trim((string) ($record['domain'] ?? ''));
            $normalizedDomain = $domainRaw !== '' ? $this->normalizeDomain($domainRaw) : '';

            $arrRaw = trim((string) ($record['arr'] ?? ''));
            $arr = 0.0;
            if ($arrRaw !== '') {
                $cleanedArr = str_replace(['$', ',', ' '], '', $arrRaw);
                if (! is_numeric($cleanedArr) || (float) $cleanedArr < 0) {
                    $errors[] = [
                        'row' => $rowNumber,
                        'message' => "Invalid ARR amount '{$arrRaw}'.",
                        'values' => $record,
                    ];

                    continue;
                }
                $arr = (float) $cleanedArr;
            }

            $payload = [
                'name' => $name,
                'domain' => $normalizedDomain !== '' ? $normalizedDomain : null,
                'industry' => trim((string) ($record['industry'] ?? '')) ?: null,
                'size' => trim((string) ($record['size'] ?? '')) ?: null,
                'arr' => $arr,
                'location' => trim((string) ($record['location'] ?? '')) ?: null,
            ];

            if ($normalizedDomain !== '' && isset($existingByDomain[$normalizedDomain])) {
                if ($duplicateMode === 'update') {
                    $existing = $existingByDomain[$normalizedDomain];
                    $existing->update(array_filter($payload, static fn ($v) => $v !== null));
                    $updated++;
                } else {
                    $skipped++;
                }

                continue;
            }

            $created = Company::create($payload);
            if ($normalizedDomain !== '') {
                $existingByDomain[$normalizedDomain] = $created;
            }
            $imported++;
        }

        $audit->record('import.companies', 'company', null, [
            'total_rows' => count($rows),
            'imported' => $imported,
            'updated' => $updated,
            'skipped' => $skipped,
            'errors_count' => count($errors),
            'duplicate_mode' => $duplicateMode,
        ]);

        $report = [
            'entity' => 'companies',
            'total_rows' => count($rows),
            'imported' => $imported,
            'updated' => $updated,
            'skipped' => $skipped,
            'errors' => $errors,
            'message' => "Companies import complete: {$imported} imported, {$updated} updated, {$skipped} duplicate(s) skipped, ".count($errors).' error(s).',
        ];

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json($report);
        }

        return redirect()->back()
            ->with('success', $report['message'])
            ->with('importResult', $report);
    }

    /**
     * @return array{0: list<string>, 1: list<list<string>>}
     */
    private function parseCsvFile(string $path): array
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            return [[], []];
        }

        $headers = [];
        $rows = [];

        while (($line = fgetcsv($handle, 0, ',', '"', '')) !== false) {
            if ($line === [null] || $line === []) {
                continue;
            }

            // Skip completely whitespace-only rows
            $hasContent = false;
            foreach ($line as $cell) {
                if (trim((string) $cell) !== '') {
                    $hasContent = true;
                    break;
                }
            }
            if (! $hasContent) {
                continue;
            }

            if ($headers === []) {
                $headers = array_map(static function ($h, int $idx): string {
                    $clean = (string) $h;
                    if ($idx === 0) {
                        $clean = preg_replace('/^\xEF\xBB\xBF/', '', $clean) ?? $clean;
                    }

                    return trim($clean);
                }, $line, array_keys($line));

                continue;
            }

            $rows[] = array_map(static fn ($cell) => (string) $cell, $line);
        }

        fclose($handle);

        return [$headers, $rows];
    }

    /**
     * Map target fields => 0-based CSV column index.
     *
     * @param  list<string>  $headers
     * @param  array<string, list<string>>  $aliases
     * @return array<string, int>
     */
    private function resolveColumnMapping(array $headers, mixed $rawMapping, array $aliases): array
    {
        if (is_string($rawMapping) && $rawMapping !== '') {
            $decoded = json_decode($rawMapping, true);
            if (is_array($decoded)) {
                $rawMapping = $decoded;
            }
        }

        $headerIndexMap = [];
        foreach ($headers as $idx => $header) {
            $headerIndexMap[$header] = $idx;
            $headerIndexMap[mb_strtolower(str_replace([' ', '-'], '_', trim($header)))] = $idx;
        }

        $resolved = [];

        if (is_array($rawMapping) && $rawMapping !== []) {
            foreach ($rawMapping as $field => $source) {
                if ($source === null || $source === '') {
                    continue;
                }
                if (is_int($source) || ctype_digit((string) $source)) {
                    $idx = (int) $source;
                    if (isset($headers[$idx])) {
                        $resolved[(string) $field] = $idx;
                    }

                    continue;
                }
                $sourceKey = (string) $source;
                if (isset($headerIndexMap[$sourceKey])) {
                    $resolved[(string) $field] = $headerIndexMap[$sourceKey];
                } else {
                    $normKey = mb_strtolower(str_replace([' ', '-'], '_', trim($sourceKey)));
                    if (isset($headerIndexMap[$normKey])) {
                        $resolved[(string) $field] = $headerIndexMap[$normKey];
                    }
                }
            }

            return $resolved;
        }

        // Auto-match by aliases
        foreach ($aliases as $field => $candidates) {
            foreach ($candidates as $candidate) {
                if (isset($headerIndexMap[$candidate])) {
                    $resolved[$field] = $headerIndexMap[$candidate];
                    break;
                }
            }
        }

        return $resolved;
    }

    /**
     * @param  list<string>  $row
     * @param  array<string, int>  $mapping
     * @return array<string, string>
     */
    private function extractMappedRow(array $row, array $mapping): array
    {
        $data = [];
        foreach ($mapping as $field => $idx) {
            $data[$field] = $row[$idx] ?? '';
        }

        return $data;
    }

    private function normalizeDomain(string $domain): string
    {
        $clean = mb_strtolower(trim($domain));
        $clean = preg_replace('#^https?://#', '', $clean) ?? $clean;
        $clean = preg_replace('#^www\.#', '', $clean) ?? $clean;
        $clean = explode('/', $clean)[0] ?? $clean;

        return trim($clean);
    }

    private function importErrorResponse(Request $request, string $message): JsonResponse|RedirectResponse
    {
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'message' => $message,
                'errors' => ['file' => [$message]],
            ], 422);
        }

        return redirect()->back()->withErrors(['file' => $message]);
    }
}
