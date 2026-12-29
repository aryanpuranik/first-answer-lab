import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "First Answer Lab",
  description: "Reliability checks and an owner inbox for website AI built on AI Connect and MCP.",
};
const NAV = [["/", "Overview"], ["/lab", "Reliability Lab (mock)"], ["/live-eval", "Live AI Eval"], ["/conversation", "Conversation Upload"], ["/inbox", "Owner Inbox"], ["/live", "Live AI Connect"], ["/probe", "MCP Probe"], ["/setup", "Tracker Setup"]] as const;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
            <Link href="/" className="text-lg font-bold tracking-tight">First Answer <span className="text-indigo-700">Lab</span></Link>
            <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-slate-600">
              {NAV.map(([href, label]) => <Link key={href} href={href} className="hover:text-indigo-700">{label}</Link>)}
            </nav>
            <span className="ml-auto chip bg-emerald-100 text-emerald-800">Zero model cost demo</span>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-5 py-10">{children}</main>
        <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500">
          Built to complement AI Connect. Demo sites and data are fictional. Planted injections are labelled.
        </footer>
      </body>
    </html>
  );
}
