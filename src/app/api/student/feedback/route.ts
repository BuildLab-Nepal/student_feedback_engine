import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { CURRENT_FORM, QUESTION_MAX_MARKS } from "@/lib/questions";
import { currentAssignments } from "@/lib/roster";
import { parseAnswers } from "@/lib/submission";
import { databaseTime, reconcileRounds, withRoundLifecycle } from "@/lib/round-lifecycle";

export async function POST(request: Request) {
  const session = readSession();
  if (!session?.studentId || session.role !== "student") return NextResponse.json({ error: "Please sign in as a student." }, { status: 401 });
  try {
    const { answers, formVersion, assignmentIds, roundId } = await request.json() as { answers?: Record<string, unknown>; formVersion?: number; assignmentIds?: string[]; roundId?: string };
    return await withRoundLifecycle(async (tx) => {
      const student = await tx.student.findFirst({ where: { id: session.studentId, status: "ACTIVE" }, include: { semester: true } });
      if (!student) return NextResponse.json({ error: "Student record not found." }, { status: 403 });
      const round = roundId ? await tx.feedbackRound.findFirst({
        where: { id: roundId, semesterId: student.semesterId, status: "OPEN" }
      }) : null;
      if (!round) return NextResponse.json({ error: "This feedback round is no longer open. Reload to see the current round." }, { status: 409 });
      const existingSubmission = await tx.feedbackSubmission.findFirst({ where: { studentId: student.id, roundId: round.id } });
      if (existingSubmission) return NextResponse.json({ error: "This feedback has already been submitted and can no longer be changed." }, { status: 403 });
      if (formVersion !== CURRENT_FORM.version) return NextResponse.json({ error: "The feedback form has been updated. Please reload this page and fill in the new form." }, { status: 409 });
      const assignments = await tx.teachingAssignment.findMany({ where: { semesterId: student.semesterId, sectionId: student.sectionId, ...currentAssignments } });
      const currentIds = new Set(assignments.map(({ id }) => id));
      if (!Array.isArray(assignmentIds) || new Set(assignmentIds).size !== currentIds.size || assignmentIds.some((id) => !currentIds.has(id))) {
        return NextResponse.json({ error: "Your roster or teaching assignments changed. Reload the page to open the latest survey." }, { status: 409 });
      }
      if (!assignments.length) return NextResponse.json({ error: "No teaching assignments are available for your section." }, { status: 400 });
      if (assignments.some((assignment) => !assignment.lecture && !assignment.tutorial && !assignment.practical)) return NextResponse.json({ error: "A teaching assignment is incomplete. Please contact administration." }, { status: 400 });
      const parsed = parseAnswers(CURRENT_FORM.questions, assignments.map(({ id }) => id), answers || {});
      if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
      let questions = await tx.feedbackQuestion.findMany({ where: { formVersion } });
      if (questions.length !== CURRENT_FORM.questions.length) {
        await tx.feedbackQuestion.createMany({ data: CURRENT_FORM.questions.map((question) => ({ formVersion, displayOrder: Number(question.number), category: question.section, questionText: question.prompt, type: question.type, maxMarks: QUESTION_MAX_MARKS[question.type], required: question.required })), skipDuplicates: true });
        questions = await tx.feedbackQuestion.findMany({ where: { formVersion } });
      }
      const byOrder = new Map(questions.map((question) => [question.displayOrder, question]));
      if (CURRENT_FORM.questions.some((question) => !byOrder.has(Number(question.number)))) return NextResponse.json({ error: "Feedback questions are not configured. Please contact administration." }, { status: 503 });
      const submittedAt = await databaseTime(tx);
      if (round.scheduledEndAt && submittedAt >= round.scheduledEndAt) {
        await reconcileRounds(tx, submittedAt);
        return NextResponse.json({ error: "This feedback round has closed. Reload to see the current round." }, { status: 409 });
      }
      for (const assignment of assignments) {
        const submission = await tx.feedbackSubmission.create({ data: { studentId: student.id, assignmentId: assignment.id, roundId: round.id, formVersion, submittedAt, semesterId: student.semesterId, sectionId: student.sectionId } });
        const answerRows = parsed.rows.filter((row) => row.assignmentId === assignment.id).map((row) => ({ submissionId: submission.id, questionId: byOrder.get(row.number)!.id, rating: row.rating, comment: row.comment }));
        await tx.feedbackAnswer.createMany({ data: answerRows });
      }
      return NextResponse.json({ ok: true });
    });
  } catch (error: unknown) { if (typeof error === "object" && error && "code" in error && (error as { code: string }).code === "P2002") return NextResponse.json({ error: "This feedback has already been submitted and can no longer be changed." }, { status: 403 }); if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ error: "The survey changed while submitting. Reload and try again." }, { status: 409 }); console.error(error); return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 503 }); }
}
