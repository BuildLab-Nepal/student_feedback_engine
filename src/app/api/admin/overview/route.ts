import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { DEFAULT_SETTINGS } from "@/lib/questions";
import { currentAssignments } from "@/lib/roster";
import { prisma } from "@/lib/prisma";

import { refreshRoundSchedules } from "@/lib/round-lifecycle";

export async function GET() {
  const session = readSession();
  if (!session || session.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    await refreshRoundSchedules();
    const [semesters, students, submissions, recent] = await Promise.all([
      prisma.semester.findMany({ include: { batch: true, rounds: { orderBy: { number: "asc" } }, sections: true, assignments: { where: currentAssignments, include: { teacher: true, module: true, section: true } } }, orderBy: [{ name: "asc" }, { key: "asc" }] }),
      prisma.student.findMany({ include: { semester: true, section: true }, orderBy: { name: "asc" } }),
      prisma.feedbackSubmission.findMany({ distinct: ["studentId", "roundId"], select: { studentId: true, roundId: true } }),
      prisma.feedbackSubmission.findMany({ include: { student: true, round: true }, orderBy: { submittedAt: "desc" }, take: 6 })
    ]);
    const surveys = semesters.map((semester) => ({ batchName: semester.batch?.name, sections: semester.sections.map(({ name }) => name), rounds: semester.rounds, key: semester.key, semester: semester.name, academicYear: semester.academicYear, moduleName: semester.moduleName, moduleCode: semester.moduleCode, isOpen: semester.isOpen, faculty: [...new Set(semester.assignments.map((item) => item.teacher.name))], assignments: semester.assignments.map((item) => ({ id: item.id, facultyKey: item.teacherId, facultyName: item.teacher.name, photoUrl: item.teacher.photoUrl || "", moduleName: item.module.name, moduleCode: item.module.code, classType: [item.lecture && "Lecture", item.tutorial && "Tutorial", item.practical && "Practical"].filter(Boolean).join(", "), section: item.section.name, sections: [item.section.name], sourceSemester: semester.name })) }));
    const survey = surveys[0] || { key: "active", ...DEFAULT_SETTINGS, isOpen: true, assignments: [] };
    const submittedPlacements = new Set(submissions.map((item) => `${item.studentId}:${item.roundId}`));
    const openRounds = new Map(semesters.map((semester) => [semester.id, semester.rounds.find((round) => round.status === "OPEN")?.id]));
    const studentRecords = students.map((student) => ({ id: student.id, _id: student.id, studentId: student.id, name: student.name, email: student.email, semester: student.semester.name, surveyKey: student.semester.key, submitted: submittedPlacements.has(`${student.id}:${openRounds.get(student.semesterId)}`), section: student.section.name, active: student.status === "ACTIVE" }));
    const currentStudents = students.filter((student) => student.status === "ACTIVE" && student.semester.key === survey.key);
    const currentCompleted = new Set(submissions.filter((item) => item.roundId === openRounds.get(semesters[0]?.id)).map((item) => item.studentId));
    const eligible = new Set([...currentStudents.map(({ id }) => id), ...currentCompleted]);
    return NextResponse.json({ survey, surveys, students: studentRecords, stats: { students: eligible.size, submissions: currentCompleted.size, completion: eligible.size ? Math.round(currentCompleted.size / eligible.size * 100) : 0 }, recent: recent.map((item) => ({ studentName: `${item.student.name} · Round ${item.round.number}`, studentEmail: item.student.email, submittedAt: item.submittedAt })) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "PostgreSQL database connection failed. Verify DATABASE_URL and redeploy." }, { status: 503 });
  }
}
