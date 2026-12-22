# Bulk welcome
- send-migration-welcome drains the queue by calling itself between small batches (rules in _shared/welcome-queue.ts, pure); the hourly schedule only restarts a broken chain, so no frequent polling is needed.

# Sofia position
- The open Sofia question is computed on the server from saved [[Qn:x]] markers (sofiaTurn in _shared/sofia.ts) and sent with each learner message; chat rewrites the saved markers with fixSofiaTags, so the model never decides which question an answer belongs to.
- The Sofia reveal is written by the server (sofiaReveal/sofiaDirectReply in _shared/sofia-trilha.ts, with scoring), never by the model: a lettered 6th answer skips the model, and six saved answers without [[RESULTADO:xx]] reveal on the next message. First saved marker per question wins.
- Sofia replies during the questions are buffered and checked with ensureSofiaQuestion (SOFIA_QUESTIONS in _shared/sofia.ts mirrors the question text in the Sofia prompt; change both together); a plain "sim" right after the server reveal is confirmed by sofiaConfirmReply, so the trail tag never depends on the model there.


# Sofia complete diagnosis (new)
- Keep Sofia's new questionnaire, state transitions and scoring in pure server-only sofia-diag.ts / sofia-score.ts, so tests exercise the same rules as chat and the model cannot choose the open question or trail.
- Store the new Sofia state and confirmed summary in sofia_diagnostics; reserve/commit turns through server-only RPCs, so concurrent replies cannot replace the first answer and state/messages/trail save atomically.
- Open the new Sofia through open-sofia, keep every old session readable by its owner, and choose trail definitions per project through get-trilhas; sofia-lifecycle.ts preserves learners who already passed Clara.
- Keep SOFIA_NOVA in admin-only mode until release is approved; new trails remain inactive in SOFIA_TRILHAS until their specialists are ready.

# Prompt-ponte
- Keep the bridge-prompt rules (PROMPT_PONTE gate, specialist list, block parsing, stream filter, fixed sections, saved marker) in _shared/prompt-ponte.ts as pure functions, so chat, get-trilhas, the Chat screen and Vitest share one code path and a specialist's prompt changes only when the gate is on.
- The specialist fills labelled briefing fields and the system assembles the first-person prompt (lerBriefing/montarPromptPonte), capping each list item to a title plus one short line, so the model cannot put written material or its own rules into the text the learner copies.
- "Prefiro receber aqui dentro" is a learner message (PONTE_MENSAGEM_DIRETA) saved in the conversation; the screen derives the choice and the e-book button from it, so it holds on any device.
- The prompt text lives only in bridge_prompts (server inserts; the learner may update just content and copied_at); the saved message keeps a short [[PROMPT_PONTE:id]] marker, so the block never reaches summaries or later model calls.
- Keep the bridge-prompt tester list in server-only _shared/ponte-teste.ts and match it against the verified token email (never the request body or the editable profile), so the list never ships in the browser bundle and being on it grants nothing but the bridge prompt.
