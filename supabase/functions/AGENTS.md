# Bulk welcome
- send-migration-welcome drains the queue by calling itself between small batches (rules in _shared/welcome-queue.ts, pure); the hourly schedule only restarts a broken chain, so no frequent polling is needed.

# Sofia position
- The open Sofia question is computed on the server from saved [[Qn:x]] markers (sofiaTurn in _shared/sofia.ts) and sent with each learner message; chat rewrites the saved markers with fixSofiaTags, so the model never decides which question an answer belongs to.
- The Sofia reveal is written by the server (sofiaReveal/sofiaDirectReply in _shared/sofia-trilha.ts, with scoring), never by the model: a lettered 6th answer skips the model, and six saved answers without [[RESULTADO:xx]] reveal on the next message. First saved marker per question wins.
- Sofia replies during the questions are buffered and checked with ensureSofiaQuestion (SOFIA_QUESTIONS in _shared/sofia.ts mirrors the question text in the Sofia prompt; change both together); a plain "sim" right after the server reveal is confirmed by sofiaConfirmReply, so the trail tag never depends on the model there.


# Sofia complete diagnosis (new)
- Keep Sofia's new questionnaire, state transitions and scoring in pure server-only sofia-diag.ts / sofia-score.ts, so tests exercise the same rules as chat and the model cannot choose the open question or trail.
- Store the new Sofia state and confirmed summary in sofia_diagnostics; reserve/commit turns through server-only RPCs, so concurrent replies cannot replace the first answer and state/messages/trail save atomically.
- Open the new Sofia through open-sofia, keep every old session readable by its owner, and choose trail definitions per project through get-trilhas; sofia-lifecycle.ts preserves learners who already talked to the old Sofia or Clara.
- The release to all learners is three server settings (MELHORIAS=todas, PROMPT_PONTE=todas, SOFIA_NOVA=on; back to test: teste, teste, admin), never a code change; new trails remain inactive in SOFIA_TRILHAS until their specialists are ready.
- The new Sofia is for new projects only: precisaSofiaNova (sofia-lifecycle.ts) keeps a project that has a trail or already answered the old Sofia on the old flow, so opening the gate never restarts a learner.

# Prompt-ponte
- Keep the bridge-prompt rules (PROMPT_PONTE gate, specialist list, block parsing, stream filter, fixed sections, saved marker) in _shared/prompt-ponte.ts as pure functions, so chat, get-trilhas, the Chat screen and Vitest share one code path and a specialist's prompt changes only when the gate is on.
- The specialist fills labelled briefing fields and the system assembles the first-person prompt (lerBriefing/montarPromptPonte), capping each list item to a title plus one short line, so the model cannot put written material or its own rules into the text the learner copies.
- "Prefiro receber aqui dentro" is a learner message (PONTE_MENSAGEM_DIRETA) saved in the conversation; the screen derives the choice and the e-book button from it, so it holds on any device.
- The prompt text lives only in bridge_prompts (server inserts; the learner may update just content and copied_at); the saved message keeps a short [[PROMPT_PONTE:id]] marker, so the block never reaches summaries or later model calls.
- Keep the bridge-prompt tester list in server-only _shared/ponte-teste.ts and match it against the verified token email (never the request body or the editable profile), so the list never ships in the browser bundle and being on it grants nothing but the bridge prompt.

# Test package (MELHORIAS)
- Gate every behaviour of the test package through melhoriasAtivas (_shared/melhorias.ts, MELHORIAS = off | teste | todas) with the tester checked by the verified token email, and pick the prompt through promptDaConta, so an account outside the gate gets byte-identical prompts, openings and summaries after any deploy.
- Keep robot prompts in chat/prompts.ts and the package texts (prompt patches, Aya search prompt, opening and summary requests) in server-only _shared/melhorias-prompts.ts; the screen imports only _shared/melhorias.ts, which holds no prompt text, so gated prompts never reach the public bundle.
- Patch an existing prompt through TROCAS as exact "today → new" pairs instead of editing chat/prompts.ts, so Vitest can prove each patch lands once and that the base prompts did not change.
- Generated openings are requested by the screen with abertura: true and written only by chat (once per empty conversation, fixed opening as fallback), so an opening never counts as a learner message nor repeats on reload.
- Aya's web search uses Anthropic's server tool only in ayaBuscaText; chat strips any link that came neither from the search nor from the conversation (conferirLinks) and appends the sources to the saved message, so later turns and summaries carry them as plain text.
- Partial summaries (agent_outputs.is_partial, covers_until) are written only by garantirResumosParciais and never mark progress; complete-agent overwrites them with the full summary.
- Robots signal a finished delivery with [[ETAPA_PRONTA]]; the format signal [[FORMATO:lira|noa|eron]] comes from Aya (or Talia in a project that kept her), and unlocking stays with complete-agent.
- Build a project's trail only through trilhaDoProjeto (_shared/trilha-defs.ts) with the variant fetchProjectProgress/get-trilhas read on the server (semTaliaNoProjeto, lerTaliaEFormato), so the screen, the unlock rule and the progress count use the same steps, and an account outside the gate never gets a variant.
- Name the next step only through proximaEtapa/rotuloConcluir (_shared/melhorias.ts): chat puts that name in the specialist's context (contextoProxima) and corrects a closing message that names another one, so the closing text and the button cannot disagree.
- Aya's closing rules that must not depend on the model (price the learner chose, format, all prices and links already found) live in pure _shared/aya-fechamento.ts; complete-agent prepends linhaDeFechamento to her summary and chat drops her delivery signal until format and price are closed.
- An Aya reply that stops at the output limit is continued once from the exact cut (paraContinuar) and, if still cut, trimmed with semCorteNoFim (_shared/aya-busca.ts), so a half link or half sentence is never shown or saved.
