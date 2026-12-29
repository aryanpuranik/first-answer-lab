import Link from "next/link";
import { SITES } from "@/lib/demo/sites";
import { runLab } from "@/lib/eval/runner";

export default function Home() {
  const baseline = SITES.map((s) => ({ site: s, run: runLab(s.id) }));
  return (
    <div className="space-y-12">
      <section className="space-y-5">
        <p className="chip bg-indigo-100 text-indigo-800">Reliability Lab + Owner Inbox for AI Connect sites</p>
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          Know whether your website AI actually answers visitors correctly.
        </h1>
        <p className="max-w-3xl text-lg text-slate-600">
          AI Connect lets a website run chat, search, and actions on each visitor&apos;s own AI account,
          with site data behind MCP tools. First Answer Lab checks the part owners cannot see today:
          whether the first answers are correct, cited, safe, and fast, and what to fix when they are not.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/lab" className="btn btn-primary">Run mock reliability check</Link>
          <Link href="/inbox" className="btn btn-ghost">Open the Owner Inbox</Link>
          <Link href="/live-eval" className="btn btn-ghost">Run live AI eval</Link>
          <Link href="/conversation" className="btn btn-ghost">Upload a conversation</Link>
          <Link href="/live" className="btn btn-ghost">Try live AI Connect</Link>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="text-xl font-bold">Why this exists: a live test finding</h2>
        <p className="mt-3 text-slate-600">
          Testing AI Connect as a first-time visitor on 24 December 2026, the first question was
          frictionless: three free answers, no sign-in. But none of the three answers to pricing, MCP,
          and tool-approval questions came back correct and cited. Two showed an internal tool error
          to the visitor, failed answers still used quota, and no owner analytics surfaced the failures.
        </p>
        <p className="mt-3 text-slate-600">
          The SDK underneath is deep: MCP tools, guards, tool approval, many providers, and strong
          developer docs. The missing layer is reliability evidence and owner visibility. That is what
          this project builds, for any kind of website.
        </p>
      </section>

      <section>
        <h2 className="text-2xl font-bold">One engine, three kinds of website</h2>
        <p className="mt-2 text-slate-600">Baseline scores below include planted failures, so the fix-and-rerun loop is visible.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {baseline.map(({ site, run }) => (
            <div key={site.id} className="card p-5">
              <p className="text-sm font-semibold uppercase tracking-wide text-indigo-700">{site.kind}</p>
              <h3 className="mt-1 text-lg font-bold">{site.name}</h3>
              <p className="mt-1 text-sm text-slate-600">{site.tagline}</p>
              <p className="mt-4 text-4xl font-bold">{run.scorecard.overall}<span className="text-base font-medium text-slate-500"> / 100 reliability</span></p>
              <p className="mt-1 text-sm text-slate-500">{run.scorecard.passed} of {run.scorecard.total} questions passed. {run.scorecard.leakedErrors} leaked error. {run.scorecard.quotaBurnedOnFailures} failed answers used quota.</p>
              <Link href={`/lab?site=${site.id}`} className="mt-4 inline-block font-semibold text-indigo-700 hover:underline">Check this site</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ["Deterministic scoring", "Right tool, required facts, forbidden claims, citations, injection handling, approval gate, latency, and quota on failure. No model grading its own homework."],
          ["Evidence, not vibes", "Every failure carries the question, tool call, answer, and likely cause into the Owner Inbox with a suggested fix."],
          ["Zero model cost", "Mock mode runs instantly with no key. Live mode uses the visitor AI account through AI Connect. Nothing here needs a paid API key."],
        ].map(([title, body]) => (
          <div key={title} className="card p-5"><h3 className="font-bold">{title}</h3><p className="mt-2 text-sm text-slate-600">{body}</p></div>
        ))}
      </section>
    </div>
  );
}
