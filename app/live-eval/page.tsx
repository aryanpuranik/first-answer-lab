"use client";
import dynamic from "next/dynamic";

const LiveEval = dynamic(() => import("@/components/LiveEval"), {
  ssr: false,
  loading: () => <div className="card p-8 text-center text-slate-500">Loading live eval...</div>,
});

export default function LiveEvalPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Live AI Eval</h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          The same question packs as the Reliability Lab, but each question is sent to a real AI
          through AI Connect, against this project&apos;s MCP endpoints. The captured answer, tool
          calls, citations, latency, and free-answer use are scored by the same deterministic engine.
          The Reliability Lab mock mode remains the instant, labelled simulation.
        </p>
      </div>
      <LiveEval />
    </div>
  );
}
