ALTER TABLE "feedback_rounds"
  ADD COLUMN "scheduledStartAt" TIMESTAMP(3),
  ADD COLUMN "scheduledEndAt" TIMESTAMP(3),
  ADD CONSTRAINT "feedback_rounds_valid_schedule" CHECK (
    "scheduledStartAt" IS NULL OR (
      "scheduledEndAt" IS NOT NULL AND "scheduledEndAt" > "scheduledStartAt"
      AND "scheduledEndAt" <= "scheduledStartAt" + INTERVAL '168 hours'
    )
  );
CREATE INDEX "feedback_rounds_status_scheduledStartAt_idx" ON "feedback_rounds" ("status", "scheduledStartAt");
CREATE INDEX "feedback_rounds_status_scheduledEndAt_idx" ON "feedback_rounds" ("status", "scheduledEndAt");
