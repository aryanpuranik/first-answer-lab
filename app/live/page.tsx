"use client";
import dynamic from "next/dynamic";

const LiveChat = dynamic(() => import("@/components/LiveChat"), {
  ssr: false,
  loading: () => <div className="card p-8 text-center text-slate-500">Loading AI Connect panel...</div>,
});

export default function LivePage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Live AI Connect</h1>
        <p className="mt-2 max-w-3xl text-slate-600">The same demo sites, through the real AI Connect SDK and this project&apos;s MCP endpoints.
          Answers run on the visitor&apos;s own AI account. Write actions use Ask approval mode and only ever propose.</p>
      </div>
      <LiveChat />
    </div>
  );
}
