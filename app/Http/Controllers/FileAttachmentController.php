<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\Deal;
use App\Models\Expense;
use App\Models\FileAttachment;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\Property;
use App\Models\Quote;
use App\Models\Task;
use App\Models\Ticket;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FileAttachmentController extends Controller
{
    /**
     * @var array<string, class-string<Model>>
     */
    private const ATTACHABLE_MAP = [
        'company' => Company::class,
        'contact' => Contact::class,
        'project' => Project::class,
        'deal' => Deal::class,
        'contract' => Contract::class,
        'ticket' => Ticket::class,
        'expense' => Expense::class,
        'invoice' => Invoice::class,
        'quote' => Quote::class,
        'property' => Property::class,
        'task' => Task::class,
    ];

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $category = trim((string) $request->query('category', ''));
        $folder = trim((string) $request->query('folder', ''));
        $entityType = trim((string) $request->query('entity_type', ''));

        $allFiles = FileAttachment::query()
            ->with('uploader:id,name,email,avatar_color')
            ->latest('id')
            ->get();

        // Preload entity names for linking badges
        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'name']);
        $projects = Project::query()->orderBy('name')->get(['id', 'name']);
        $deals = Deal::query()->orderBy('title')->get(['id', 'title']);
        $contracts = Contract::query()->orderBy('number')->get(['id', 'number', 'title']);
        $expenses = Expense::query()->latest('id')->limit(100)->get(['id', 'vendor', 'category', 'amount']);
        $tickets = Ticket::query()->latest('id')->limit(100)->get(['id', 'number', 'subject']);

        $companyMap = $companies->keyBy('id');
        $contactMap = $contacts->keyBy('id');
        $projectMap = $projects->keyBy('id');
        $dealMap = $deals->keyBy('id');
        $contractMap = $contracts->keyBy('id');
        $expenseMap = $expenses->keyBy('id');
        $ticketMap = $tickets->keyBy('id');

        $enriched = $allFiles->map(function (FileAttachment $file) use (
            $companyMap,
            $contactMap,
            $projectMap,
            $dealMap,
            $contractMap,
            $expenseMap,
            $ticketMap
        ): array {
            $resolvedCategory = $file->category
                ?: FileAttachment::detectCategory($file->mime_type, $file->original_name, $file->attachable_type);

            [$targetLabel, $targetUrl] = match ($file->attachable_type) {
                'company' => [
                    $companyMap->get($file->attachable_id)?->name ?? "Company #{$file->attachable_id}",
                    "/companies/{$file->attachable_id}",
                ],
                'contact' => [
                    $contactMap->get($file->attachable_id)?->name ?? "Contact #{$file->attachable_id}",
                    "/contacts/{$file->attachable_id}",
                ],
                'project' => [
                    $projectMap->get($file->attachable_id)?->name ?? "Project #{$file->attachable_id}",
                    "/projects/{$file->attachable_id}",
                ],
                'deal' => [
                    $dealMap->get($file->attachable_id)?->title ?? "Deal #{$file->attachable_id}",
                    '/deals',
                ],
                'contract' => [
                    ($contractMap->get($file->attachable_id)?->number ?? "Contract #{$file->attachable_id}"),
                    "/contracts/{$file->attachable_id}",
                ],
                'expense' => [
                    'Expense: '.($expenseMap->get($file->attachable_id)?->vendor ?? "#{$file->attachable_id}"),
                    '/expenses',
                ],
                'ticket' => [
                    $ticketMap->get($file->attachable_id)?->number ?? "Ticket #{$file->attachable_id}",
                    "/tickets/{$file->attachable_id}",
                ],
                'invoice' => [
                    "Invoice #{$file->attachable_id}",
                    "/invoices/{$file->attachable_id}",
                ],
                'quote' => [
                    "Quote #{$file->attachable_id}",
                    "/quotes/{$file->attachable_id}",
                ],
                'property' => [
                    "Property #{$file->attachable_id}",
                    "/properties/{$file->attachable_id}",
                ],
                'task' => [
                    "Task #{$file->attachable_id}",
                    '/tasks',
                ],
                default => ['Workspace Library', null],
            };

            return [
                ...$file->toArray(),
                'category' => $resolvedCategory,
                'target_label' => $targetLabel,
                'target_url' => $targetUrl,
                'preview_url' => "/files/{$file->id}/preview",
                'download_url' => "/files/{$file->id}/download",
            ];
        });

        $filtered = $enriched->filter(function (array $item) use ($search, $category, $folder, $entityType): bool {
            if ($category !== '') {
                if ($category === 'client_visible') {
                    if (empty($item['visible_to_client'])) {
                        return false;
                    }
                } elseif (($item['category'] ?? '') !== $category) {
                    return false;
                }
            }

            if ($folder !== '' && ($item['folder'] ?? '') !== $folder) {
                return false;
            }

            if ($entityType !== '' && ($item['attachable_type'] ?? '') !== $entityType) {
                return false;
            }

            if ($search !== '') {
                $q = mb_strtolower($search);
                $haystack = mb_strtolower(implode(' ', [
                    $item['original_name'] ?? '',
                    $item['description'] ?? '',
                    $item['folder'] ?? '',
                    $item['target_label'] ?? '',
                    $item['mime_type'] ?? '',
                ]));
                if (! str_contains($haystack, $q)) {
                    return false;
                }
            }

            return true;
        })->values();

        $totalBytes = (int) $allFiles->sum('size_bytes');
        $folders = $allFiles->pluck('folder')
            ->filter(fn ($f) => is_string($f) && trim($f) !== '')
            ->unique()
            ->sort()
            ->values();

        return Inertia::render('Media/Index', [
            'files' => $filtered,
            'kpis' => [
                'totalFiles' => $allFiles->count(),
                'totalBytes' => $totalBytes,
                'readableTotalSize' => $this->formatBytes($totalBytes),
                'photosCount' => $enriched->where('category', 'photo')->count(),
                'pdfsCount' => $enriched->whereIn('category', ['pdf', 'document'])->count(),
                'videosCount' => $enriched->where('category', 'video')->count(),
                'receiptsCount' => $enriched->where('category', 'receipt')->count(),
            ],
            'folders' => $folders,
            'entities' => [
                'companies' => $companies,
                'contacts' => $contacts,
                'projects' => $projects,
                'deals' => $deals,
                'contracts' => $contracts,
                'expenses' => $expenses,
                'tickets' => $tickets,
            ],
            'filters' => [
                'search' => $search,
                'category' => $category,
                'folder' => $folder,
                'entity_type' => $entityType,
            ],
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if($orgId === null, 403, 'No active organization.');

        $validated = $request->validate([
            'file' => ['nullable', 'file', 'max:51200'],
            'files' => ['nullable', 'array'],
            'files.*' => ['file', 'max:51200'],
            'attachable_type' => ['nullable', 'string', Rule::in(FileAttachment::ATTACHABLE_TYPES)],
            'attachable_id' => ['nullable', 'integer', 'min:0'],
            'category' => ['nullable', 'string', Rule::in([...FileAttachment::CATEGORIES, 'auto'])],
            'folder' => ['nullable', 'string', 'max:100'],
            'visible_to_client' => ['nullable', 'boolean'],
            'description' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var array<int, UploadedFile> $uploadedFiles */
        $uploadedFiles = [];
        if ($request->hasFile('file')) {
            $single = $request->file('file');
            if ($single instanceof UploadedFile) {
                $uploadedFiles[] = $single;
            }
        }
        if ($request->hasFile('files')) {
            foreach ((array) $request->file('files') as $f) {
                if ($f instanceof UploadedFile) {
                    $uploadedFiles[] = $f;
                }
            }
        }

        if (empty($uploadedFiles)) {
            return redirect()->back()->withErrors(['file' => 'Please select at least one file to upload.']);
        }

        $attachableType = $validated['attachable_type'] ?? 'workspace';
        $attachableId = (int) ($validated['attachable_id'] ?? 0);

        if ($attachableType !== 'workspace') {
            $modelClass = self::ATTACHABLE_MAP[$attachableType] ?? null;
            abort_if($modelClass === null || $attachableId < 1, 422, 'Invalid target entity.');
            $target = $modelClass::query()->find($attachableId);
            abort_unless($target !== null, 404, 'Target record not found in active organization.');
        } else {
            $attachableId = $orgId;
        }

        $explicitCategory = ($validated['category'] ?? 'auto') !== 'auto'
            ? $validated['category']
            : null;
        $folder = isset($validated['folder']) && trim((string) $validated['folder']) !== ''
            ? trim((string) $validated['folder'])
            : null;

        $createdCount = 0;
        $firstFileName = '';

        foreach ($uploadedFiles as $uploadedFile) {
            $storedPath = Storage::disk('local')->putFile("org_{$orgId}/attachments", $uploadedFile);
            $mimeType = $uploadedFile->getClientMimeType() ?: $uploadedFile->getMimeType();
            $originalName = $uploadedFile->getClientOriginalName();
            $resolvedCategory = $explicitCategory
                ?: FileAttachment::detectCategory($mimeType, $originalName, $attachableType);

            $attachment = FileAttachment::create([
                'org_id' => $orgId,
                'attachable_type' => $attachableType,
                'attachable_id' => $attachableId,
                'uploaded_by' => Auth::id(),
                'original_name' => $originalName,
                'stored_path' => $storedPath,
                'mime_type' => $mimeType,
                'category' => $resolvedCategory,
                'folder' => $folder,
                'size_bytes' => (int) ($uploadedFile->getSize() ?? 0),
                'visible_to_client' => (bool) ($validated['visible_to_client'] ?? false),
                'description' => $validated['description'] ?? null,
            ]);

            if ($createdCount === 0) {
                $firstFileName = $attachment->original_name;
            }
            $createdCount++;

            $audit->record('file.uploaded', 'file_attachment', $attachment->id, [
                'attachable_type' => $attachment->attachable_type,
                'attachable_id' => $attachment->attachable_id,
                'category' => $attachment->category,
                'original_name' => $attachment->original_name,
                'size_bytes' => $attachment->size_bytes,
            ]);
        }

        $msg = $createdCount === 1
            ? "Uploaded \"{$firstFileName}\"."
            : "Uploaded {$createdCount} files to Media Library.";

        return redirect()->back()->with('success', $msg);
    }

    public function update(Request $request, FileAttachment $file, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'category' => ['sometimes', 'required', 'string', Rule::in(FileAttachment::CATEGORIES)],
            'folder' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:500'],
            'visible_to_client' => ['sometimes', 'boolean'],
        ]);

        $file->update([
            'category' => $validated['category'] ?? $file->category,
            'folder' => array_key_exists('folder', $validated)
                ? (trim((string) $validated['folder']) ?: null)
                : $file->folder,
            'description' => array_key_exists('description', $validated)
                ? $validated['description']
                : $file->description,
            'visible_to_client' => array_key_exists('visible_to_client', $validated)
                ? (bool) $validated['visible_to_client']
                : $file->visible_to_client,
        ]);

        $audit->record('file.updated', 'file_attachment', $file->id, [
            'original_name' => $file->original_name,
            'category' => $file->category,
            'folder' => $file->folder,
        ]);

        return redirect()->back()->with('success', "Updated \"{$file->original_name}\".");
    }

    public function preview(FileAttachment $file): StreamedResponse
    {
        abort_unless(
            $file->stored_path && Storage::disk('local')->exists($file->stored_path),
            404,
            'File not found.'
        );

        $mime = $file->mime_type ?: 'application/octet-stream';
        $safeName = str_replace('"', '', $file->original_name);

        return Storage::disk('local')->response($file->stored_path, $safeName, [
            'Content-Type' => $mime,
            'Content-Disposition' => 'inline; filename="'.$safeName.'"',
        ]);
    }

    public function download(FileAttachment $file): StreamedResponse
    {
        abort_unless(
            $file->stored_path && Storage::disk('local')->exists($file->stored_path),
            404,
            'File not found.'
        );

        return Storage::disk('local')->download($file->stored_path, $file->original_name);
    }

    public function toggleClient(FileAttachment $file, AuditService $audit): RedirectResponse
    {
        $file->update([
            'visible_to_client' => ! $file->visible_to_client,
        ]);

        $audit->record('file.client_visibility_toggled', 'file_attachment', $file->id, [
            'original_name' => $file->original_name,
            'visible_to_client' => $file->visible_to_client,
        ]);

        return redirect()->back()->with(
            'success',
            $file->visible_to_client
                ? "Marked \"{$file->original_name}\" visible to client."
                : "Hid \"{$file->original_name}\" from client."
        );
    }

    public function destroy(FileAttachment $file, AuditService $audit): RedirectResponse
    {
        $id = $file->id;
        $name = $file->original_name;

        if ($file->stored_path && Storage::disk('local')->exists($file->stored_path)) {
            Storage::disk('local')->delete($file->stored_path);
        }

        $file->delete();

        $audit->record('file.deleted', 'file_attachment', $id, [
            'original_name' => $name,
        ]);

        return redirect()->back()->with('success', "Deleted \"{$name}\".");
    }

    private function formatBytes(int $bytes): string
    {
        if ($bytes < 1024) {
            return max(0, $bytes).' B';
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
}
