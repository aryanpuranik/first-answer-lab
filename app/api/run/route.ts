import { NextResponse } from "next/server";
import { runLab } from "@/lib/eval/runner";
import { fixedIds } from "@/lib/store/inbox";
import type { SiteId } from "@/lib/types";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const siteId = (["docs", "store", "restaurant"].includes(body.siteId) ? body.siteId : "docs") as SiteId;
  return NextResponse.json(runLab(siteId, fixedIds()));
}
