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
