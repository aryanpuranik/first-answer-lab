import { NextResponse } from "next/server";
import { probeMcpEndpoint } from "@/lib/mcp/probe";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  if (typeof body.url !== "string") return NextResponse.json({ error: "Provide an MCP endpoint URL." }, { status: 400 });
  try {
    return NextResponse.json(await probeMcpEndpoint(body.url));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Probe failed." }, { status: 400 });
  }
}
