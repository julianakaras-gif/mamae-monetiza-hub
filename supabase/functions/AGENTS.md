# Bulk welcome
- send-migration-welcome drains the queue by calling itself between small batches (rules in _shared/welcome-queue.ts, pure); the hourly schedule only restarts a broken chain, so no frequent polling is needed.
