"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { InboxItem } from "@/lib/types";

export default function InboxPage() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [notice, setNotice] = useState("");
  async function load() {
    const res = await fetch("/api/inbox");
    const data = await res.json();
    setItems(data.items);
  }
  useEffect(() => { load(); }, []);
  async function markFixed(id: string) {
    await fetch("/api/inbox", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
    setNotice("Marked fixed. Rerun the lab check for that site and the score should improve.");
    load();
  }
  const groups = useMemo(() => {
    const map = new Map<string, InboxItem[]>();
    for (const item of items) map.set(item.cause, [...(map.get(item.cause) ?? []), item]);
    return [...map.entries()];
  }, [items]);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Owner Inbox</h1>
        <p className="mt-2 max-w-3xl text-slate-600">Failures from lab runs, live eval, uploaded conversations, and tracker events, grouped by cause with evidence and a suggested fix.
          This is the visibility a site owner does not get today when a visitor answer fails silently.</p>
      </div>
      {notice && <p className="card border-emerald-200 bg-emerald-50 p-4 text-emerald-900">{notice} <Link href="/lab" className="font-semibold underline">Rerun in the lab</Link></p>}
      {groups.map(([cause, group]) => (
        <section key={cause} className="space-y-3">
          <h2 className="text-lg font-bold capitalize">{cause.replaceAll("_", " ")} <span className="text-sm font-medium text-slate-500">({group.filter((i) => i.status === "open").length} open)</span></h2>
          {group.map((item) => (
            <article key={item.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className={`chip ${item.status === "open" ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}>{item.status}</span>
                <span className="chip bg-slate-100 text-slate-700">{item.siteId}</span>
                <span className="chip bg-indigo-100 text-indigo-800">{item.source}</span>
                <strong>{item.question}</strong>
              </div>
              <p className="mt-3 text-sm text-slate-600"><strong className="text-slate-800">Evidence.</strong> {item.evidence}</p>
              <p className="mt-2 text-sm text-slate-600"><strong className="text-slate-800">Suggested fix.</strong> {item.suggestedFix}</p>
              {item.status === "open" && (
                <button onClick={() => markFixed(item.id)} className="btn btn-primary mt-4">Mark fixed</button>
              )}
            </article>
          ))}
        </section>
      ))}
      {items.length === 0 && <div className="card p-8 text-center text-slate-500">No inbox items yet.</div>}
    </div>
  );
}
