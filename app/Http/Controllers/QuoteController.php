<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\PortalComment;
use App\Models\Quote;
use App\Models\WorkspacePaymentGateway;
use App\Services\AuditService;
use App\Services\BillingPdfService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class QuoteController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));

        $quotes = Quote::query()
            ->with([
                'company:id,name',
                'contact:id,name,email',
                'deal:id,title',
                'paymentGateway:id,provider,display_name,mode',
                'lineItems',
                'invoices:id,quote_id,number,status',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(number) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(title, "")) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(po_number, "")) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(reference, "")) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(notes, "")) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('contact', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('deal', fn ($dq) => $dq->whereRaw('LOWER(title) LIKE ?', [$like]));
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->latest('id')
            ->get();

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
        $deals = Deal::query()->orderBy('title')->get(['id', 'company_id', 'contact_id', 'title', 'value']);
        [$products, $paymentGateways] = $this->activeBillingCatalog();

        return Inertia::render('Quotes/Index', [
            'quotes' => $quotes,
            'companies' => $companies,
            'contacts' => $contacts,
            'deals' => $deals,
            'products' => $products,
            'paymentGateways' => $paymentGateways,
            'filters' => [
                'search' => $search,
                'status' => $status,
            ],
        ]);
    }

    public function show(Quote $quote): Response
    {
        $quote->load([
            'company',
            'contact',
            'deal',
            'paymentGateway:id,provider,display_name,mode',
            'lineItems',
            'invoices:id,quote_id,number,status,total,issue_date',
            'portalComments',
        ]);

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
        $deals = Deal::query()->orderBy('title')->get(['id', 'company_id', 'contact_id', 'title', 'value']);
        [$products, $paymentGateways] = $this->activeBillingCatalog();

        return Inertia::render('Quotes/Show', [
            'quote' => $quote,
            'companies' => $companies,
            'contacts' => $contacts,
            'deals' => $deals,
            'products' => $products,
            'paymentGateways' => $paymentGateways,
            'documentTheme' => TenantContext::organization()?->documentTemplateConfig(),
        ]);
    }

    public function print(Quote $quote): Response
    {
        $quote->load([
            'organization:id,name,slug,plan',
            'company',
            'contact',
            'deal:id,title',
            'paymentGateway:id,provider,display_name,mode',
            'lineItems',
        ]);

        return Inertia::render('Quotes/Print', [
            'quote' => $quote,
            'documentTheme' => TenantContext::organization()?->documentTemplateConfig(),
        ]);
    }

    public function downloadPdf(Quote $quote, BillingPdfService $pdf): HttpResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $binary = $pdf->renderQuotePdf($quote, $org->name);
        $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) $quote->number).'.pdf';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function addComment(Request $request, Quote $quote, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:2000'],
        ]);

        $user = $request->user();
        $comment = PortalComment::create([
            'org_id' => $quote->org_id,
            'user_id' => $user?->id,
            'commentable_type' => 'quote',
            'commentable_id' => $quote->id,
            'author_name' => $user?->name ?? 'Team Member',
            'author_type' => 'team',
            'body' => trim($validated['body']),
        ]);

        $audit->record('quote.commented', 'quote', $quote->id, [
            'comment_id' => $comment->id,
            'source' => 'workspace',
        ]);

        return redirect()->back()->with('success', 'Comment added.');
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateQuote($request, true);

        $quote = DB::transaction(function () use ($validated) {
            $quote = Quote::create([
                'deal_id' => $validated['deal_id'] ?? null,
                'company_id' => $validated['company_id'] ?? null,
                'contact_id' => $validated['contact_id'] ?? null,
                'title' => $validated['title'] ?? null,
                'status' => $validated['status'] ?? 'draft',
                'issue_date' => $validated['issue_date'] ?? now()->toDateString(),
                'valid_until' => $validated['valid_until'] ?? null,
                'currency' => strtoupper($validated['currency'] ?? 'USD'),
                'tax_rate' => $validated['tax_rate'] ?? 0,
                'discount' => $validated['discount'] ?? 0,
                'notes' => $validated['notes'] ?? null,
                'requested_payment_methods' => $validated['requested_payment_methods'] ?? null,
                'preferred_payment_method' => $validated['preferred_payment_method'] ?? null,
                'payment_gateway_id' => $validated['payment_gateway_id'] ?? null,
                'payment_instructions' => $validated['payment_instructions'] ?? null,
                'terms_conditions' => $validated['terms_conditions'] ?? null,
                'po_number' => $validated['po_number'] ?? null,
                'reference' => $validated['reference'] ?? null,
            ]);

            $quote->syncLineItems($validated['line_items']);

            return $quote->fresh(['lineItems']);
        });

        $audit->record('quote.created', 'quote', $quote->id, [
            'number' => $quote->number,
            'total' => $quote->total,
        ]);

        return redirect("/quotes/{$quote->id}")
            ->with('success', "Quote {$quote->number} created.");
    }

    public function update(Request $request, Quote $quote, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateQuote($request, false);

        DB::transaction(function () use ($quote, $validated) {
            $quote->update([
                'deal_id' => array_key_exists('deal_id', $validated) ? $validated['deal_id'] : $quote->deal_id,
                'company_id' => array_key_exists('company_id', $validated) ? $validated['company_id'] : $quote->company_id,
                'contact_id' => array_key_exists('contact_id', $validated) ? $validated['contact_id'] : $quote->contact_id,
                'title' => array_key_exists('title', $validated) ? $validated['title'] : $quote->title,
                'status' => $validated['status'] ?? $quote->status,
                'issue_date' => $validated['issue_date'] ?? $quote->issue_date,
                'valid_until' => array_key_exists('valid_until', $validated) ? $validated['valid_until'] : $quote->valid_until,
                'currency' => isset($validated['currency']) ? strtoupper($validated['currency']) : $quote->currency,
                'tax_rate' => $validated['tax_rate'] ?? $quote->tax_rate,
                'discount' => $validated['discount'] ?? $quote->discount,
                'notes' => array_key_exists('notes', $validated) ? $validated['notes'] : $quote->notes,
                'requested_payment_methods' => array_key_exists('requested_payment_methods', $validated)
                    ? $validated['requested_payment_methods']
                    : $quote->requested_payment_methods,
                'preferred_payment_method' => array_key_exists('preferred_payment_method', $validated)
                    ? $validated['preferred_payment_method']
                    : $quote->preferred_payment_method,
                'payment_gateway_id' => array_key_exists('payment_gateway_id', $validated)
                    ? $validated['payment_gateway_id']
                    : $quote->payment_gateway_id,
                'payment_instructions' => array_key_exists('payment_instructions', $validated)
                    ? $validated['payment_instructions']
                    : $quote->payment_instructions,
                'terms_conditions' => array_key_exists('terms_conditions', $validated)
                    ? $validated['terms_conditions']
                    : $quote->terms_conditions,
                'po_number' => array_key_exists('po_number', $validated) ? $validated['po_number'] : $quote->po_number,
                'reference' => array_key_exists('reference', $validated) ? $validated['reference'] : $quote->reference,
            ]);

            if (array_key_exists('line_items', $validated)) {
                $quote->syncLineItems($validated['line_items']);
            } else {
                $quote->recalculateTotals();
            }
        });

        $audit->record('quote.updated', 'quote', $quote->id, [
            'number' => $quote->number,
            'total' => $quote->total,
        ]);

        return redirect()->back()->with('success', "Quote {$quote->number} updated.");
    }

    public function destroy(Quote $quote, AuditService $audit): RedirectResponse
    {
        $id = $quote->id;
        $number = $quote->number;

        $quote->delete();

        $audit->record('quote.deleted', 'quote', $id, [
            'number' => $number,
        ]);

        return redirect()->route('quotes.index')
            ->with('success', "Quote {$number} deleted.");
    }

    public function markSent(Quote $quote, AuditService $audit): RedirectResponse
    {
        $quote->update(['status' => 'sent']);

        $audit->record('quote.sent', 'quote', $quote->id, [
            'number' => $quote->number,
        ]);

        return redirect()->back()->with('success', "Quote {$quote->number} marked as sent.");
    }

    public function decline(Quote $quote, AuditService $audit): RedirectResponse
    {
        $quote->update(['status' => 'declined']);

        $audit->record('quote.declined', 'quote', $quote->id, [
            'number' => $quote->number,
        ]);

        return redirect()->back()->with('success', "Quote {$quote->number} marked as declined.");
    }

    public function duplicate(Quote $quote, AuditService $audit): RedirectResponse
    {
        $quote->load('lineItems');

        $copy = DB::transaction(function () use ($quote) {
            $copy = Quote::create([
                'deal_id' => $quote->deal_id,
                'company_id' => $quote->company_id,
                'contact_id' => $quote->contact_id,
                'title' => $quote->title,
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'valid_until' => now()->addDays(30)->toDateString(),
                'currency' => $quote->currency ?: 'USD',
                'tax_rate' => $quote->tax_rate,
                'discount' => $quote->discount,
                'notes' => $quote->notes,
                'requested_payment_methods' => $quote->requested_payment_methods,
                'preferred_payment_method' => $quote->preferred_payment_method,
                'payment_gateway_id' => $quote->payment_gateway_id,
                'payment_instructions' => $quote->payment_instructions,
                'terms_conditions' => $quote->terms_conditions,
                'po_number' => $quote->po_number,
                'reference' => $quote->reference,
            ]);

            $items = $quote->lineItems->map(fn ($item) => [
                'description' => $item->description,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'position' => $item->position,
            ])->all();

            $copy->syncLineItems($items);

            return $copy->fresh(['lineItems']);
        });

        $audit->record('quote.duplicated', 'quote', $copy->id, [
            'source_quote_id' => $quote->id,
            'number' => $copy->number,
            'total' => $copy->total,
        ]);

        return redirect("/quotes/{$copy->id}")
            ->with('success', "Quote {$quote->number} duplicated as {$copy->number}.");
    }

    public function accept(
        Quote $quote,
        AuditService $audit,
        WebhookService $webhooks
    ): RedirectResponse {
        $quote->load('lineItems');

        $invoice = DB::transaction(function () use ($quote) {
            $quote->update(['status' => 'accepted']);

            $invoice = Invoice::create([
                'org_id' => $quote->org_id,
                'quote_id' => $quote->id,
                'company_id' => $quote->company_id,
                'contact_id' => $quote->contact_id,
                'title' => $quote->title,
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'due_date' => now()->addDays(30)->toDateString(),
                'currency' => $quote->currency ?: 'USD',
                'tax_rate' => $quote->tax_rate,
                'discount' => $quote->discount,
                'notes' => $quote->notes,
                'requested_payment_methods' => $quote->requested_payment_methods,
                'preferred_payment_method' => $quote->preferred_payment_method,
                'payment_gateway_id' => $quote->payment_gateway_id,
                'payment_instructions' => $quote->payment_instructions,
                'terms_conditions' => $quote->terms_conditions,
                'po_number' => $quote->po_number,
                'reference' => $quote->reference,
            ]);

            $items = $quote->lineItems->map(fn ($item) => [
                'description' => $item->description,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'position' => $item->position,
            ])->all();

            $invoice->syncLineItems($items);

            return $invoice->fresh(['lineItems']);
        });

        $audit->record('quote.accepted', 'quote', $quote->id, [
            'number' => $quote->number,
            'invoice_id' => $invoice->id,
            'invoice_number' => $invoice->number,
        ]);

        $audit->record('invoice.created', 'invoice', $invoice->id, [
            'number' => $invoice->number,
            'quote_id' => $quote->id,
            'total' => $invoice->total,
        ]);

        $webhooks->dispatch('invoice.created', $invoice->toArray());

        return redirect("/invoices/{$invoice->id}")
            ->with('success', "Quote {$quote->number} accepted and converted to Invoice {$invoice->number}.");
    }

    public function createFromDeal(Request $request, Deal $deal, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'valid_until' => ['nullable', 'date'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'discount' => ['nullable', 'numeric', 'min:0'],
        ]);

        $quote = DB::transaction(function () use ($deal, $validated) {
            $quote = Quote::create([
                'deal_id' => $deal->id,
                'company_id' => $deal->company_id,
                'contact_id' => $deal->contact_id,
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'valid_until' => $validated['valid_until'] ?? now()->addDays(30)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => $validated['tax_rate'] ?? 0,
                'discount' => $validated['discount'] ?? 0,
                'notes' => $deal->notes ?: "Proposal quote for {$deal->title}.",
            ]);

            $quote->syncLineItems([
                [
                    'description' => $deal->title,
                    'quantity' => 1,
                    'unit_price' => (float) ($deal->value ?? 0),
                    'position' => 1,
                ],
            ]);

            return $quote->fresh(['lineItems']);
        });

        $audit->record('quote.created', 'quote', $quote->id, [
            'number' => $quote->number,
            'deal_id' => $deal->id,
            'total' => $quote->total,
        ]);

        return redirect("/quotes/{$quote->id}")
            ->with('success', "Quote {$quote->number} created from deal \"{$deal->title}\".");
    }

    private function activeBillingCatalog(): array
    {
        $products = Product::query()
            ->where('status', 'active')
            ->orderBy('name')
            ->get(['id', 'name', 'sku', 'unit_price', 'currency', 'description']);

        $paymentGateways = WorkspacePaymentGateway::query()
            ->where('is_enabled', true)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->get(['id', 'provider', 'display_name', 'is_default', 'mode']);

        return [$products, $paymentGateways];
    }

    private function validateQuote(Request $request, bool $requireLineItems): array
    {
        $orgId = TenantContext::id();

        return $request->validate([
            'deal_id' => [
                'nullable',
                'integer',
                Rule::exists('deals', 'id')->where('org_id', $orgId),
            ],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'title' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'in:draft,sent,accepted,declined'],
            'issue_date' => ['nullable', 'date'],
            'valid_until' => ['nullable', 'date'],
            'currency' => ['nullable', 'string', 'size:3'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string'],
            'requested_payment_methods' => ['nullable', 'array'],
            'requested_payment_methods.*' => ['string', 'max:60'],
            'preferred_payment_method' => ['nullable', 'string', 'max:60'],
            'payment_gateway_id' => [
                'nullable',
                'integer',
                Rule::exists('workspace_payment_gateways', 'id')->where('org_id', $orgId),
            ],
            'payment_instructions' => ['nullable', 'string'],
            'terms_conditions' => ['nullable', 'string'],
            'po_number' => ['nullable', 'string', 'max:80'],
            'reference' => ['nullable', 'string', 'max:120'],
            'line_items' => [$requireLineItems ? 'required' : 'sometimes', 'array', 'min:1'],
            'line_items.*.description' => ['required', 'string', 'max:255'],
            'line_items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'line_items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'line_items.*.position' => ['nullable', 'integer', 'min:0'],
        ]);
    }
}
