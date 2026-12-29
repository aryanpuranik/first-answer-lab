import { NextResponse } from "next/server";
import { fixedIds, listInbox, markFixed } from "@/lib/store/inbox";

export async function GET() {
  return NextResponse.json({ items: listInbox(), fixedIds: fixedIds() });
}
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const item = typeof body.id === "string" ? markFixed(body.id) : null;
  if (!item) return NextResponse.json({ error: "Inbox item not found." }, { status: 404 });
  return NextResponse.json({ item, fixedIds: fixedIds() });
}
