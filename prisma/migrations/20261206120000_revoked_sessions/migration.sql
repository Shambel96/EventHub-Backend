CREATE TABLE "revoked_sessions" (
    "id" TEXT PRIMARY KEY,
    "expiresAt" TIMESTAMP(3) NOT NULL
);

CREATE INDEX "revoked_sessions_expiresAt_idx" ON "revoked_sessions"("expiresAt");
