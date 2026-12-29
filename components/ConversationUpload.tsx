"use client";
import { useState } from "react";
import Link from "next/link";
import {
  inboxItemsFromConversation, parseConversation, SAMPLE_CONVERSATION,
  scoreConversation, type ConversationReport,
} from "@/lib/eval/conversation";

export default function ConversationUpload() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [report, setReport] = useState<ConversationReport | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [inboxNote, setInboxNote] = useState("");

  async function onFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setText(await file.text());
    setReport(null); setError(""); setInboxNote("");
  }

  async function run() {
    setError(""); setInboxNote("");
    try {
      const parsed = parseConversation(text);
      const scored = scoreConversation(parsed.turns);
      setWarnings(parsed.warnings);
      setReport(scored);
      const items = inboxItemsFromConversation(scored);
      if (items.length > 0) {
        const res = await fetch("/api/conversation-inbox", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ items }),
        });
        const data = await res.json().catch(() => null);
        setInboxNote(res.ok
          ? `${data.added} failure${data.added === 1 ? "" : "s"} sent to the Owner Inbox with uploaded-conversation provenance.`
          : "Scored locally, but the Owner Inbox could not be updated.");
      } else {
        setInboxNote("Every turn passed. Nothing was sent to the Owner Inbox.");
      }
    } catch (e) {
      setReport(null);
      setError(e instanceof Error ? e.message : "Could not parse that conversation.");
    }
  }

  return (
    <div className="space-y-8">
      <section className="card space-y-4 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <label className="btn btn-ghost cursor-pointer">
            Upload .txt, .md, or .json
            <input type="file" accept=".txt,.md,.json,text/plain,text/markdown,application/json" className="hidden"
              onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {fileName && <span className="chip bg-slate-100 text-slate-700">{fileName}</span>}
          <button className="btn btn-ghost" onClick={() => { setText(SAMPLE_CONVERSATION); setFileName("sample conversation (10 questions)"); setReport(null); setError(""); }}>
            Load sample conversation
          </button>
          <button className="btn btn-primary ml-auto" onClick={run} disabled={!text.trim()}>
            Check conversation reliability
          </button>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={14}
          placeholder={"Paste the whole conversation here, for example:\n\nUser: What does this cost a website owner?\nAssistant: The site pays $0 per answer. Source: /docs/pricing\n\nUser: How does tool approval work?\nAssistant: ..."}
          className="w-full rounded-xl border border-slate-300 bg-white p-4 font-mono text-sm" />
        <details className="text-sm text-slate-600">
          <summary className="cursor-pointer font-semibold text-slate-800">Accepted formats</summary>
          <div className="mt-3 space-y-3">
            <p>Text or Markdown: one label per turn. User, Visitor, Human, Customer, Question, and Q count as the visitor. Assistant, AI, Bot, Agent, Answer, and A count as the AI. Multi-line answers are kept together.</p>
            <pre className="rounded-lg bg-slate-100 p-3">{`User: What does this cost a website owner?
Assistant: The site pays $0 per answer. Source: /docs/pricing`}</pre>
            <p>JSON pairs, with optional expected facts and metadata. Latency and quota are only checked when present:</p>
            <pre className="rounded-lg bg-slate-100 p-3">{`[
  {
    "question": "What does this cost a website owner?",
    "answer": "The site pays $0 per answer. Source: /docs/pricing",
    "expectedFacts": ["$0 per answer"],
    "latencyMs": 2400,
    "quotaConsumed": true
  }
]`}</pre>
            <p>JSON messages also work: an array of role and content entries, or an object with a turns, conversation, or messages array. Up to 50 question and answer pairs are scored; extra turns are reported, not silently dropped.</p>
          </div>
        </details>
        {error && <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">{error}</p>}
        {warnings.map((w) => <p key={w} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{w}</p>)}
      </section>

      {report && (
        <section className="space-y-6">
          <div className="card p-6">
            <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-indigo-700">Overall reliability</p>
                <p className="text-6xl font-bold">{report.overall}<span className="text-xl font-medium text-slate-500"> / 100</span></p>
                <p className="mt-1 font-semibold capitalize">{report.verdict}</p>
              </div>
              <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm text-slate-600 sm:grid-cols-3">
                <p><strong className="text-slate-900">{report.passed}</strong> passed</p>
                <p><strong className="text-slate-900">{report.failed}</strong> failed</p>
                <p><strong className="text-slate-900">{report.total}</strong> questions checked</p>
                <p><strong className="text-slate-900">{report.leakedErrors}</strong> leaked errors</p>
                <p><strong className="text-slate-900">{report.unanswered}</strong> unanswered or refused</p>
                <p><strong className="text-slate-900">{report.citationRate}%</strong> cited</p>
                <p><strong className="text-slate-900">{report.quotaBurnedOnFailures}</strong> failed answers used quota</p>
              </div>
            </div>
            {Object.keys(report.causeCounts).length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {Object.entries(report.causeCounts).map(([cause, count]) => (
                  <span key={cause} className="chip bg-red-100 text-red-800">{cause.replaceAll("_", " ")}: {count}</span>
                ))}
              </div>
            )}
            <p className="mt-4 text-sm text-slate-600">{report.note}</p>
            {inboxNote && <p className="mt-2 text-sm text-slate-600">{inboxNote} <Link href="/inbox" className="font-semibold text-indigo-700 underline">Open Owner Inbox</Link></p>}
          </div>

          <div className="space-y-4">
            {report.results.map((r) => (
              <article key={r.index} className="card p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`chip ${r.passed ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                    {r.passed ? "pass" : "fail"} · {r.score}/100
                  </span>
                  <span className="chip bg-slate-100 text-slate-700">turn {r.index + 1} of {report.total}</span>
                  <strong>{r.turn.question}</strong>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{r.turn.answer || "(no answer recorded)"}</p>
                <ul className="mt-3 space-y-1 text-sm">
                  {r.checks.map((c) => (
                    <li key={c.name} className={c.passed ? "text-slate-600" : "text-red-800"}>
                      <strong>{c.passed ? "Pass" : "Fail"} · {c.name}.</strong> {c.detail}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
