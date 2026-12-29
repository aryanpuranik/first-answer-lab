import { EVAL_CASES } from "@/lib/demo/sites";
import type { InboxItem } from "@/lib/types";

// In-memory store for v1. The shape mirrors the planned Postgres tables
// (sites, runs, traces, inbox_items) so swapping the backend stays local.
interface Store { items: InboxItem[]; fixedIds: Set<string> }
const globalStore = globalThis as unknown as { __falStore?: Store };

function seed(): Store {
  const items: InboxItem[] = EVAL_CASES.filter((c) => c.plantedFailure).map((c) => ({
    id: `inbox-${c.id}`, siteId: c.siteId, cause: c.plantedFailure!.cause,
    title: `${c.siteId}: ${c.plantedFailure!.cause.replaceAll("_", " ")}`,
    question: c.question, evidence: c.plantedFailure!.evidence,
    suggestedFix: c.plantedFailure!.suggestedFix, fixId: c.plantedFailure!.fixId,
    status: "open", source: "lab", createdAt: new Date().toISOString(),
  }));
  return { items, fixedIds: new Set() };
}
export function store(): Store {
  if (!globalStore.__falStore) globalStore.__falStore = seed();
  return globalStore.__falStore;
}
export function listInbox(): InboxItem[] { return store().items; }
export function fixedIds(): string[] { return [...store().fixedIds]; }
export function markFixed(id: string): InboxItem | null {
  const item = store().items.find((i) => i.id === id);
  if (!item) return null;
  item.status = "fixed";
  if (item.fixId) store().fixedIds.add(item.fixId);
  return item;
}
export function addLiveItems(items: InboxItem[]): InboxItem[] {
  const existing = new Set(store().items.map((i) => i.id));
  const fresh = items.filter((i) => !existing.has(i.id));
  store().items.unshift(...fresh);
  return fresh;
}
export function addTrackerItem(item: InboxItem): InboxItem {
  store().items.unshift(item);
  return item;
}
export function resetStore(): void { globalStore.__falStore = seed(); }
