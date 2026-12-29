import { handleMcpRequest } from "@/lib/mcp/server";
import type { SiteId } from "@/lib/types";

export const runtime = "nodejs";
const SITES: SiteId[] = ["docs", "store", "restaurant"];

async function handler(request: Request, context: { params: Promise<{ site: string }> }) {
  const { site } = await context.params;
  if (!SITES.includes(site as SiteId)) return new Response("Unknown demo site.", { status: 404 });
  return handleMcpRequest(site as SiteId, request);
}
export const POST = handler;
export const GET = handler;
export const DELETE = handler;
