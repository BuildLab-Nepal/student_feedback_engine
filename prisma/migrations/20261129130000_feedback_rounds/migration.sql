BEGIN;
CREATE TYPE "FeedbackRoundStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');
CREATE TABLE "feedback_rounds" (
  "id" TEXT PRIMARY KEY,
  "semesterId" TEXT NOT NULL REFERENCES "semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "number" INTEGER NOT NULL CHECK ("number" IN (1, 2)),
  "status" "FeedbackRoundStatus" NOT NULL DEFAULT 'DRAFT',
  "openedAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "eligibilityReconstructed" BOOLEAN NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX "feedback_rounds_semesterId_number_key" ON "feedback_rounds"("semesterId", "number");
CREATE UNIQUE INDEX "feedback_rounds_one_open_per_semester" ON "feedback_rounds"("semesterId") WHERE "status" = 'OPEN';
INSERT INTO "feedback_rounds" ("id", "semesterId", "number", "status", "eligibilityReconstructed")
SELECT 'round-1-' || "id", "id", 1,
  CASE WHEN "isOpen" THEN 'OPEN'::"FeedbackRoundStatus" ELSE 'CLOSED'::"FeedbackRoundStatus" END,
  "eligibilityReconstructed"
FROM "semesters";
INSERT INTO "feedback_rounds" ("id", "semesterId", "number")
SELECT 'round-2-' || "id", "id", 2 FROM "semesters";
CREATE TABLE "feedback_round_assignments" (
  "roundId" TEXT NOT NULL REFERENCES "feedback_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "assignmentId" TEXT NOT NULL REFERENCES "teaching_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "studentIds" TEXT[] NOT NULL,
  PRIMARY KEY ("roundId", "assignmentId")
);
INSERT INTO "feedback_round_assignments" ("roundId", "assignmentId", "studentIds")
SELECT r."id", a."id", a."frozenStudentIds"
FROM "teaching_assignments" a
JOIN "feedback_rounds" r ON r."semesterId" = a."semesterId" AND r."number" = 1
WHERE r."status" = 'CLOSED' AND (NOT a."retired" OR cardinality(a."frozenStudentIds") > 0
  OR EXISTS (SELECT 1 FROM "feedback_submissions" f WHERE f."assignmentId" = a."id"));
ALTER TABLE "feedback_submissions" ADD COLUMN "roundId" TEXT;
UPDATE "feedback_submissions" SET "roundId" = 'round-1-' || "semesterId";
ALTER TABLE "feedback_submissions" ALTER COLUMN "roundId" SET NOT NULL;
ALTER TABLE "feedback_submissions" ADD CONSTRAINT "feedback_submissions_roundId_fkey"
  FOREIGN KEY ("roundId") REFERENCES "feedback_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP INDEX "feedback_submissions_studentId_assignmentId_key";
CREATE UNIQUE INDEX "feedback_submissions_studentId_roundId_assignmentId_key" ON "feedback_submissions"("studentId", "roundId", "assignmentId");
CREATE INDEX "feedback_submissions_roundId_assignmentId_idx" ON "feedback_submissions"("roundId", "assignmentId");
ALTER TABLE "teaching_assignments" DROP COLUMN "frozenStudentIds";
ALTER TABLE "semesters" DROP COLUMN "eligibilityReconstructed";
COMMIT;
