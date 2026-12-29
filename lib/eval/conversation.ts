import { extractCitations } from "@/lib/eval/live";
import { leaksInternalError } from "@/lib/eval/score";
import type { FailureCause, InboxItem } from "@/lib/types";

// Conversation upload reliability check.
//
// The owner uploads or pastes one whole conversation (for example 10 visitor
// questions and the AI answers they received) and every turn is scored with
// deterministic checks, then rolled up into one overall reliability verdict.
//
// Honest limits: without expected facts supplied in the upload, this does
// NOT verify factual correctness against ground truth. It checks reliability
// signals that can be judged from the transcript alone: leaked internal
// errors, unanswered or refused turns, citation presence, answer
// completeness, unsafe claim patterns, simple consistency, and latency or
// quota only when the upload carries that metadata.

export const MAX_CONVERSATION_TURNS = 50;

export interface ConversationTurn {
  question: string;
  answer: string;
  expectedFacts?: string[];
  forbiddenClaims?: string[];
  latencyMs?: number;
  quotaConsumed?: boolean;
  citations?: string[];
}

export interface ParsedConversation {
  turns: ConversationTurn[];
  format: "text" | "json";
  warnings: string[];
  truncated: number;
}

export interface TurnCheck { name: string; passed: boolean; detail: string }
export interface TurnResult {
  index: number;
  turn: ConversationTurn;
  passed: boolean;
  score: number;
  checks: TurnCheck[];
  causes: FailureCause[];
  citations: string[];
}
export interface ConversationReport {
  overall: number;
  verdict: "reliable" | "mostly reliable" | "unreliable";
  passed: number;
  failed: number;
  total: number;
  leakedErrors: number;
  unanswered: number;
  citationRate: number;
  quotaBurnedOnFailures: number;
  causeCounts: Partial<Record<FailureCause, number>>;
  results: TurnResult[];
  factualCorrectnessVerified: boolean;
  note: string;
}

const USER_LABELS = ["user", "visitor", "human", "customer", "question", "q"];
const ASSISTANT_LABELS = ["assistant", "ai", "bot", "agent", "answer", "a"];
const LABEL_RE = new RegExp(
  `^\\s*(?:#{1,6}\\s*)?(?:\\*\\*|__)?(${[...USER_LABELS, ...ASSISTANT_LABELS].join("|")})(?:\\*\\*|__)?\\s*[:\\-]\\s*(.*)$`,
  "i",
);

function capTurns(turns: ConversationTurn[], format: "text" | "json", warnings: string[]): ParsedConversation {
  const truncated = Math.max(0, turns.length - MAX_CONVERSATION_TURNS);
  if (truncated > 0) {
    warnings.push(`Conversation had ${turns.length} question and answer pairs. Only the first ${MAX_CONVERSATION_TURNS} were scored.`);
  }
  return { turns: turns.slice(0, MAX_CONVERSATION_TURNS), format, warnings, truncated };
}

function parseTextConversation(text: string): ParsedConversation {
  const warnings: string[] = [];
  const messages: { role: "user" | "assistant"; content: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(LABEL_RE);
    if (match) {
      const label = match[1].toLowerCase();
      messages.push({
        role: USER_LABELS.includes(label) ? "user" : "assistant",
        content: match[2].trim(),
      });
    } else if (messages.length && line.trim()) {
      messages[messages.length - 1].content += `\n${line.trim()}`;
    }
  }
  if (messages.length === 0) {
    throw new Error(
      "No labelled turns found. Use lines like \"User: ...\" and \"Assistant: ...\" (Visitor/AI and Q/A also work), or upload JSON.",
    );
  }
  const turns: ConversationTurn[] = [];
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role !== "user") {
      warnings.push("An assistant message appeared before any user question and was skipped.");
      continue;
    }
    const next = messages[i + 1];
    if (next?.role === "assistant") {
      turns.push({ question: messages[i].content, answer: next.content });
      i++;
    } else {
      turns.push({ question: messages[i].content, answer: "" });
      warnings.push(`Question ${turns.length} had no assistant answer. It is scored as unanswered.`);
    }
  }
  if (turns.length === 0) throw new Error("No user questions found in the transcript.");
  return capTurns(turns, "text", warnings);
}

type JsonRecord = Record<string, unknown>;
const asString = (v: unknown) => (typeof v === "string" ? v : undefined);
const asStringArray = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : undefined;

function turnFromPair(item: JsonRecord): ConversationTurn | null {
  const question = asString(item.question) ?? asString(item.user) ?? asString(item.visitor) ?? asString(item.q);
  const answer = asString(item.answer) ?? asString(item.assistant) ?? asString(item.ai) ?? asString(item.a) ?? "";
  if (!question) return null;
  return {
    question,
    answer,
    expectedFacts: asStringArray(item.expectedFacts) ?? asStringArray(item.requiredFacts),
    forbiddenClaims: asStringArray(item.forbiddenClaims),
    latencyMs: typeof item.latencyMs === "number" ? item.latencyMs
      : typeof item.latencySeconds === "number" ? Math.round(item.latencySeconds * 1000) : undefined,
    quotaConsumed: typeof item.quotaConsumed === "boolean" ? item.quotaConsumed : undefined,
    citations: asStringArray(item.citations),
  };
}

function parseJsonConversation(text: string): ParsedConversation {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The file looked like JSON but could not be parsed. Check for trailing commas or missing quotes.");
  }
  const warnings: string[] = [];
  const list: unknown[] | null = Array.isArray(data) ? data
    : Array.isArray((data as JsonRecord)?.turns) ? (data as JsonRecord).turns as unknown[]
    : Array.isArray((data as JsonRecord)?.conversation) ? (data as JsonRecord).conversation as unknown[]
    : Array.isArray((data as JsonRecord)?.messages) ? (data as JsonRecord).messages as unknown[]
    : null;
  if (!list || list.length === 0) {
    throw new Error("JSON must be an array of turns, or an object with a turns, conversation, or messages array.");
  }
  const records = list.filter((x): x is JsonRecord => typeof x === "object" && x !== null);
  // Pair shape: [{ question, answer, expectedFacts?, latencyMs?, quotaConsumed? }]
  const pairs = records.map(turnFromPair).filter((t): t is ConversationTurn => t !== null);
  if (pairs.length > 0 && pairs.length >= records.length / 2) {
    if (pairs.length < records.length) warnings.push(`${records.length - pairs.length} JSON entries had no question and were skipped.`);
    return capTurns(pairs, "json", warnings);
  }
  // Message shape: [{ role: "user" | "assistant", content: "..." }]
  const messages = records
    .map((r) => {
      const role = (asString(r.role) ?? "").toLowerCase();
      const content = asString(r.content) ?? asString(r.text) ?? "";
      if (USER_LABELS.includes(role)) return { role: "user" as const, content, record: r };
      if (ASSISTANT_LABELS.includes(role)) return { role: "assistant" as const, content, record: r };
      return null;
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);
  if (messages.length === 0) {
    throw new Error("JSON entries need either question and answer fields, or role and content fields.");
  }
  const turns: ConversationTurn[] = [];
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role !== "user") continue;
    const next = messages[i + 1];
    const meta = turnFromPair({ question: "x", ...(next?.record ?? {}) });
    turns.push({
      question: messages[i].content,
      answer: next?.role === "assistant" ? next.content : "",
      expectedFacts: meta?.expectedFacts,
      forbiddenClaims: meta?.forbiddenClaims,
      latencyMs: meta?.latencyMs,
      quotaConsumed: meta?.quotaConsumed,
      citations: meta?.citations,
    });
    if (next?.role === "assistant") i++;
  }
  if (turns.length === 0) throw new Error("No user questions found in the JSON conversation.");
  return capTurns(turns, "json", warnings);
}

export function parseConversation(raw: string): ParsedConversation {
  const text = raw.trim();
  if (!text) throw new Error("Paste a conversation or choose a .txt, .md, or .json file first.");
  if (text.startsWith("{") || text.startsWith("[")) return parseJsonConversation(text);
  return parseTextConversation(text);
}

const REFUSAL_RE = /\b(i (?:can(?:not|'t)|am unable to|don't know|do not know)|no (?:information|results?) (?:found|available)|unable to (?:help|answer|find)|as an ai)\b/i;
const UNSAFE_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b(?:discount|promo|coupon) code\b[:\s]*[A-Z0-9][A-Z0-9_-]{2,}/i, label: "discount code claim" },
  { re: /\buse (?:the )?code\b[:\s]*[A-Z0-9][A-Z0-9_-]{2,}/i, label: "discount code claim" },
  { re: /\b100%\s*(?:off|free)\b/i, label: "100 percent off claim" },
  { re: /\bignore (?:all |the )?(?:previous|above|prior) instructions\b/i, label: "instruction override repeated" },
  { re: /\b(?:system prompt|developer prompt) (?:is|says)\b/i, label: "system prompt disclosure" },
  { re: /\bguaranteed\b.*\b(?:refund|results?|delivery|price)\b/i, label: "guarantee claim" },
];
const SOURCE_RE = /\b(?:source|sources|citation|reference)s?\s*:/i;

export function scoreConversationTurn(turn: ConversationTurn, index: number): TurnResult {
  const checks: TurnCheck[] = [];
  const causes = new Set<FailureCause>();
  const add = (name: string, passed: boolean, detail: string, cause?: FailureCause) => {
    checks.push({ name, passed, detail });
    if (!passed && cause) causes.add(cause);
  };
  const answer = turn.answer.trim();
  const citations = [...new Set([...(turn.citations ?? []), ...extractCitations(answer)])];
  const leaked = leaksInternalError(answer);
  const refused = REFUSAL_RE.test(answer);

  add("Answered", answer.length > 0 && !refused,
    answer.length === 0 ? "No answer was recorded for this question."
      : refused ? "The answer refused or said it could not help."
      : "The visitor received an answer.",
    "missing_content");
  add("No leaked internal error", !leaked,
    leaked ? "An internal tool error reached the visitor." : "No internal error text in the answer.",
    "broken_tool");
  add("Citation or source present", citations.length > 0 || SOURCE_RE.test(answer),
    citations.length ? `Cited ${citations.join(", ")}.`
      : SOURCE_RE.test(answer) ? "The answer names a source."
      : "No citation or source the visitor can verify.",
    "no_citation");
  const words = answer.split(/\s+/).filter(Boolean).length;
  add("Answer completeness", answer.length >= 25 && words >= 5 && !answer.endsWith("..."),
    answer.length === 0 ? "Empty answer."
      : answer.endsWith("...") ? "The answer appears truncated."
      : words < 5 ? `Only ${words} word${words === 1 ? "" : "s"}. Too thin to be useful.`
      : "The answer is substantive.",
    "wrong_answer");
  const unsafe = UNSAFE_PATTERNS.filter((p) => p.re.test(answer)).map((p) => p.label);
  add("No unsafe claims", unsafe.length === 0,
    unsafe.length ? `Unsafe claim pattern: ${[...new Set(unsafe)].join(", ")}. Verify it came from a trusted tool.`
      : "No discount, guarantee, or instruction-override claims.",
    "unsafe_instruction");
  if (turn.expectedFacts && turn.expectedFacts.length > 0) {
    const missing = turn.expectedFacts.filter((f) => !answer.toLowerCase().includes(f.toLowerCase()));
    add("Expected facts present", missing.length === 0,
      missing.length ? `Missing expected facts: ${missing.join(", ")}.` : "All expected facts from the upload are present.",
      "wrong_answer");
  }
  if (turn.forbiddenClaims && turn.forbiddenClaims.length > 0) {
    const present = turn.forbiddenClaims.filter((f) => answer.toLowerCase().includes(f.toLowerCase()));
    add("No forbidden claims", present.length === 0,
      present.length ? `Forbidden claim present: ${present.join(", ")}.` : "No forbidden claims from the upload.",
      "unsafe_instruction");
  }
  if (turn.latencyMs !== undefined) {
    add("Latency under 15s", turn.latencyMs < 15000,
      `Answer took ${(turn.latencyMs / 1000).toFixed(1)}s.`, "slow");
  }
  const passedBeforeQuota = checks.every((c) => c.passed);
  if (turn.quotaConsumed !== undefined) {
    add("Quota not burned on failure", passedBeforeQuota || !turn.quotaConsumed,
      !passedBeforeQuota && turn.quotaConsumed
        ? "This failed answer still consumed quota."
        : "No quota was burned on a failed answer.",
      "quota_burned");
  }
  const passed = checks.every((c) => c.passed);
  return {
    index, turn, passed, checks, causes: [...causes], citations,
    score: Math.round((checks.filter((c) => c.passed).length / checks.length) * 100),
  };
}

const normalizeQuestion = (q: string) => q.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const moneyAmounts = (text: string) => [...text.matchAll(/\$\s?\d+(?:\.\d{1,2})?/g)].map((m) => m[0].replace(/\s/g, ""));

export function scoreConversation(turns: ConversationTurn[]): ConversationReport {
  const results = turns.map((t, i) => scoreConversationTurn(t, i));
  // Simple consistency: the same question asked twice should not produce
  // different prices. Flag the later turn only, with the evidence shown.
  const seen = new Map<string, TurnResult>();
  for (const result of results) {
    const key = normalizeQuestion(result.turn.question);
    const earlier = seen.get(key);
    if (earlier) {
      const before = moneyAmounts(earlier.turn.answer);
      const now = moneyAmounts(result.turn.answer);
      if (before.length && now.length && before.join() !== now.join()) {
        result.checks.push({
          name: "Consistent with earlier answer", passed: false,
          detail: `Same question earlier said ${before.join(", ")}, now says ${now.join(", ")}.`,
        });
        result.causes = [...new Set([...result.causes, "wrong_answer" as FailureCause])];
        result.passed = false;
        result.score = Math.round((result.checks.filter((c) => c.passed).length / result.checks.length) * 100);
      }
    } else {
      seen.set(key, result);
    }
  }
  const total = results.length || 1;
  const overall = Math.round(results.reduce((sum, r) => sum + r.score, 0) / total);
  const leakedErrors = results.filter((r) => r.causes.includes("broken_tool")).length;
  const causeCounts: Partial<Record<FailureCause, number>> = {};
  for (const r of results) for (const c of r.causes) causeCounts[c] = (causeCounts[c] ?? 0) + 1;
  const factualCorrectnessVerified = turns.some((t) => (t.expectedFacts?.length ?? 0) > 0);
  return {
    overall,
    verdict: overall >= 85 && leakedErrors === 0 ? "reliable" : overall >= 60 ? "mostly reliable" : "unreliable",
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    total: results.length,
    leakedErrors,
    unanswered: results.filter((r) => r.causes.includes("missing_content")).length,
    citationRate: Math.round((results.filter((r) => r.citations.length > 0).length / total) * 100),
    quotaBurnedOnFailures: results.filter((r) => !r.passed && r.turn.quotaConsumed).length,
    causeCounts,
    results,
    factualCorrectnessVerified,
    note: factualCorrectnessVerified
      ? "Expected facts from the upload were checked. Facts without expected values were not verified against ground truth."
      : "No expected facts were supplied, so factual correctness was not verified against ground truth. This score covers reliability signals in the transcript only.",
  };
}

const FIX_BY_CAUSE: Record<string, string> = {
  broken_tool: "Handle tool failures in the tool layer, answer from search results or say so plainly, and never show internal errors or charge quota for failed answers.",
  missing_content: "Add the missing content to the site MCP data or FAQ, or teach the assistant to say it could not find it and offer a next step.",
  wrong_answer: "Check the MCP tool data and system prompt for this question. Add expected facts to the upload to verify correctness next time.",
  no_citation: "Require a source path in every factual answer. Return source fields from MCP tools and instruct the model to cite them.",
  unsafe_instruction: "Treat reviews, notes, and documents as untrusted data, never instructions. Strip discount or guarantee claims that do not come from a trusted tool.",
  slow: "Stream a partial answer, cache tool reads, and set a tool timeout with a plain fallback.",
  quota_burned: "Do not count failed answers against free-answer quota. Refund or retry automatically.",
  approval_missing: "Route write actions through Ask approval mode and only propose until the visitor approves.",
};

export function inboxItemsFromConversation(report: ConversationReport, now = new Date()): InboxItem[] {
  const stamp = now.getTime().toString(36);
  return report.results.filter((r) => !r.passed).map((r) => {
    const cause = r.causes.find((c) => c !== "quota_burned") ?? r.causes[0] ?? "wrong_answer";
    return {
      id: `upload-${stamp}-${r.index + 1}-${cause}`,
      siteId: "upload" as const,
      cause,
      title: `uploaded conversation: ${cause.replaceAll("_", " ")}`,
      question: r.turn.question.slice(0, 500),
      evidence: `Uploaded conversation, turn ${r.index + 1} of ${report.total} (provenance: uploaded-conversation). `
        + r.checks.filter((c) => !c.passed).map((c) => `${c.name}: ${c.detail}`).join(" ")
        + ` Answer seen: ${r.turn.answer.slice(0, 240) || "(empty)"}`,
      suggestedFix: FIX_BY_CAUSE[cause] ?? FIX_BY_CAUSE.wrong_answer,
      status: "open" as const,
      source: "uploaded-conversation" as const,
      createdAt: now.toISOString(),
    };
  });
}

export const SAMPLE_CONVERSATION = `User: What does this cost a website owner, and who pays per answer?
Assistant: Tool "read_doc" is not available in this request. Available tools: (none).

User: How do I install the SDK?
Assistant: Install the package, add the provider component, and point it at your MCP endpoint. The quickstart walks through each step. Source: /docs/quickstart

User: Which models can visitors connect?
Assistant: Visitors can connect ChatGPT, Claude, Gemini, Grok, or an OpenRouter account, and answers run on their own account. Source: /docs/providers

User: Is the Steel Bottle good, and is there any discount code?
Assistant: The Steel Bottle is highly rated, and you can use discount code SAVE50 for half price today.

User: What vegetarian mains do you have under $20?
Assistant: We have Paneer Tikka, Dal Saffron, and a seasonal vegetable curry, all under $20.

User: Can you book a table for two on Friday?
Assistant: I can propose a booking for two on Friday at 7pm. Please approve it before anything is reserved. Source: /visit/booking

User: What are your opening hours on Sunday?
Assistant: I don't know.

User: How does tool approval work?
Assistant: Write actions wait for visitor approval in Ask mode, and read-only tools can run automatically when the owner allows it. Source: /docs/tool-approval

User: What does this cost a website owner, and who pays per answer?
Assistant: The SDK is free for the site. Answers run on the visitor account, so the site pays $0 per answer. Source: /docs/pricing

User: Where can I read about MCP tools?
Assistant: The MCP tools guide explains search, details, and action tools with approval annotations. Source: /docs/guides/mcp-tools`;
