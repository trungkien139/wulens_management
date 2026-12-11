-- Lets a write that was queued on a phone be sent again without being applied twice.
CREATE TABLE "IdempotencyKey" (
    "key" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "status" INTEGER,
    "body" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "IdempotencyKey_createdAt_idx" ON "IdempotencyKey"("createdAt");

-- Offline writes that the server refused when they were synced.
CREATE TABLE "SyncFailure" (
    "id" SERIAL NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "payload" JSONB,
    "queuedAt" TIMESTAMP(3),
    CONSTRAINT "SyncFailure_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SyncFailure_createdAt_idx" ON "SyncFailure"("createdAt");
