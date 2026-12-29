import { lookup } from "node:dns/promises";
import net from "node:net";

// SSRF guard for user-supplied MCP endpoints. Public HTTPS only, every DNS
// answer must be a public address, redirects are re-checked by the caller.
export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const lower = ip.toLowerCase();
  return lower === "::1" || lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd") ||
    lower.startsWith("::ffff:127.") || lower.startsWith("::ffff:10.") || lower.startsWith("::ffff:192.168.");
}

export async function assertPublicHttpsUrl(raw: string): Promise<URL> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("That is not a valid URL."); }
  if (url.protocol !== "https:") throw new Error("Only public HTTPS endpoints are allowed.");
  if (url.username || url.password) throw new Error("URLs with embedded credentials are not allowed.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Local and internal hosts are blocked.");
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("Private IP addresses are blocked.");
    return url;
  }
  const answers = await lookup(host, { all: true });
  if (!answers.length || answers.some((a) => isPrivateIp(a.address))) {
    throw new Error("That host resolves to a private address and is blocked.");
  }
  return url;
}
