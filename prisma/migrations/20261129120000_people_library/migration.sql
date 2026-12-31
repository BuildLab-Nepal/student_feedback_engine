ALTER TYPE "StudentStatus" ADD VALUE 'DROPPED';
CREATE TABLE "batches" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL UNIQUE);
ALTER TABLE "semesters" ADD COLUMN "batchId" TEXT REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN "eligibilityReconstructed" BOOLEAN NOT NULL DEFAULT false;
INSERT INTO "batches" ("id", "name")
SELECT 'legacy-' || "id", "name" || ' · ' || "academicYear" FROM "semesters";
UPDATE "semesters" SET "batchId" = 'legacy-' || "id", "eligibilityReconstructed" = NOT "isOpen";
DROP INDEX "semesters_name_key";
CREATE UNIQUE INDEX "semesters_batchId_name_key" ON "semesters" ("batchId", "name");
ALTER TABLE "teachers" ADD COLUMN "staffId" TEXT, ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
CREATE UNIQUE INDEX "teachers_staffId_key" ON "teachers" ("staffId");
ALTER TABLE "teaching_assignments" ADD COLUMN "retired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "frozenStudentIds" TEXT[] DEFAULT ARRAY[]::TEXT[] NOT NULL;
DROP INDEX "teaching_assignments_semesterId_sectionId_moduleId_teacherI_key";
CREATE UNIQUE INDEX "teaching_assignments_active_identity" ON "teaching_assignments"
  ("semesterId", "sectionId", "moduleId", "teacherId") WHERE NOT "retired";
ALTER TABLE "feedback_submissions" DROP CONSTRAINT "feedback_submissions_assignmentId_fkey";
ALTER TABLE "feedback_submissions" ADD CONSTRAINT "feedback_submissions_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "teaching_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
UPDATE "teaching_assignments" a SET "frozenStudentIds" = ARRAY(
  SELECT f."studentId" FROM "feedback_submissions" f WHERE f."assignmentId" = a."id"
  UNION
  SELECT s."id" FROM "students" s
  WHERE s."semesterId" = a."semesterId" AND s."sectionId" = a."sectionId" AND s."status" = 'ACTIVE'
    AND NOT EXISTS (SELECT 1 FROM "feedback_submissions" f WHERE f."semesterId" = a."semesterId" AND f."studentId" = s."id")
) FROM "semesters" semester WHERE semester."id" = a."semesterId" AND NOT semester."isOpen";
