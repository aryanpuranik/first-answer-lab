const SNIPPET = `// Add beside your AI Connect setup. Outcome events only, no credentials.
export async function reportFirstAnswer(event) {
  await fetch("https://YOUR-LAB-DOMAIN/api/tracker", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      siteId: "your-site",
      outcome: event.outcome,        // answered | failed | unanswered | blocked
      toolName: event.toolName,
      latencyMs: event.latencyMs,
      citationPresent: event.citationPresent,
      errorType: event.errorType,
      question: event.question,      // hashed on the server, text not stored
    }),
  });
}`;

export default function SetupPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Tracker Setup</h1>
        <p className="mt-2 max-w-3xl text-slate-600">A site owner adds one small reporting call beside AI Connect. Failed, unanswered, and blocked
          visitor outcomes land in the Owner Inbox instead of disappearing.</p>
      </div>
      <section className="card p-6">
        <h2 className="text-lg font-bold">Snippet</h2>
        <pre className="mt-4 rounded-xl bg-slate-900 p-4 text-sm text-slate-100">{SNIPPET}</pre>
      </section>
      <section className="card p-6">
        <h2 className="text-lg font-bold">Privacy by default</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-600">
          <li>Question text is hashed with SHA-256 on the server and the text is not stored, unless the owner explicitly sets <code>storeQuestionText</code>.</li>
          <li>No wallet data, provider keys, passwords, or visitor credentials are accepted or needed.</li>
          <li>Events carry outcome, tool name, latency, citation presence, and error type. That is enough to cluster failures.</li>
          <li>Answered events are accepted and dropped. Only failures create inbox work.</li>
        </ul>
        <p className="mt-4 text-slate-600">Try it: POST a failed event to <code>/api/tracker</code>, then open the Owner Inbox.</p>
      </section>
    </div>
  );
}
