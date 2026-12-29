"use client";
import { useState } from "react";
import type { ProbeResult } from "@/lib/mcp/probe";

export default function ProbePage() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function probe() {
    setBusy(true); setError(""); setResult(null);
    const res = await fetch("/api/probe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
    const data = await res.json();
    if (!res.ok) setError(data.error ?? "Probe failed."); else setResult(data);
    setBusy(false);
  }
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">MCP Probe</h1>
        <p className="mt-2 max-w-3xl text-slate-600">Paste a public HTTPS MCP endpoint. The probe initializes, lists tools, and validates schemas and
          annotations. It never calls tools on a third-party server, because a read-only hint is a claim, not a guarantee.
          Private and local addresses are blocked, redirects are re-checked, and responses are size and time limited.</p>
      </div>
      <div className="card flex flex-col gap-3 p-5 sm:flex-row">
        <input type="url" placeholder="https://example.com/mcp" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button onClick={probe} disabled={busy || !url} className="btn btn-primary shrink-0 disabled:opacity-50">{busy ? "Probing..." : "Probe endpoint"}</button>
      </div>
      {error && <p className="card border-red-200 bg-red-50 p-4 text-red-900">{error}</p>}
      {result && (
        <section className="space-y-4">
          <div className="card p-5">
            <p className="font-bold">{result.serverName ?? "Unnamed server"}</p>
            <p className="text-sm text-slate-500">{result.url} · protocol {result.protocolVersion ?? "unknown"} · {result.tools.length} tools</p>
            {result.warnings.map((w) => <p key={w} className="mt-2 text-sm text-amber-800">Warning: {w}</p>)}
          </div>
          {result.tools.map((tool) => (
            <div key={tool.name} className="card p-5">
              <div className="flex flex-wrap items-center gap-3">
                <code className="font-bold">{tool.name}</code>
                <span className={`chip ${tool.readOnlyHint ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                  {tool.readOnlyHint === undefined ? "no read-only hint" : tool.readOnlyHint ? "read only" : "write tool"}
                </span>
                <span className="chip bg-slate-100 text-slate-700">{tool.hasInputSchema ? "schema present" : "no schema"}</span>
              </div>
              {tool.description && <p className="mt-2 text-sm text-slate-600">{tool.description}</p>}
              {tool.warnings.map((w) => <p key={w} className="mt-1 text-sm text-amber-800">Warning: {w}</p>)}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
