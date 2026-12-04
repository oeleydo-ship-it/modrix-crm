<?php

namespace App\Http\Controllers;

use App\Mail\ContactTemplateMail;
use App\Models\Activity;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\EmailTemplate;
use App\Services\AiService;
use App\Services\AuditService;
use App\Support\TenantContext;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class EmailTemplateController extends Controller
{
    public function index(Request $request): Response|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $category = trim((string) $request->query('category', ''));
        $search = trim((string) $request->query('search', ''));

        $templates = EmailTemplate::query()
            ->with('creator:id,name,avatar_color')
            ->when($category !== '', fn ($q) => $q->where('category', $category))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(subject) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(body) LIKE ?', [$like]);
                });
            })
            ->orderBy('name')
            ->get();

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'templates' => $templates,
            ]);
        }

        return Inertia::render('EmailTemplates/Index', [
            'templates' => $templates,
            'categories' => EmailTemplate::CATEGORIES,
            'filters' => [
                'category' => $category,
                'search' => $search,
            ],
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string'],
            'category' => ['nullable', 'string', Rule::in(EmailTemplate::CATEGORIES)],
        ]);

        $template = EmailTemplate::create([
            'name' => $validated['name'],
            'subject' => $validated['subject'],
            'body' => $validated['body'],
            'category' => $validated['category'] ?? 'general',
            'created_by' => $request->user()->id,
        ]);

        $audit->record('email_template.created', 'email_template', $template->id, [
            'name' => $template->name,
            'category' => $template->category,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['template' => $template->load('creator:id,name,avatar_color')], 201);
        }

        return redirect()->back()->with('success', 'Email template created.');
    }

    public function update(
        Request $request,
        EmailTemplate $emailTemplate,
        AuditService $audit
    ): RedirectResponse|JsonResponse {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string'],
            'category' => ['nullable', 'string', Rule::in(EmailTemplate::CATEGORIES)],
        ]);

        $emailTemplate->update([
            'name' => $validated['name'],
            'subject' => $validated['subject'],
            'body' => $validated['body'],
            'category' => $validated['category'] ?? $emailTemplate->category,
        ]);

        $audit->record('email_template.updated', 'email_template', $emailTemplate->id, [
            'name' => $emailTemplate->name,
            'category' => $emailTemplate->category,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['template' => $emailTemplate->fresh('creator:id,name,avatar_color')]);
        }

        return redirect()->back()->with('success', 'Email template updated.');
    }

    public function destroy(
        Request $request,
        EmailTemplate $emailTemplate,
        AuditService $audit
    ): RedirectResponse|JsonResponse {
        $id = $emailTemplate->id;
        $name = $emailTemplate->name;
        $emailTemplate->delete();

        $audit->record('email_template.deleted', 'email_template', $id, [
            'name' => $name,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['deleted' => true]);
        }

        return redirect()->back()->with('success', 'Email template deleted.');
    }

    public function aiImprove(Request $request, AiService $ai): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'subject' => ['nullable', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:8000'],
            'tone' => ['nullable', 'string', 'in:professional,friendly,concise,persuasive'],
        ]);

        $tone = $validated['tone'] ?? 'professional';
        $subject = trim((string) ($validated['subject'] ?? ''));
        $body = trim($validated['body']);

        $prompt = "Rewrite and improve this B2B CRM email template body in a {$tone} tone. "
            .'Keep all merge tags like {{contact.name}}, {{company.name}}, {{deal.title}}, and {{user.name}} intact. '
            ."Return only the improved email body.\n\n"
            .($subject !== '' ? "Subject: {$subject}\n\n" : '')
            ."Body:\n{$body}";

        try {
            $result = $ai->chat(
                org: $org,
                user: $request->user(),
                message: $prompt,
                contextType: 'organization',
                contextId: $org->id,
            );
        } catch (DomainException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['ai' => [$e->getMessage()]],
            ], 422);
        }

        $provider = (string) data_get($result, 'assistantMessage.metadata.provider', 'modrix-local');
        $model = (string) data_get($result, 'assistantMessage.metadata.model', 'deterministic-crm-v1');
        $improvedBody = (string) $result['assistantMessage']->content;

        // When no external LLM key is configured, AiService::chat uses modrix-local deterministic
        // fallback; preserve merge tags and refine the user's draft directly for template editing.
        if ($provider === 'modrix-local') {
            $improvedBody = $this->refineTemplateLocally($body, $tone);
        }

        return response()->json([
            'improved_body' => $improvedBody,
            'provider' => $provider,
            'model' => $model,
            'aiQuota' => $result['aiQuota'],
        ]);
    }

    public function sendEmail(
        Request $request,
        Contact $contact,
        AuditService $audit
    ): RedirectResponse|JsonResponse {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'template_id' => [
                'nullable',
                'integer',
                Rule::exists('email_templates', 'id')->where('org_id', $orgId),
            ],
            'deal_id' => [
                'nullable',
                'integer',
                Rule::exists('deals', 'id')->where('org_id', $orgId),
            ],
            'subject' => ['required_without:template_id', 'nullable', 'string', 'max:255'],
            'body' => ['required_without:template_id', 'nullable', 'string', 'max:10000'],
        ]);

        if (! $contact->email) {
            $msg = 'This contact does not have an email address.';
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json([
                    'message' => $msg,
                    'errors' => ['email' => [$msg]],
                ], 422);
            }

            return redirect()->back()->withErrors(['email' => $msg]);
        }

        $contact->load('company');

        $template = isset($validated['template_id'])
            ? EmailTemplate::query()->findOrFail((int) $validated['template_id'])
            : null;

        $deal = isset($validated['deal_id'])
            ? Deal::query()->find((int) $validated['deal_id'])
            : $contact->deals()->latest('id')->first();

        $rawSubject = trim((string) ($validated['subject'] ?? '')) ?: ($template?->subject ?? 'Message from ModrixCRM');
        $rawBody = trim((string) ($validated['body'] ?? '')) ?: ($template?->body ?? '');

        $rendered = EmailTemplate::renderMergeFields(
            subject: $rawSubject,
            body: $rawBody,
            contact: $contact,
            user: $request->user(),
            deal: $deal,
        );

        Mail::to($contact->email, $contact->name)->send(
            new ContactTemplateMail(
                emailSubject: $rendered['subject'],
                emailBody: $rendered['body'],
                replyToEmail: $request->user()->email,
                replyToName: $request->user()->name,
            )
        );

        $activity = Activity::create([
            'actor_id' => $request->user()->id,
            'contact_id' => $contact->id,
            'deal_id' => $deal?->id,
            'type' => 'email',
            'subject' => $rendered['subject'],
            'body' => $rendered['body'],
        ]);

        $contact->update([
            'last_contacted_at' => now(),
        ]);

        $audit->record('contact.email_sent', 'contact', $contact->id, [
            'to' => $contact->email,
            'template_id' => $template?->id,
            'activity_id' => $activity->id,
            'subject' => $rendered['subject'],
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'message' => "Email sent to {$contact->email}.",
                'activity' => $activity->load(['actor:id,name,avatar_color', 'deal:id,title']),
                'rendered' => $rendered,
            ]);
        }

        return redirect()->back()->with('success', "Email sent to {$contact->email}.");
    }

    private function refineTemplateLocally(string $body, string $tone): string
    {
        $normalized = preg_replace("/\r\n?/", "\n", trim($body)) ?? trim($body);
        $hasGreeting = preg_match('/^(hi|hello|dear|hey)\b/i', $normalized) === 1;
        $hasSignoff = preg_match('/(best|regards|sincerely|warmly|thanks|cheers)[,\s]*$/im', $normalized) === 1
            || str_contains($normalized, '{{user.name}}');

        $greeting = match ($tone) {
            'friendly' => "Hi {{contact.name}},\n\n",
            'concise' => "Hi {{contact.name}},\n\n",
            default => "Hello {{contact.name}},\n\n",
        };

        $closing = match ($tone) {
            'friendly' => "\n\nLooking forward to connecting!\n\nWarm regards,\n{{user.name}}",
            'concise' => "\n\nLet me know what time works best.\n\nBest,\n{{user.name}}",
            'persuasive' => "\n\nWould Thursday or Friday work for a focused 15-minute alignment call with {{company.name}}?\n\nBest regards,\n{{user.name}}",
            default => "\n\nPlease let me know if you have any questions or would like to schedule a brief follow-up.\n\nBest regards,\n{{user.name}}",
        };

        $core = $normalized;
        if (! $hasGreeting) {
            $core = $greeting.$core;
        }
        if ($tone === 'persuasive' && ! str_contains($core, '{{deal.title}}') && ! str_contains($core, 'value')) {
            $core .= "\n\nWe're committed to helping {{company.name}} accelerate measurable results on {{deal.title}}.";
        }
        if (! $hasSignoff) {
            $core .= $closing;
        }

        return $core;
    }
}
