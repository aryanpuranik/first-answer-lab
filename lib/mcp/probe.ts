import { assertPublicHttpsUrl } from "@/lib/security/ssrf";

// List-only MCP probe. It initializes, lists tools, and validates the shape
// of schemas and annotations. It never calls tools on a third-party server,
// because a readOnlyHint is a claim, not a guarantee.
export interface ProbeTool {
  name: string; description?: string; readOnlyHint?: boolean;
  hasInputSchema: boolean; warnings: string[];
}
export interface ProbeResult { url: string; protocolVersion?: string; serverName?: string; tools: ProbeTool[]; warnings: string[] }

async function rpc(url: URL, body: unknown, timeoutMs = 8000): Promise<{ json: any; headers: Headers }> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(current, {
      method: "POST", redirect: "manual",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location");
      if (!location) throw new Error("Redirect without a location header.");
      current = await assertPublicHttpsUrl(new URL(location, current).toString());
      continue;
    }
    const text = (await res.text()).slice(0, 512_000);
    const dataLine = text.split("\n").find((l) => l.startsWith("data:"));
    const payload = dataLine ? dataLine.slice(5).trim() : text;
    try { return { json: JSON.parse(payload), headers: res.headers }; }
    catch { throw new Error(`Endpoint returned non-JSON content (HTTP ${res.status}).`); }
  }
  throw new Error("Too many redirects.");
}

export async function probeMcpEndpoint(rawUrl: string): Promise<ProbeResult> {
  const url = await assertPublicHttpsUrl(rawUrl);
  const warnings: string[] = [];
  const init = await rpc(url, {
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "first-answer-lab-probe", version: "0.1.0" } },
  });
  if (init.json?.error) throw new Error(`Initialize failed: ${init.json.error.message ?? "unknown error"}`);
  const list = await rpc(url, { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
  if (list.json?.error) throw new Error(`tools/list failed: ${list.json.error.message ?? "unknown error"}`);
  const rawTools: any[] = list.json?.result?.tools ?? [];
  const tools: ProbeTool[] = rawTools.map((t) => {
    const toolWarnings: string[] = [];
    if (!t.inputSchema || t.inputSchema.type !== "object") toolWarnings.push("Missing or non-object input schema.");
    if (t.annotations?.readOnlyHint === undefined) toolWarnings.push("No readOnlyHint annotation. Approval policy cannot tell reads from writes.");
    if (!t.description) toolWarnings.push("No description. Models choose tools by description.");
    return { name: String(t.name ?? "unnamed"), description: t.description,
      readOnlyHint: t.annotations?.readOnlyHint, hasInputSchema: Boolean(t.inputSchema), warnings: toolWarnings };
  });
  if (!tools.length) warnings.push("The server listed no tools.");
  if (tools.some((t) => t.readOnlyHint === false)) warnings.push("Write tools present. Confirm an approval policy gates them.");
  return {
    url: url.toString(), protocolVersion: init.json?.result?.protocolVersion,
    serverName: init.json?.result?.serverInfo?.name, tools, warnings,
  };
}
