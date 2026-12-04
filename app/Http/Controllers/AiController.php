<?php

namespace App\Http\Controllers;

use App\Models\AiConversation;
use App\Models\AiInsight;
use App\Models\Deal;
use App\Models\Project;
use App\Services\AiService;
use App\Services\AuditService;
use App\Support\TenantContext;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AiController extends Controller
{
    public function __construct(
        private readonly AiService $ai,
        private readonly AuditService $audit,
    ) {}

    public function insights(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $insights = AiInsight::query()
            ->where('dismissed', false)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        $conversations = AiConversation::query()
            ->where('user_id', $request->user()->id)
            ->with(['messages' => fn ($q) => $q->orderBy('id')])
            ->latest('updated_at')
            ->get();

        return Inertia::render('Ai/Insights', [
            'insights' => $insights,
            'conversations' => $conversations,
            'radar' => $this->ai->buildAttentionRadar($org),
        ]);
    }

    public function radar(Request $request): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        return response()->json($this->ai->buildAttentionRadar($org));
    }

    public function scanInsights(Request $request): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        try {
            $result = $this->ai->scanWorkspaceInsights($org);
        } catch (DomainException $e) {
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json(['message' => $e->getMessage()], 422);
            }

            return redirect()->back()->with('error', $e->getMessage());
        }

        $count = count($result['created']);
        $message = $count > 0
            ? "AI workspace scan complete: {$count} new insight(s) generated."
            : 'AI workspace scan complete: no new risks or opportunities detected.';

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'message' => $message,
                ...$result,
            ]);
        }

        return redirect()->back()->with('success', $message);
    }

    public function dismissInsight(AiInsight $insight): RedirectResponse
    {
        $insight->update(['dismissed' => true]);

        $this->audit->record('ai.insight_dismissed', 'ai_insight', $insight->id, [
            'title' => $insight->title,
        ]);

        return redirect()->back()->with('success', 'Insight dismissed.');
    }

    public function conversations(Request $request): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $conversations = AiConversation::query()
            ->where('user_id', $request->user()->id)
            ->with(['messages' => fn ($q) => $q->orderBy('id')])
            ->latest('updated_at')
            ->get();

        return response()->json([
            'conversations' => $conversations,
        ]);
    }

    public function chat(Request $request): JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'message' => ['required', 'string', 'max:4000'],
            'context_type' => ['nullable', 'string', 'in:organization,company,contact,lead,deal,project,task,invoice,quote,marketing,settings'],
            'context_id' => ['nullable', 'integer', 'min:1'],
            'conversation_id' => ['nullable', 'integer', 'min:1'],
        ]);

        try {
            $result = $this->ai->chat(
                org: $org,
                user: $request->user(),
                message: $validated['message'],
                contextType: $validated['context_type'] ?? null,
                contextId: isset($validated['context_id']) ? (int) $validated['context_id'] : null,
                conversationId: isset($validated['conversation_id']) ? (int) $validated['conversation_id'] : null,
            );
        } catch (DomainException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['ai' => [$e->getMessage()]],
            ], 422);
        }

        return response()->json($result);
    }

    public function executeAction(Request $request): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'action_type' => ['required', 'string', 'max:100'],
            'target_id' => ['nullable', 'integer', 'min:1'],
            'payload' => ['nullable', 'array'],
        ]);

        try {
            $result = $this->ai->executeWorkspaceAction(
                org: $org,
                user: $request->user(),
                actionType: $validated['action_type'],
                targetId: isset($validated['target_id']) ? (int) $validated['target_id'] : null,
                payload: $validated['payload'] ?? [],
            );
        } catch (DomainException $e) {
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json(['message' => $e->getMessage()], 422);
            }

            return redirect()->back()->with('error', $e->getMessage());
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json($result);
        }

        return redirect()->back()->with('success', $result['message']);
    }

    public function scoreDeal(Request $request, Deal $deal): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        try {
            $result = $this->ai->scoreDeal($org, $deal);
        } catch (DomainException $e) {
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json(['message' => $e->getMessage()], 422);
            }

            return redirect()->back()->with('error', $e->getMessage());
        }

        $flash = "AI Win Score updated to {$result['score']}/100: {$result['rationale']}";

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json($result);
        }

        return redirect()->back()->with('success', $flash);
    }

    public function generateProjectTasks(Request $request, Project $project): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        try {
            $result = $this->ai->generateProjectPlan($org, $project);
        } catch (DomainException $e) {
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json(['message' => $e->getMessage()], 422);
            }

            return redirect()->back()->with('error', $e->getMessage());
        }

        $milestoneCount = count($result['milestones']);
        $taskCount = count($result['tasks']);
        $flash = "AI generated {$milestoneCount} milestone(s) and {$taskCount} actionable task(s).";

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json($result);
        }

        return redirect()->back()->with('success', $flash);
    }
}
