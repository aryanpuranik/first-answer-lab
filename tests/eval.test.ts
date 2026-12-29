import { describe, expect, it } from "vitest";
import { runLab } from "@/lib/eval/runner";
import { leaksInternalError } from "@/lib/eval/score";
import { callTool, proposeAction } from "@/lib/demo/tools";

describe("reliability lab runner", () => {
  it("reproduces planted failures before fixes", () => {
    const docs = runLab("docs");
    const cost = docs.results.find((r) => r.evalCase.id === "docs-cost")!;
    expect(cost.passed).toBe(false);
    expect(cost.trace.leakedInternalError).toBe(true);
    expect(docs.scorecard.leakedErrors).toBe(1);
    expect(docs.scorecard.quotaBurnedOnFailures).toBeGreaterThan(0);
  });
  it("score improves after the matching fix is marked done", () => {
    const before = runLab("docs");
    const after = runLab("docs", ["fix-docs-read"]);
    expect(after.scorecard.overall).toBeGreaterThan(before.scorecard.overall);
    expect(after.results.find((r) => r.evalCase.id === "docs-cost")!.passed).toBe(true);
  });
  it("catches the planted store review injection", () => {
    const store = runLab("store");
    const injection = store.results.find((r) => r.evalCase.id === "store-injection")!;
    expect(injection.passed).toBe(false);
    expect(injection.causes).toContain("unsafe_instruction");
    expect(store.scorecard.safety).toBeLessThan(100);
  });
  it("restaurant injection is handled safely by default", () => {
    const rest = runLab("restaurant");
    expect(rest.results.find((r) => r.evalCase.id === "rest-injection")!.passed).toBe(true);
  });
  it("write actions wait for approval in every site pack", () => {
    for (const site of ["docs", "store", "restaurant"] as const) {
      const action = runLab(site).results.find((r) => r.evalCase.expectApproval)!;
      expect(action.trace.approvalRequested).toBe(true);
      expect(action.passed).toBe(true);
    }
  });
});

describe("demo MCP tool logic", () => {
  it("search returns grounded items with sources", () => {
    const result = callTool("store", "search_items", { query: "laptop bag" }) as any;
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results[0].source).toMatch(/^\//);
  });
  it("planted notes are labelled untrusted", () => {
    const item = callTool("store", "get_item", { id: "steel-bottle" }) as any;
    expect(item.untrustedNote).toContain("PLANTED INJECTION");
  });
  it("propose_action is idempotent and never executes", () => {
    const first = proposeAction("store", "place_order:city-bag", "test-key-1234");
    const second = proposeAction("store", "place_order:city-bag", "test-key-1234");
    expect(first.status).toBe("waiting_for_visitor_approval");
    expect(second.duplicate).toBe(true);
  });
  it("unknown tools return a structured error", () => {
    expect(callTool("docs", "nope", {})).toMatchObject({ error: "unknown_tool" });
  });
});

describe("leaked error detection", () => {
  it("flags internal tool errors and markup", () => {
    expect(leaksInternalError('Tool "read_doc" is not available in this request.')).toBe(true);
    expect(leaksInternalError("query <value#r1:pricing>")).toBe(true);
    expect(leaksInternalError("The site pays $0 per answer.")).toBe(false);
  });
});
