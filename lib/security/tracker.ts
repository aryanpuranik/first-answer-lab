import { createHash } from "node:crypto";
import { z } from "zod";

// Privacy-safe tracker events. Question text is hashed on the server and not
// stored unless the owner explicitly opts in with storeQuestionText.
export const trackerEventSchema = z.object({
  siteId: z.string().min(1).max(80),
  outcome: z.enum(["answered", "failed", "unanswered", "blocked"]),
  toolName: z.string().max(80).optional(),
  latencyMs: z.number().int().min(0).max(300000).optional(),
  citationPresent: z.boolean().optional(),
  errorType: z.string().max(80).optional(),
  question: z.string().max(2000).optional(),
  questionHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  storeQuestionText: z.boolean().optional(),
});
export type TrackerEvent = z.infer<typeof trackerEventSchema>;
export const hashQuestion = (q: string) => createHash("sha256").update(q.trim().toLowerCase()).digest("hex");
export function normalizeTrackerEvent(input: unknown) {
  const event = trackerEventSchema.parse(input);
  const questionHash = event.questionHash ?? (event.question ? hashQuestion(event.question) : undefined);
  return {
    siteId: event.siteId, outcome: event.outcome, toolName: event.toolName,
    latencyMs: event.latencyMs, citationPresent: event.citationPresent,
    errorType: event.errorType, questionHash,
    questionText: event.storeQuestionText ? event.question : undefined,
  };
}
