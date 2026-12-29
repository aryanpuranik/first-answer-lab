import { NextResponse } from "next/server";
import { normalizeTrackerEvent } from "@/lib/security/tracker";
import { addTrackerItem } from "@/lib/store/inbox";
import type { FailureCause } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const event = normalizeTrackerEvent(await request.json());
    if (event.outcome === "answered") return NextResponse.json({ accepted: true, inboxItem: null });
    const cause: FailureCause = event.errorType?.includes("tool") ? "broken_tool"
      : event.outcome === "blocked" ? "unsafe_instruction"
      : event.citationPresent === false ? "no_citation" : "missing_content";
    const item = addTrackerItem({
      id: `tracker-${Date.now()}`, siteId: "tracker", cause,
      title: `Tracker: ${event.outcome} on ${event.siteId}`,
      question: event.questionText ?? `Question hash ${event.questionHash?.slice(0, 12) ?? "not provided"}`,
      evidence: `Outcome ${event.outcome}. Tool ${event.toolName ?? "unknown"}. Latency ${event.latencyMs ?? "unknown"} ms. Citation ${event.citationPresent ? "present" : "missing"}.`,
      suggestedFix: "Reproduce this question in the lab, check the tool result and source content, then rerun the question pack.",
      status: "open", source: "tracker", createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ accepted: true, inboxItem: item });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid event." }, { status: 400 });
  }
}
