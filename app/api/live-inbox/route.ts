import { NextResponse } from "next/server";
import { z } from "zod";
import { addLiveItems } from "@/lib/store/inbox";

// Live eval failures land in the same Owner Inbox as lab and tracker items.
// The client sends already-scored failure summaries only. No credentials,
// no wallet data, and answer text is truncated server side.
const Item = z.object({
  id: z.string().min(1).max(120),
  siteId: z.enum(["docs", "store", "restaurant"]),
  cause: z.enum(["missing_content", "broken_tool", "wrong_answer", "no_citation",
    "unsafe_instruction", "slow", "quota_burned", "approval_missing"]),
  title: z.string().min(1).max(200),
  question: z.string().min(1).max(500),
  evidence: z.string().min(1).max(2000),
  suggestedFix: z.string().min(1).max(1000),
});
const Body = z.object({ items: z.array(Item).max(50) });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid live inbox payload." }, { status: 400 });
  const now = new Date().toISOString();
  const added = addLiveItems(parsed.data.items.map((i) => ({
    ...i, status: "open" as const, source: "live" as const, createdAt: now,
  })));
  return NextResponse.json({ added: added.length, items: added });
}
