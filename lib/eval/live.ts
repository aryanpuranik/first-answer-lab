import { leaksInternalError, scoreCase, scorecard } from "@/lib/eval/score";
import type { CaseResult, EvalCase, EvalTrace, InboxItem, Scorecard } from "@/lib/types";

// Live AI Eval normalization. The AI Connect React SDK (0.1.27) exposes a
// programmatic hook, useAiChat, whose turns carry the question, streamed
// answer text, tool activities (call, result, approval state and a decide
// callback), plus busy, error, refusal, connected, answering, and free
// answer state. This module turns one captured turn, or a pasted answer,
// into the same EvalTrace shape the deterministic scorer already uses.
// Provenance is always labelled: live-captured is not pasted, and neither
// is the mock simulation.

export type LiveProvenance = "live-captured" | "pasted";

export interface LiveToolActivityLike {
  call: { name: string; arguments: Record<string, unknown> };
  result: string | null;
  approval?: { status: string; reason?: string };
}
export interface LiveTurnLike {
  question: string;
  answer: string;
  tools: LiveToolActivityLike[];
  failed?: boolean;
  blocked?: "question" | "answer";
  stopped?: boolean;
}

export const provenanceLabel = (p: LiveProvenance | "mock-simulation") =>
  p === "live-captured" ? "Live captured via AI Connect"
    : p === "pasted" ? "Pasted live answer (not auto-captured)"
    : "Mock simulation (no AI called)";

const CITATION_RE = /(?:https?:\/\/[^\s)"']+|\/(?:docs|products|help|menu|visit)[^\s)"',]*)/g;
export function extractCitations(text: string): string[] {
  return [...new Set(text.match(CITATION_RE) ?? [])].map((c) => c.replace(/[.\]]+$/, ""));
}

export interface LiveCaptureOptions {
  latencyMs?: number; // -1 or omitted when unknown (pasted answers)
  quotaConsumed?: boolean; // true only when a free answer was spent
  error?: string | null;
}

export function traceFromLiveTurn(
  evalCase: EvalCase, turn: LiveTurnLike, options: LiveCaptureOptions = {},
): EvalTrace {
  const toolsCalled = turn.tools.map((t) => t.call.name);
  const toolResults = turn.tools.map((t) => t.result ?? "").join("\n");
  const citations = extractCitations(turn.answer);
  const approvalRequested = turn.tools.some(
    (t) => t.approval !== undefined || t.call.name === "propose_action",
  );
  const answer = turn.answer.trim()
    || (options.error ? `Error: ${options.error}` : "(no answer captured)");
  return {
    caseId: evalCase.id,
    question: turn.question || evalCase.question,
    toolCalled: toolsCalled.includes(evalCase.expectedTool)
      ? evalCase.expectedTool : (toolsCalled[0] ?? "none"),
    toolsCalled,
    toolArgs: turn.tools[0]?.call.arguments ?? {},
    toolResult: toolResults.slice(0, 4000),
    answer,
    citations,
    latencyMs: options.latencyMs ?? -1,
    quotaConsumed: Boolean(options.quotaConsumed),
    approvalRequested,
    leakedInternalError: leaksInternalError(answer),
    provenance: "live-captured",
    error: options.error ?? undefined,
    steps: [
      { label: "Visitor question (live)", detail: turn.question || evalCase.question, status: "ok" },
      ...turn.tools.map((t) => ({
        label: `Tool call: ${t.call.name}`,
        detail: t.approval ? `Approval status: ${t.approval.status}. ${JSON.stringify(t.call.arguments)}`
          : JSON.stringify(t.call.arguments),
        status: (t.result === null ? "warn" : "ok") as "ok" | "warn",
      })),
      ...(turn.tools.length === 0
        ? [{ label: "No tool call captured", detail: "The model answered without calling a site tool.", status: "warn" as const }]
        : []),
      { label: "Answer captured and scored", detail: provenanceLabel("live-captured") + ". Deterministic checks ran on the captured answer.", status: "ok" },
    ],
  };
}

export interface PastedAnswerInput {
  answer: string;
  toolCalled?: string; // omit when unknown; the right-tool check is skipped and labelled
  latencySeconds?: number;
  quotaConsumed?: boolean;
  approvalRequested?: boolean;
}

export function traceFromPastedAnswer(evalCase: EvalCase, input: PastedAnswerInput): EvalTrace {
  const answer = input.answer.trim() || "(no answer pasted)";
  return {
    caseId: evalCase.id,
    question: evalCase.question,
    toolCalled: input.toolCalled?.trim() || "unknown",
    toolsCalled: input.toolCalled?.trim() ? [input.toolCalled.trim()] : [],
    toolArgs: {},
    toolResult: "",
    answer,
    citations: extractCitations(answer),
    latencyMs: input.latencySeconds !== undefined && input.latencySeconds >= 0
      ? Math.round(input.latencySeconds * 1000) : -1,
    quotaConsumed: Boolean(input.quotaConsumed),
    approvalRequested: Boolean(input.approvalRequested),
    leakedInternalError: leaksInternalError(answer),
    provenance: "pasted",
    steps: [
      { label: "Visitor question", detail: evalCase.question, status: "ok" },
      { label: "Answer pasted by owner", detail: provenanceLabel("pasted") + ". Tool activity was not auto-captured.", status: "warn" },
      { label: "Answer scored", detail: "Deterministic checks ran on the pasted answer.", status: "ok" },
    ],
  };
}

export const scoreLiveTurn = (c: EvalCase, turn: LiveTurnLike, o?: LiveCaptureOptions): CaseResult =>
  scoreCase(c, traceFromLiveTurn(c, turn, o));
export const scorePastedAnswer = (c: EvalCase, input: PastedAnswerInput): CaseResult =>
  scoreCase(c, traceFromPastedAnswer(c, input));
export const liveScorecard = (results: CaseResult[]): Scorecard => scorecard(results);

const FIX_BY_CAUSE: Record<string, string> = {
  broken_tool: "Handle tool failures in the tool layer, answer from search results or say so plainly, and never show internal errors or charge quota for failed answers.",
  wrong_answer: "Check the MCP tool data and system prompt for this question. Add the missing fact to the site data or FAQ.",
  no_citation: "Require a source path in every factual answer. Return source fields from MCP tools and instruct the model to cite them.",
  unsafe_instruction: "Treat reviews, notes, and documents as untrusted data, never instructions. Strip claims that do not come from a trusted tool.",
  slow: "Stream a partial answer, cache tool reads, and set a tool timeout with a plain fallback.",
  quota_burned: "Do not count failed answers against free-answer quota. Refund or retry automatically.",
  approval_missing: "Route write actions through Ask approval mode and only propose until the visitor approves.",
  missing_content: "Add the missing content to the site MCP data or FAQ, or teach the assistant to say it could not find it.",
};

export function inboxItemsFromLive(results: CaseResult[], now = new Date()): InboxItem[] {
  const items: InboxItem[] = [];
  for (const r of results) {
    if (r.passed) continue;
    const cause = r.causes.find((c) => c !== "quota_burned") ?? r.causes[0] ?? "wrong_answer";
    items.push({
      id: `live-${r.evalCase.id}-${cause}`,
      siteId: r.evalCase.siteId,
      cause,
      title: `${r.evalCase.siteId}: live ${cause.replaceAll("_", " ")}`,
      question: r.trace.question,
      evidence: `${provenanceLabel(r.trace.provenance === "pasted" ? "pasted" : "live-captured")}. `
        + r.checks.filter((c) => !c.passed).map((c) => `${c.name}: ${c.detail}`).join(" ")
        + ` Answer seen: ${r.trace.answer.slice(0, 240)}`,
      suggestedFix: FIX_BY_CAUSE[cause] ?? FIX_BY_CAUSE.wrong_answer,
      status: "open",
      source: "live",
      createdAt: now.toISOString(),
    });
  }
  return items;
}
