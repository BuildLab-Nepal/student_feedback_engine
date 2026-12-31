import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { currentAssignments, surveyLabel } from "@/lib/roster";
import { prisma } from "@/lib/prisma";

import { collectionStatus, refreshRoundSchedules } from "@/lib/round-lifecycle";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const session = readSession();
  if (!session?.studentId || session.role !== "student") return NextResponse.json({ error: "Please sign in as a student." }, { status: 401 });
  try {
    await refreshRoundSchedules();
    const student = await prisma.student.findFirst({ where: { id: session.studentId, status: "ACTIVE" }, include: { semester: { include: { batch: true, rounds: { orderBy: { number: "asc" } } } }, section: true } });
    if (!student) return NextResponse.json({ error: "Your account is inactive. Please contact administration." }, { status: 403 });
    const requested = new URL(request.url).searchParams.get("roundId");
    const completed = await prisma.feedbackSubmission.findMany({
      where: { studentId: student.id, semesterId: student.semesterId },
      distinct: ["roundId"], select: { roundId: true }
    });
    const submittedIds = new Set(completed.map(({ roundId }) => roundId));
    const rounds = student.semester.rounds.map((round) => ({ id: round.id, number: round.number, status: collectionStatus(round), scheduledStartAt: round.scheduledStartAt, scheduledEndAt: round.scheduledEndAt, submitted: submittedIds.has(round.id) }));
    const open = rounds.find((round) => round.status === "OPEN");
    const selected = requested
      ? rounds.find((round) => round.id === requested && (round.status === "OPEN" || round.submitted))
      : open || rounds.filter((round) => round.submitted).at(-1);
    if (requested && !selected) return NextResponse.json({ error: "This round is unavailable." }, { status: 404 });
    const submissions = selected ? await prisma.feedbackSubmission.findMany({
      where: { studentId: student.id, roundId: selected.id },
      include: { answers: { include: { question: true } }, section: true }, orderBy: { submittedAt: "asc" }
    }) : [];
    const section = submissions[0]?.section.name || student.section.name;
    const assignments = selected ? await prisma.teachingAssignment.findMany({
      where: submissions.length ? { id: { in: submissions.map((item) => item.assignmentId) } }
        : { semesterId: student.semesterId, sectionId: student.sectionId, ...currentAssignments },
      include: { teacher: true, module: true }, orderBy: { id: "asc" }
    }) : [];
    const survey = {
      key: student.semester.key, semester: surveyLabel(student.semester), academicYear: student.semester.academicYear,
      moduleName: student.semester.moduleName, moduleCode: student.semester.moduleCode, isOpen: selected?.status === "OPEN", roundId: selected?.id, roundNumber: selected?.number,
      faculty: assignments.map((item) => item.teacher.name),
      assignments: assignments.map((item) => ({
        id: item.id, facultyKey: item.teacherId, facultyName: item.teacher.name, photoUrl: item.teacher.photoUrl || "",
        moduleName: item.module.name, moduleCode: item.module.code,
        classType: [item.lecture && "Lecture", item.tutorial && "Tutorial", item.practical && "Practical"].filter(Boolean).join(", "),
        section, sections: [section]
      }))
    };
    const submittedAnswers = Object.fromEntries(submissions.flatMap((submission) => submission.answers.map((answer) => [`${answer.question.displayOrder}_${submission.assignmentId}`, answer.comment ?? (answer.question.type === "yesno" ? answer.rating ? "yes" : "no" : String(answer.rating))])));
    return NextResponse.json({ student: { id: student.id, studentId: student.id, name: student.name, email: student.email, semester: surveyLabel(student.semester), section }, survey, rounds, submitted: submissions.length > 0, submittedAt: submissions.at(-1)?.submittedAt ?? null, submittedFormVersion: submissions.at(-1)?.formVersion ?? null, submittedAnswers });
  } catch (error) { console.error(error); return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 503 }); }
}
