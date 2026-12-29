import { describe, expect, it } from "vitest";
import { assertPublicHttpsUrl, isPrivateIp } from "@/lib/security/ssrf";
import { hashQuestion, normalizeTrackerEvent } from "@/lib/security/tracker";
import { handleMcpRequest } from "@/lib/mcp/server";

describe("SSRF guard", () => {
  it("classifies private addresses", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "172.16.1.1", "192.168.1.1", "169.254.1.1", "::1", "fe80::1"]) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
    expect(isPrivateIp("8.8.8.8")).toBe(false);
  });
  it("rejects http, localhost, credentials, and private IPs", async () => {
    await expect(assertPublicHttpsUrl("http://example.com/mcp")).rejects.toThrow(/HTTPS/);
    await expect(assertPublicHttpsUrl("https://localhost/mcp")).rejects.toThrow(/blocked/);
    await expect(assertPublicHttpsUrl("https://user:pass@example.com/mcp")).rejects.toThrow(/credentials/);
    await expect(assertPublicHttpsUrl("https://127.0.0.1/mcp")).rejects.toThrow(/blocked/);
    await expect(assertPublicHttpsUrl("not a url")).rejects.toThrow(/valid URL/);
  });
});

describe("tracker validation and privacy", () => {
  it("hashes question text and does not store it by default", () => {
    const event = normalizeTrackerEvent({ siteId: "shop", outcome: "failed", question: "Where is my order?" });
    expect(event.questionHash).toBe(hashQuestion("Where is my order?"));
    expect(event.questionText).toBeUndefined();
  });
  it("stores question text only on explicit opt-in", () => {
    const event = normalizeTrackerEvent({ siteId: "shop", outcome: "unanswered", question: "Gift wrap?", storeQuestionText: true });
    expect(event.questionText).toBe("Gift wrap?");
  });
  it("rejects invalid outcomes", () => {
    expect(() => normalizeTrackerEvent({ siteId: "shop", outcome: "exploded" })).toThrow();
  });
});

describe("MCP endpoint contract", () => {
  async function rpc(method: string, params: unknown = {}) {
    const res = await handleMcpRequest("docs", new Request("http://localhost/api/mcp/docs", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }));
    return res.json();
  }
  it("initializes and lists annotated tools", async () => {
    const init = await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    expect(init.result.serverInfo.name).toContain("first-answer-lab");
    const list = await rpc("tools/list");
    const names = list.result.tools.map((t: any) => t.name);
    expect(names).toEqual(expect.arrayContaining(["search_items", "get_item", "compare_items", "get_faq", "check_availability", "propose_action"]));
    const propose = list.result.tools.find((t: any) => t.name === "propose_action");
    expect(propose.annotations.readOnlyHint).toBe(false);
    expect(propose.annotations.idempotentHint).toBe(true);
  });
  it("calls a read-only tool and returns grounded content", async () => {
    const call = await rpc("tools/call", { name: "get_faq", arguments: { query: "cost website owner" } });
    expect(JSON.stringify(call)).toContain("$0 per answer");
  });
});
