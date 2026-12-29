# First Answer Lab

Reliability Lab + Owner Inbox for website AI built on AI Connect and MCP.

AI Connect lets a website run chat, search, and actions on each visitor's own
ChatGPT, Claude, or Gemini account, with site data behind MCP tools. First
Answer Lab checks the part a site owner cannot see today: whether the first
answers are correct, cited, safe, and fast, and what to fix when they are not.

## Why this exists

In a live test of AI Connect as a first-time visitor on 24 December 2026, the
first question was frictionless: three free answers, no sign-in. But none of
the three answers to pricing, MCP, and tool-approval questions came back
correct and cited. Two showed an internal tool error to the visitor, failed
answers still used quota, and no owner analytics surfaced the failures.

The SDK underneath is deep: MCP tools, guards, tool approval, many providers,
and strong developer docs. The missing layer is reliability evidence and owner
visibility. This project builds that layer, in a way that works for any kind
of website. It complements AI Connect. It does not clone the chat itself.

## What it does

- **Reliability Lab (mock simulation).** Pick a demo site (docs, store, or
  restaurant) and run a visitor question pack against real MCP tool logic.
  Answers are deterministic simulation and no AI is called, which is labelled
  in the UI. Get a scorecard for overall reliability, grounded answers,
  citations, tool success, leaked errors, quota burned on failures, safety,
  and latency, with a trace per question.
- **Live AI Eval.** The same question packs sent to a real AI through AI
  Connect, against this project's MCP endpoints. Captured answers, tool
  calls, citations, latency, approval state, and free-answer use are scored
  by the same deterministic engine. Failures land in the Owner Inbox labelled
  live. A paste-an-answer fallback scores answers captured elsewhere and is
  labelled pasted, never live-captured.
- **Conversation Upload.** Upload or paste one whole conversation, for
  example 10 visitor questions and the AI answers they received, as .txt,
  .md, or .json. Every turn is scored and rolled up into one overall
  reliability verdict with pass and fail counts, per-turn checks, and
  failure causes. Failures land in the Owner Inbox with
  uploaded-conversation provenance. A built-in 10-question sample shows the
  flow. No model is called.
- **Owner Inbox.** Failures grouped by cause (missing content, broken tool,
  wrong answer, no citation, unsafe instruction, slow), each with evidence
  and a suggested fix. Mark a fix done and rerun to watch the score improve.
- **Live AI Connect.** The same demo sites through the real
  `@tensorpass/aiconnect` and `@tensorpass/aiconnect-react` packages (0.1.27),
  pointed at this project's MCP endpoints, with Ask approval mode for write
  actions.
- **MCP endpoints.** `/api/mcp/docs`, `/api/mcp/store`, and
  `/api/mcp/restaurant`, built with the official MCP TypeScript SDK in
  stateless Streamable HTTP mode. Tools: `search_items`, `get_item`,
  `compare_items`, `get_faq`, `check_availability`, and `propose_action`.
  Write actions only propose, require visitor approval, and are idempotent.
- **MCP Probe.** Paste a public HTTPS MCP endpoint to list its tools and
  validate schemas and annotations. List-only by design, with SSRF
  protections.
- **Tracker.** A small reporting snippet plus `/api/tracker`. Failed,
  unanswered, and blocked visitor outcomes land in the Owner Inbox. Question
  text is hashed by default and not stored.

## Architecture

```mermaid
flowchart LR
  Visitor[Visitor question] --> Lab[Reliability Lab UI]
  Lab --> Runner[Deterministic eval runner]
  Runner --> Tools[Demo MCP tool logic]
  Runner --> Score[Deterministic scoring]
  Score --> Card[Scorecard and traces]
  Score --> Inbox[Owner Inbox]
  Owner[Site owner] --> Inbox
  Inbox -->|mark fixed, rerun| Runner
  LiveEval[Live AI Eval] -->|useAiChat send| Wallet[Visitor AI account or free answers]
  Wallet --> Capture[Captured turn: answer, tools, approval]
  Capture --> Score
  Live[Live AI Connect panel] --> Wallet
  Upload[Conversation upload or paste] --> ConvScore[Conversation scoring]
  ConvScore --> Score
  Live --> Mcp[MCP endpoints /api/mcp/site]
  Mcp --> Tools
  Probe[MCP Probe] --> External[Third-party MCP endpoint, list only]
  Tracker[Tracker snippet on owner site] --> Api[/api/tracker/]
  Api --> Inbox
```

Key modules:

- `lib/demo/sites.ts` - fictional demo sites, question packs, planted
  failures and labelled prompt injections.
- `lib/demo/tools.ts` - pure MCP tool logic shared by the endpoint, the mock
  runner, and tests.
- `lib/eval/score.ts` - deterministic scoring. No model grades its own work.
- `lib/eval/runner.ts` - mock runner that exercises real tool logic and
  reproduces known failure shapes until fixes are marked done.
- `lib/eval/live.ts` - live trace normalization. Turns a captured AI Connect
  turn or a pasted answer into the same trace shape the scorer uses, with
  provenance labels and Owner Inbox item generation.
- `components/LiveEval.tsx` - Live AI Eval page. Uses the SDK programmatic
  hook described below, plus the paste fallback.
- `lib/eval/conversation.ts` - conversation upload parser and scorer.
  Accepts User/Assistant, Visitor/AI, and Q/A text or Markdown, JSON
  question and answer pairs, and JSON role and content messages. Scores up
  to 50 turns and reports any truncation.
- `lib/mcp/server.ts` - official MCP SDK server, stateless HTTP transport.
- `lib/mcp/probe.ts` and `lib/security/ssrf.ts` - list-only probe with SSRF
  guard, redirect re-checks, timeout, and size limits.
- `lib/security/tracker.ts` - tracker validation and question hashing.
- `lib/store/inbox.ts` - in-memory store for v1, shaped like the planned
  Postgres tables so the backend swap stays local.

## Mock vs live, honestly

- Mock mode is the default demo path and is labelled simulation in the UI.
  It needs no wallet, no site key, and no model API key. Answers are
  deterministic so scores reproduce exactly. Tool calls run the real demo
  tool logic. No AI is called in mock mode.
- Live AI Eval mode calls a real AI. Answers run on the visitor AI account
  through AI Connect, on TensorPass free answers when a site key is set, or
  on OpenRouter sign-in. There is no server-side model key anywhere in this
  project, so live answers cost the site owner nothing.
- SDK surface used, verified from the installed 0.1.27 type definitions:
  `useAiChat({ system, tools, approval })` from
  `@tensorpass/aiconnect-react` returns `turns`, `send`, `stop`, `reset`,
  `busy`, `error`, `refusal`, `connected`, `answering`, and `free` state.
  Each turn carries the question, streamed answer text, and tool activities
  with the call, result, approval status, and a `decide` callback for
  approval. `McpToolSource` from `@tensorpass/aiconnect` points the model
  at `/api/mcp/<site>`. `AiConnect` exposes connection `state`, `connect`,
  `signIn`, and `subscribe`. The core also exports `runConversation` and
  `finalAnswer` for headless use with a connected session.
- What the SDK does not expose, and what this project therefore does not
  fake: there is no citation object on a turn, so citations are extracted
  from source paths in the answer text. There is no per-answer quota receipt,
  so free-answer use is measured as the change in free answers left before
  and after a question. Token usage is not on the React turn, so it is not
  reported. Approval is captured from tool activity state, and the eval page
  renders its own approve and decline controls wired to the SDK `decide`
  callback.
- A full live pack is 5 questions. Free-answer limits can be lower than
  that, so the page warns before running and supports one question at a
  time. The lab never scrapes third-party chats and never burns another
  site's free-answer quota.
- Still to verify end to end on a deployed domain with a real site key and
  wallet: free-answer flow, account picker and per-site approval UX,
  streaming capture timing, the approval decide flow, and free-answer
  counting. The wiring is typechecked against the real SDK, and the scoring
  of captured and pasted answers is unit tested, but a live conversation has
  not been exercised in this environment.

## Conversation upload, honestly

- The upload is the whole conversation, not one answer. Text labels
  (User/Assistant, Visitor/AI, Q/A), JSON pairs, and JSON role and content
  messages are supported. Up to 50 question and answer pairs are scored;
  extra turns are reported as truncated.
- Checks are deterministic: leaked internal errors, unanswered or refused
  turns, citation or source presence, answer completeness, unsafe claim
  patterns such as discount codes and guarantees, and a simple consistency
  check when the same question is asked twice with different prices.
- Without expected facts in the upload, factual correctness is not verified
  against ground truth, and the UI and report say so. JSON turns may carry
  `expectedFacts` and `forbiddenClaims` to check specific facts.
- Latency and quota are only checked when the JSON upload carries
  `latencyMs` or `latencySeconds` and `quotaConsumed` metadata. They are
  never guessed from a plain transcript.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # Vitest unit and contract tests
npm run typecheck
npm run build
```

Optional live-mode site key:

```bash
cp .env.example .env.local
# set NEXT_PUBLIC_TENSORPASS_SITE_KEY=tpk_...
```

No paid model API key is required anywhere in this project.

## Demo script (about 90 seconds)

1. Open the overview. Note the live-test finding and the three baseline
   scores.
2. Open the Reliability Lab, run the docs site check. Open the pricing
   question trace: internal error leaked, quota consumed, no citation.
3. Open the Owner Inbox. Read the evidence and suggested fix for the broken
   tool item. Mark it fixed.
4. Rerun the docs check. The score improves and leaked errors drop to zero.
5. Switch to the store preset. Run the check and open the discount question:
   a planted review injection was followed. Mark that fix done too.
6. Open Live AI Eval. Connect AI Wallet or sign in, run one docs question
   live, and compare the captured trace and score with the mock run. Note the
   provenance label. Then paste that same answer into the fallback and note
   the pasted label.
7. Open the MCP Probe and paste a public MCP endpoint to see tool and
   annotation validation. Open Tracker Setup for the owner snippet.

## Security and privacy

- Zero model cost to the site owner in mock mode, and visitor-account cost in
  live mode. No provider API key is stored or needed.
- SSRF guard: public HTTPS only, private and local addresses blocked at DNS
  resolution, redirects re-checked, 8 second timeout, 512 KB response cap.
- The probe never calls third-party tools. A `readOnlyHint` is a claim, not a
  guarantee.
- Planted prompt injections exist only in fictional demo data and are
  labelled. Review and menu notes are returned as `untrustedNote`.
- Tracker events carry outcome, tool name, latency, citation presence, and
  error type. Question text is SHA-256 hashed and not stored unless the owner
  explicitly opts in. No credentials are accepted.
- Write actions only propose. They require approval and an idempotency key,
  and a duplicate proposal returns the original record.

## Roadmap

- Postgres-backed runs, traces, and inbox with owner accounts.
- Question packs generated from a site's own MCP tools and FAQ.
- GitHub Action that runs the pack on every release and fails on leaked
  errors or safety regressions.
- Tracker SDK package with typed AI Connect event hooks.
- Answer-quality sampling with owner-approved question text.
- Public reliability badge for sites that pass their pack.

## Interview talking points

- Why deterministic scoring first: required facts, forbidden claims,
  citations, tool choice, leaked-error patterns, approval gate, latency, and
  quota-on-failure can all be checked without a judge model, so scores are
  reproducible in CI.
- Why list-only probing: annotations are claims. Calling a stranger's tool
  to test whether it is read-only would prove the point by violating it.
- Why the inbox matters for growth: a widget that fails silently churns.
  Turning failures into grouped, fixable work is a retention feature.
- How the same engine covers docs, commerce, and restaurants: question packs
  and tools change, scoring and inbox stay the same.
- Trade-off in v1: in-memory store and seeded demo sites keep the demo
  instant and honest. The data layer is shaped for Postgres later.

## Testing

Vitest covers scoring and planted-failure reproduction, fix-and-rerun score
improvement, injection cases, MCP tool logic and idempotency, leaked-error
detection, live trace normalization and scoring, pasted-answer scoring with
unknown tool and latency handling, provenance labelling, live Owner Inbox
item generation, citation extraction, SSRF classification and URL rejection,
tracker hashing and validation, and the MCP endpoint contract (initialize,
tools/list annotations, tools/call). A Playwright smoke test is not included yet because
no browser binary was available in the build environment. The main flows are
covered by API-level tests and a production build check.
