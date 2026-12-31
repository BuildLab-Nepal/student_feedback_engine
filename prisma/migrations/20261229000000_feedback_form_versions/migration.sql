-- Feedback form versions. Existing questions and submissions belong to version 1
-- (Yes/No form, 26 marks). No existing answer is changed or removed.
-- Version 2 questions are created by the application on the first submission, so
-- an empty database stays empty for the initial import check.

CREATE TYPE "QuestionType" AS ENUM ('yesno', 'likert', 'rating', 'text');

-- Defaults exist only to backfill current rows; they are dropped below so new
-- rows must always state their version.
ALTER TABLE "feedback_questions"
  ADD COLUMN "formVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "type" "QuestionType" NOT NULL DEFAULT 'yesno',
  ADD COLUMN "maxMarks" INTEGER NOT NULL DEFAULT 1;

UPDATE "feedback_questions" SET "type" = 'rating', "maxMarks" = 10 WHERE "displayOrder" = 17;
UPDATE "feedback_questions" SET "type" = 'text', "maxMarks" = 0 WHERE "displayOrder" > 17;

ALTER TABLE "feedback_questions"
  ALTER COLUMN "formVersion" DROP DEFAULT,
  ALTER COLUMN "type" DROP DEFAULT,
  ALTER COLUMN "maxMarks" DROP DEFAULT;

ALTER TABLE "feedback_submissions" ADD COLUMN "formVersion" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "feedback_submissions" ALTER COLUMN "formVersion" DROP DEFAULT;

-- Question numbers are unique within a form version.
DROP INDEX "feedback_questions_displayOrder_key";
CREATE UNIQUE INDEX "feedback_questions_formVersion_displayOrder_key"
  ON "feedback_questions"("formVersion", "displayOrder");
