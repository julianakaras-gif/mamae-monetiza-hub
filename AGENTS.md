# Visual architecture
- Keep legacy color aliases mapped to global semantic CSS tokens so existing screens can be recolored without changing layouts or behavior.
- Use CSS color-mix for translucent dynamic agent colors because theme roles use HSL tokens rather than hex strings.
- Keep brand wordmarks on the original artwork canvas to preserve their existing placement and size.
- Share project-scoped progress through a React Query cache so refetching after completion updates every visible progress indicator.
- Format inline assistant options only at rendering time; preserve stored content and code blocks.
- Reserve a compact dock above the chat composer for Serena's default position so her draggable control does not overlap messages.

# Auth links
- Send any recovery session or auth-link parameters that land outside /reset-password to that page, so a user arriving from an email always sets a password before entering the app.

# Student import
- Keep the import-students access rules in supabase/functions/import-students/logic.ts as pure functions with no Deno imports, so the Vitest suite in src/test can exercise the same code the function runs.

# App emails
- Keep app-email text rules (name replacement, plain-text blocks, dates, who still has to receive) in supabase/functions/_shared/email-text.ts as pure functions with no Deno imports, so the Vitest suite can exercise the code the functions run.
- Announcement recipients are always read from the database inside send-announcement, never taken from the browser, so the page cannot be used to mail arbitrary addresses.
- Share email brand styles through supabase/functions/_shared/transactional-email-templates/brand.ts so app emails stay visually aligned with the auth emails.

# AI provider
- chat and complete-agent call Anthropic through the official SDK first and fall back to the Lovable AI Gateway when it fails before answering, so a learner always gets a reply; provider choice (AI_PROVIDER, including the admin-only "teste" mode) and Anthropic message shaping live in supabase/functions/_shared/ai-messages.ts as pure functions so Vitest can exercise them.
- Keep the agent's fixed prompt alone in the cached system block; per-project or per-learner context goes into the messages, so the prompt cache keeps hitting.
- Learner business data from Configurações reaches the robots through businessContext in supabase/functions/_shared/ai-messages.ts, appended to the variable context, never to the cached system block.

# Active project
- The active project in useProject is the single source for Trilha, Chat and robot memory; any screen that opens another project's conversation calls setProject first, so the chat never shows one project while writing to another.
- Count project progress with countTrilhaProgress in src/data/agents.ts wherever "X de N etapas" is shown, so Projetos and Configurações match the Trilha count.

# Message allowance display
- The learner-facing message counter reads through useMessageUsage and src/lib/messageUsage.ts, which mirror the month start and count the chat function enforces, so Configurações and the chat warning never disagree with the block.

# Sofia markers
- Parse and strip the [[...]] markers only through supabase/functions/_shared/sofia.ts (server stream) and src/lib/messageText.ts (display and copy), so a marker split across stream chunks never reaches the learner while the saved message keeps it for the trail count.
- When one Sofia answer is missing, chat buffers the model's reply, reads the marker and runs a second call for the reveal in the same response, because the model only learns the computed trail from the server.

# E-book PDF
- Keep the e-book assembly rules (schema, prompt, limits, fingerprint, cleanup) in supabase/functions/_shared/ebook.ts as pure functions with no Deno imports, so Vitest and the Chat screen use the same code as build-ebook.
- build-ebook only assembles structured JSON; the PDF is rendered in the browser by src/lib/ebookPdf.ts with pdfmake 0.2 and TTF files fetched from the Fontsource CDN, so any free Google font the brand names can be embedded.
- build-ebook streams newline-delimited JSON with keep-alive lines, because a long assembly would otherwise hit the function's idle timeout.

# Access and trail rules
- Decide access only through hasActiveAccess/accessState in supabase/functions/_shared/access.ts (re-exported by src/lib/access.ts), so the route gate, the chat, complete-agent and build-ebook functions and the database's has_active_access() never disagree; "ended" means read-only (projects, chats, settings), "none" means blocked.
- Keep trail definitions only in supabase/functions/_shared/trilha-defs.ts; get-trilhas serves only the authenticated learner's project trails (all for admins), and useTrilhas supplies client consumers. Shared grouping/unlock rules live in trilha-rules.ts, without trail literals, to keep other trails out of the public bundle.
- Keep agent welcome messages only in supabase/functions/_shared/agent-welcomes.ts and deliver them through get-trilhas after authentication, so the public bundle contains no gated openings.
- Learners never write user_progress from the browser: completing and skipping go through complete-agent, which checks the unlock rule before writing with the service role.
- Temporary passwords are generated only on the server with strongPassword in supabase/functions/_shared/passwords.ts; the browser never generates one.

- Choose writer response models only through writerCallPlan in _shared/ai-messages.ts; chat uses AI_MODEL_WRITER, AI_WRITER_AGENTS and AI_WRITER_MODE, with Sonnet → AI_MODEL → existing gateway fallback only before the first text. Summaries and build-ebook stay on AI_MODEL to keep the writer test out of PDF assembly.

# App updates
- Register the worker only via initAppUpdates (src/lib/appUpdate.ts) and keep HTML out of the precache (NetworkFirst), so a publication reaches returning browsers.
- Screens with unsent text or a pending answer call useBusy, so an update shows a notice instead of reloading.
- Keep public/sw-legacy-upgrade.js: it rescues pages held by the old worker.

# Back arrow
- Back arrows that depend on history go through useGoBack (src/lib/goBack.ts): back when the router has an in-app entry, else a fixed route; never /trilha, which redirects a project without a trail back to Sofia.
