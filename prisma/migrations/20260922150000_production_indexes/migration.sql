-- Query indexes for student-section loading, report filters, and feedback aggregation.
CREATE INDEX "teaching_assignments_semesterId_sectionId_teacherId_idx"
  ON "teaching_assignments"("semesterId", "sectionId", "teacherId");
CREATE INDEX "teaching_assignments_semesterId_sectionId_moduleId_idx"
  ON "teaching_assignments"("semesterId", "sectionId", "moduleId");
CREATE INDEX "students_semesterId_sectionId_status_idx"
  ON "students"("semesterId", "sectionId", "status");
CREATE INDEX "feedback_submissions_studentId_semesterId_idx"
  ON "feedback_submissions"("studentId", "semesterId");
CREATE INDEX "feedback_submissions_semesterId_sectionId_assignmentId_idx"
  ON "feedback_submissions"("semesterId", "sectionId", "assignmentId");
CREATE INDEX "feedback_answers_questionId_idx"
  ON "feedback_answers"("questionId");
