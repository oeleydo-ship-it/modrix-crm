<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\CreditNote;
use App\Models\Invoice;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class CreditNoteController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));

        $creditNotes = CreditNote::query()
            ->with([
                'company:id,name',
                'invoice:id,number,status,currency,total,amount_paid',
                'lineItems',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(number) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(reference, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(notes, \'\')) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('invoice', fn ($iq) => $iq->whereRaw('LOWER(number) LIKE ?', [$like]));
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->latest('id')
            ->get();

        $allCreditNotes = CreditNote::query()->get(['id', 'status', 'total', 'amount_applied']);

        $totalOpen = 0.0;
        $totalApplied = 0.0;
        $openCount = 0;

        foreach ($allCreditNotes as $cn) {
            $totalApplied += (float) $cn->amount_applied;
            if ($cn->status === 'open') {
                $totalOpen += $cn->remainingCredits();
                $openCount++;
            }
        }

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $openInvoices = Invoice::query()
            ->with('company:id,name')
            ->whereNotIn('status', ['paid', 'void'])
            ->orderByDesc('id')
            ->get(['id', 'company_id', 'number', 'status', 'currency', 'total', 'amount_paid']);

        return Inertia::render('CreditNotes/Index', [
            'creditNotes' => $creditNotes,
            'kpis' => [
                'totalOpen' => round($totalOpen, 2),
                'totalApplied' => round($totalApplied, 2),
                'openCount' => $openCount,
                'totalCount' => $allCreditNotes->count(),
            ],
            'companies' => $companies,
            'openInvoices' => $openInvoices,
            'filters' => [
                'search' => $search,
                'status' => $status,
            ],
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'invoice_id' => [
                'nullable',
                'integer',
                Rule::exists('invoices', 'id')->where('org_id', $orgId),
            ],
            'status' => ['nullable', 'in:open,closed,void'],
            'issue_date' => ['nullable', 'date'],
            'currency' => ['nullable', 'string', 'size:3'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'reference' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string'],
            'line_items' => ['required', 'array', 'min:1'],
            'line_items.*.description' => ['required', 'string', 'max:255'],
            'line_items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'line_items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'line_items.*.position' => ['nullable', 'integer', 'min:0'],
        ]);

        $companyId = $validated['company_id'] ?? null;
        if ($companyId === null && ! empty($validated['invoice_id'])) {
            $companyId = Invoice::query()->find((int) $validated['invoice_id'])?->company_id;
        }

        $creditNote = DB::transaction(function () use ($validated, $companyId) {
            $creditNote = CreditNote::create([
                'company_id' => $companyId,
                'invoice_id' => $validated['invoice_id'] ?? null,
                'status' => $validated['status'] ?? 'open',
                'issue_date' => $validated['issue_date'] ?? now()->toDateString(),
                'currency' => strtoupper($validated['currency'] ?? 'USD'),
                'tax_rate' => $validated['tax_rate'] ?? 0,
                'discount' => $validated['discount'] ?? 0,
                'amount_applied' => 0,
                'reference' => $validated['reference'] ?? null,
                'notes' => $validated['notes'] ?? null,
            ]);

            $creditNote->syncLineItems($validated['line_items']);

            return $creditNote->fresh(['lineItems']);
        });

        $audit->record('credit_note.created', 'credit_note', $creditNote->id, [
            'number' => $creditNote->number,
            'total' => $creditNote->total,
        ]);

        return redirect()->back()->with('success', "Credit Note {$creditNote->number} created.");
    }

    public function apply(Request $request, CreditNote $creditNote, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'invoice_id' => [
                'required',
                'integer',
                Rule::exists('invoices', 'id')->where('org_id', $orgId),
            ],
            'amount' => ['required', 'numeric', 'min:0.01'],
        ]);

        if ($creditNote->status === 'void') {
            throw ValidationException::withMessages([
                'amount' => 'Cannot apply a void credit note.',
            ]);
        }

        $remaining = $creditNote->remainingCredits();
        $amount = round((float) $validated['amount'], 2);

        if ($amount <= 0 || $amount > $remaining) {
            throw ValidationException::withMessages([
                'amount' => 'Amount must be greater than 0 and not exceed remaining credits ($'.number_format($remaining, 2).').',
            ]);
        }

        $invoice = Invoice::query()->findOrFail((int) $validated['invoice_id']);

        if ($invoice->status === 'void') {
            throw ValidationException::withMessages([
                'invoice_id' => 'Cannot apply a credit note to a void invoice.',
            ]);
        }

        DB::transaction(function () use ($creditNote, $invoice, $amount) {
            $newApplied = round((float) $creditNote->amount_applied + $amount, 2);
            $creditNote->amount_applied = $newApplied;

            if ($creditNote->remainingCredits() <= 0) {
                $creditNote->status = 'closed';
            }

            $creditNote->save();

            $newPaid = round((float) $invoice->amount_paid + $amount, 2);
            $invoice->amount_paid = $newPaid;

            if ($newPaid >= round((float) $invoice->total, 2) && (float) $invoice->total > 0) {
                $invoice->status = 'paid';
                $invoice->paid_at = $invoice->paid_at ?? now();
            }

            $invoice->save();
        });

        $audit->record('credit_note.applied', 'credit_note', $creditNote->id, [
            'number' => $creditNote->number,
            'invoice_id' => $invoice->id,
            'invoice_number' => $invoice->number,
            'amount' => $amount,
            'credit_note_status' => $creditNote->status,
            'invoice_status' => $invoice->status,
        ]);

        return redirect()->back()->with(
            'success',
            'Applied $'.number_format($amount, 2)." from {$creditNote->number} to {$invoice->number}."
        );
    }

    public function destroy(CreditNote $creditNote, AuditService $audit): RedirectResponse
    {
        $id = $creditNote->id;
        $number = $creditNote->number;

        $creditNote->delete();

        $audit->record('credit_note.deleted', 'credit_note', $id, [
            'number' => $number,
        ]);

        return redirect()->back()->with('success', "Credit Note {$number} deleted.");
    }
}
