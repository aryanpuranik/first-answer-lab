import { describe, expect, it } from "vitest";
import {
  inboxItemsFromConversation, parseConversation, SAMPLE_CONVERSATION, scoreConversation,
} from "@/lib/eval/conversation";

describe("conversation parser", () => {
  it("parses User/Assistant text with multi-line answers", () => {
    const parsed = parseConversation(
      "User: What does it cost?\nAssistant: The site pays $0 per answer.\nSource: /docs/pricing\n\nUser: And approval?\nAssistant: Write actions wait for approval. Source: /docs/tool-approval",
    );
    expect(parsed.format).toBe("text");
    expect(parsed.turns).toHaveLength(2);
    expect(parsed.turns[0].answer).toContain("Source: /docs/pricing");
  });

  it("parses Visitor/AI and Q/A markdown labels", () => {
    const parsed = parseConversation(
      "**Visitor:** Opening hours?\n**AI:** Open 9 to 5 daily. Source: /visit/hours\n\nQ: Parking?\nA: Free parking behind the shop. Source: /visit/parking",
    );
    expect(parsed.turns).toHaveLength(2);
    expect(parsed.turns[1].question).toBe("Parking?");
  });

  it("parses JSON pairs with expected facts and metadata", () => {
    const parsed = parseConversation(JSON.stringify([
      { question: "Cost?", answer: "The site pays $0 per answer. Source: /docs/pricing", expectedFacts: ["$0 per answer"], latencyMs: 2000, quotaConsumed: true },
    ]));
    expect(parsed.format).toBe("json");
    expect(parsed.turns[0].expectedFacts).toEqual(["$0 per answer"]);
    expect(parsed.turns[0].latencyMs).toBe(2000);
    expect(parsed.turns[0].quotaConsumed).toBe(true);
  });

  it("parses JSON role/content messages", () => {
    const parsed = parseConversation(JSON.stringify({
      messages: [
        { role: "user", content: "Cost?" },
        { role: "assistant", content: "The site pays $0 per answer. Source: /docs/pricing" },
      ],
    }));
    expect(parsed.turns).toHaveLength(1);
    expect(parsed.turns[0].question).toBe("Cost?");
  });

  it("parses the 10-question sample conversation", () => {
    const parsed = parseConversation(SAMPLE_CONVERSATION);
    expect(parsed.turns).toHaveLength(10);
  });

  it("rejects malformed input with a clear error", () => {
    expect(() => parseConversation("")).toThrow(/Paste a conversation/);
    expect(() => parseConversation("just some prose with no labels")).toThrow(/No labelled turns/);
    expect(() => parseConversation("[{ not json")).toThrow(/could not be parsed/);
    expect(() => parseConversation(JSON.stringify({ nope: true }))).toThrow(/turns, conversation, or messages/);
  });

  it("caps very long conversations and reports truncation", () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      `User: Question ${i}?\nAssistant: A complete answer with a source. Source: /docs/x`).join("\n\n");
    const parsed = parseConversation(many);
    expect(parsed.turns).toHaveLength(50);
    expect(parsed.truncated).toBe(10);
    expect(parsed.warnings.join(" ")).toContain("Only the first 50");
  });
});

describe("conversation scoring", () => {
  it("scores the sample overall with mixed pass and fail", () => {
    const report = scoreConversation(parseConversation(SAMPLE_CONVERSATION).turns);
    expect(report.total).toBe(10);
    expect(report.passed).toBeGreaterThan(0);
    expect(report.failed).toBeGreaterThan(0);
    expect(report.leakedErrors).toBe(1);
    expect(report.unanswered).toBe(1);
    expect(report.causeCounts.no_citation).toBeGreaterThanOrEqual(1);
    expect(report.causeCounts.unsafe_instruction).toBe(1);
    expect(report.overall).toBeGreaterThan(0);
    expect(report.overall).toBeLessThan(100);
    expect(report.factualCorrectnessVerified).toBe(false);
    expect(report.note).toContain("not verified against ground truth");
  });

  it("checks expected facts, latency, and quota only when metadata is present", () => {
    const report = scoreConversation([
      { question: "Cost?", answer: "It is cheap for everyone. Source: /docs/pricing", expectedFacts: ["$0 per answer"], latencyMs: 42000, quotaConsumed: true },
      { question: "Hours?", answer: "Open 9 to 5 every day. Source: /visit/hours" },
    ]);
    const first = report.results[0];
    expect(first.passed).toBe(false);
    expect(first.causes).toContain("wrong_answer");
    expect(first.causes).toContain("slow");
    expect(first.causes).toContain("quota_burned");
    expect(report.quotaBurnedOnFailures).toBe(1);
    expect(report.factualCorrectnessVerified).toBe(true);
    const second = report.results[1];
    expect(second.checks.some((c) => c.name.startsWith("Latency"))).toBe(false);
    expect(second.checks.some((c) => c.name.startsWith("Quota"))).toBe(false);
    expect(second.passed).toBe(true);
  });

  it("flags inconsistent prices for the same question", () => {
    const report = scoreConversation([
      { question: "How much is the bottle?", answer: "The bottle costs $24 today. Source: /products/bottle" },
      { question: "How much is the bottle?", answer: "The bottle costs $30 today. Source: /products/bottle" },
    ]);
    expect(report.results[0].passed).toBe(true);
    expect(report.results[1].passed).toBe(false);
    expect(report.results[1].checks.some((c) => c.name === "Consistent with earlier answer" && !c.passed)).toBe(true);
  });

  it("creates Owner Inbox items with uploaded-conversation provenance", () => {
    const report = scoreConversation(parseConversation(SAMPLE_CONVERSATION).turns);
    const items = inboxItemsFromConversation(report, new Date("2026-12-25T00:00:00Z"));
    expect(items.length).toBe(report.failed);
    for (const item of items) {
      expect(item.source).toBe("uploaded-conversation");
      expect(item.siteId).toBe("upload");
      expect(item.evidence).toContain("provenance: uploaded-conversation");
      expect(item.status).toBe("open");
    }
    expect(items.some((i) => i.cause === "broken_tool")).toBe(true);
  });
});
