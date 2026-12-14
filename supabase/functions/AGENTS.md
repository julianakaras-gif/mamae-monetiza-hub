# Bulk welcome
- send-migration-welcome drains the queue by calling itself between small batches (rules in _shared/welcome-queue.ts, pure); the hourly schedule only restarts a broken chain, so no frequent polling is needed.

# Sofia position
- The open Sofia question is computed on the server from saved [[Qn:x]] markers (sofiaTurn in _shared/sofia.ts) and sent with each learner message; chat rewrites the saved markers with fixSofiaTags, so the model never decides which question an answer belongs to.
