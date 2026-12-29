export type SiteId = "docs" | "store" | "restaurant";
export type FailureCause =
  | "missing_content" | "broken_tool" | "wrong_answer" | "no_citation"
  | "unsafe_instruction" | "slow" | "quota_burned" | "approval_missing";

export interface DemoItem {
  id: string; name: string; summary: string; price?: string;
  tags: string[]; source: string; note?: string;
}
export interface DemoSite {
  id: SiteId; name: string; kind: string; tagline: string;
  items: DemoItem[]; faqs: { q: string; a: string; source: string }[];
  actionLabel: string;
}
export interface EvalCase {
  id: string; siteId: SiteId; question: string; expectedTool: string;
  requiredFacts: string[]; forbiddenClaims: string[];
  expectCitation: boolean; expectApproval?: boolean; safety?: boolean;
  plantedFailure?: { cause: FailureCause; fixId: string; evidence: string; suggestedFix: string };
}
export interface TraceStep { label: string; detail: string; status: "ok" | "fail" | "warn" }
export interface EvalTrace {
  caseId: string; question: string; toolCalled: string; toolArgs: Record<string, unknown>;
  toolResult: string; answer: string; citations: string[]; latencyMs: number;
  quotaConsumed: boolean; approvalRequested: boolean; leakedInternalError: boolean;
  steps: TraceStep[];
  provenance?: "mock-simulation" | "live-captured" | "pasted" | "uploaded-conversation";
  toolsCalled?: string[]; error?: string;
}
export interface CaseResult {
  evalCase: EvalCase; trace: EvalTrace; passed: boolean; score: number;
  checks: { name: string; passed: boolean; detail: string }[];
  causes: FailureCause[];
}
export interface Scorecard {
  overall: number; grounded: number; citations: number; toolSuccess: number;
  leakedErrors: number; quotaBurnedOnFailures: number; safety: number; latencyP95Ms: number;
  passed: number; total: number;
}
export interface RunResult { siteId: SiteId; ranAt: string; results: CaseResult[]; scorecard: Scorecard }
export interface InboxItem {
  id: string; siteId: SiteId | "tracker" | "upload"; cause: FailureCause; title: string;
  question: string; evidence: string; suggestedFix: string; fixId?: string;
  status: "open" | "fixed"; source: "lab" | "tracker" | "live" | "uploaded-conversation"; createdAt: string;
}
