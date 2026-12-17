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
