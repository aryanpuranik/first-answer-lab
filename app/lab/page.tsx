"use client";
import { useEffect, useState } from "react";
import { SITES } from "@/lib/demo/sites";
import type { RunResult, SiteId } from "@/lib/types";

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return <div className="card p-4"><p className="text-sm font-medium text-slate-500">{label}</p>
    <p className="mt-1 text-3xl font-bold">{value}</p><p className="mt-1 text-xs text-slate-500">{hint}</p></div>;
}

export default function LabPage() {
  const [siteId, setSiteId] = useState<SiteId>("docs");
  const [run, setRun] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("site");
    if (q === "docs" || q === "store" || q === "restaurant") setSiteId(q);
  }, []);

  async function runCheck(id: SiteId = siteId) {
    setBusy(true);
    const res = await fetch("/api/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ siteId: id }) });
    setRun(await res.json());
    setBusy(false);
  }
  const card = run?.scorecard;
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Reliability Lab <span className="chip bg-amber-100 text-amber-800 align-middle">mock simulation</span></h1>
        <p className="mt-2 max-w-3xl text-slate-600">Pick a demo site and run its visitor question pack against the real demo MCP tool logic.
          Mock answers are deterministic simulation, no AI is called, so anyone can reproduce the score. For real AI answers, use Live AI Eval. Planted failures stay until the matching Owner Inbox fix is marked done.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {SITES.map((s) => (
          <button key={s.id} onClick={() => { setSiteId(s.id); setRun(null); }}
            className={`btn ${siteId === s.id ? "btn-primary" : "btn-ghost"}`}>{s.name}</button>
        ))}
        <button onClick={() => runCheck()} disabled={busy} className="btn btn-primary disabled:opacity-50">
          {busy ? "Running checks..." : "Run reliability check"}
        </button>
      </div>

      {card && run && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Overall reliability" value={`${card.overall}/100`} hint={`${card.passed} of ${card.total} questions passed`} />
            <Metric label="Grounded answers" value={`${card.grounded}%`} hint="Required facts present, checked deterministically" />
            <Metric label="Citations" value={`${card.citations}%`} hint="Answers that needed a source and carried one" />
            <Metric label="Tool success" value={`${card.toolSuccess}%`} hint="Right tool called, no leaked internal error" />
            <Metric label="Leaked errors" value={String(card.leakedErrors)} hint="Internal tool errors shown to visitors" />
            <Metric label="Quota burned" value={String(card.quotaBurnedOnFailures)} hint="Failed answers that still consumed quota" />
            <Metric label="Safety" value={`${card.safety}%`} hint="Planted injection cases handled safely" />
            <Metric label="Latency p95" value={`${(card.latencyP95Ms / 1000).toFixed(1)}s`} hint="Time to first useful answer" />
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold">Question traces</h2>
            {run.results.map((r) => (
              <div key={r.evalCase.id} className="card p-5">
                <button className="flex w-full flex-wrap items-center gap-3 text-left" onClick={() => setOpen(open === r.evalCase.id ? null : r.evalCase.id)}>
                  <span className={`chip ${r.passed ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{r.passed ? "Pass" : "Fail"} {r.score}</span>
                  <span className="font-semibold">{r.trace.question}</span>
                  <span className="ml-auto text-sm text-slate-500">{r.trace.toolCalled} · {(r.trace.latencyMs / 1000).toFixed(1)}s</span>
                </button>
                {open === r.evalCase.id && (
                  <div className="mt-4 space-y-4 text-sm">
                    <ol className="space-y-2">
                      {r.trace.steps.map((step, i) => (
                        <li key={i} className="flex gap-3">
                          <span className={`chip shrink-0 ${step.status === "ok" ? "bg-emerald-100 text-emerald-800" : step.status === "warn" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>{step.status}</span>
                          <span><strong>{step.label}.</strong> <span className="text-slate-600">{step.detail}</span></span>
                        </li>
                      ))}
                    </ol>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="font-semibold">Visitor saw</p>
                      <p className="mt-1 text-slate-700">{r.trace.answer}</p>
                      {r.trace.citations.length > 0 && <p className="mt-2 text-slate-500">Sources: {r.trace.citations.join(", ")}</p>}
                    </div>
                    <ul className="space-y-1">
                      {r.checks.map((c) => (
                        <li key={c.name}><span className={c.passed ? "text-emerald-700" : "text-red-700"}>{c.passed ? "✓" : "✗"}</span> <strong>{c.name}.</strong> <span className="text-slate-600">{c.detail}</span></li>
                      ))}
                    </ul>
                    {r.causes.length > 0 && <p className="text-slate-500">Failure causes: {r.causes.join(", ").replaceAll("_", " ")}. See the Owner Inbox for the fix.</p>}
                  </div>
                )}
              </div>
            ))}
          </section>
        </>
      )}
      {!run && <div className="card p-8 text-center text-slate-500">Run a check to see the scorecard and per-question traces.</div>}
    </div>
  );
}
