// Runs the real route and report code against an in-memory stand-in for Prisma.
// No database is contacted. Needs Node 22.18+ (built-in TypeScript support).
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const src = new URL("../src/", import.meta.url);
const authStub = `
export const readSession = () => globalThis.__session;
export const hashPassword = (password) => "hashed:" + password;
export const isAllowedStudentEmail = (email) => /@example\\.edu$/.test(email);`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/lib/prisma") return { url: "data:text/javascript,export const prisma = globalThis.__prisma;", shortCircuit: true };
    if (specifier === "@/lib/auth") return { url: `data:text/javascript,${encodeURIComponent(authStub)}`, shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    if (specifier.startsWith("@/")) {
      const url = new URL(`${specifier.slice(2)}.ts`, src);
      if (existsSync(fileURLToPath(url))) return next(url.href, context);
    }
    if (/^\.\/[\w-]+$/.test(specifier) && context.parentURL?.startsWith(src.href)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  }
});

const semester = { id: "sem", key: "semester-5", name: "Semester 5", academicYear: "2026", isOpen: true, batch: null };
export const round = { id: "r1", semesterId: "sem", number: 1, status: "OPEN", scheduledStartAt: null, scheduledEndAt: null, eligibilityReconstructed: false };
semester.rounds = [round];
const teacher = { id: "t1", name: "Teacher One", active: true };
const module_ = { id: "m1", name: "Networks", code: "" };
const students = ["s1", "s2", "s3"].map((id) => ({ id, name: id, email: `${id}@example.test`, status: "ACTIVE", semesterId: "sem", sectionId: "sec", semester, section: { id: "sec", name: "A1" } }));
const baseAssignment = { id: "a1", semesterId: "sem", sectionId: "sec", teacherId: "t1", moduleId: "m1", retired: false, lecture: true, tutorial: false, practical: false };

export const db = { questions: [], submissions: [], answers: [] };
export function reset() { db.questions = []; db.submissions = []; db.answers = []; Object.assign(round, { status: "OPEN", scheduledEndAt: null }); }

let id = 0;
const withAnswers = (submission) => ({ ...submission, answers: db.answers.filter((answer) => answer.submissionId === submission.id).map((answer) => ({ ...answer, question: db.questions.find((question) => question.id === answer.questionId) })) });
const assignmentFor = (args) => {
  const version = args?.include?.submissions?.where?.formVersion;
  return { ...baseAssignment, teacher, module: module_, semester, section: { id: "sec", name: "A1", students: students.filter((student) => !db.submissions.some((item) => item.studentId === student.id)) }, roundAssignments: [], submissions: db.submissions.filter((item) => version === undefined || item.formVersion === version).map(withAnswers) };
};
const matches = (where) => (item) => Object.entries(where).every(([field, value]) => item[field] === value);
const prisma = {
  $queryRaw: async () => [{ now: new Date() }],
  feedbackRound: { findMany: async () => [], findFirst: async ({ where }) => where.id === round.id && (!where.status || where.status === round.status) ? { ...round, semester } : null },
  semester: { findUnique: async ({ where }) => where.key === semester.key ? semester : null },
  student: {
    findFirst: async ({ where }) => students.find((student) => student.id === where.id) ?? null,
    findMany: async () => students.map((student) => ({ ...student, submissions: db.submissions.filter((item) => item.studentId === student.id) }))
  },
  teachingAssignment: { findMany: async (args) => [assignmentFor(args)], findFirst: async (args) => args.where.id === "a1" ? assignmentFor(args) : null },
  feedbackQuestion: {
    findMany: async ({ where }) => db.questions.filter((question) => question.formVersion === where.formVersion).sort((a, b) => a.displayOrder - b.displayOrder),
    createMany: async ({ data }) => { for (const row of data) if (!db.questions.some((item) => item.formVersion === row.formVersion && item.displayOrder === row.displayOrder)) db.questions.push({ id: `q${++id}`, ...row }); }
  },
  feedbackSubmission: {
    findFirst: async ({ where }) => db.submissions.find(matches(where)) ?? null,
    findMany: async ({ where }) => db.submissions.filter(matches(where)).map((item) => ({ ...withAnswers(item), section: { id: "sec", name: "A1" } })),
    groupBy: async () => [...new Set(db.submissions.map((item) => item.formVersion))].map((formVersion) => ({ formVersion })),
    create: async ({ data }) => { const row = { id: `submission${++id}`, submittedAt: new Date("2026-12-29T00:00:00Z"), ...data }; db.submissions.push(row); return row; }
  },
  feedbackAnswer: { createMany: async ({ data }) => { db.answers.push(...data.map((row) => ({ id: `answer${++id}`, ...row }))); } },
  $transaction: async (run) => run(prisma)
};
globalThis.__prisma = prisma;

export const signIn = (session) => { globalThis.__session = session; };

/** Adds a response on the original Yes/No form, as the migration leaves it. */
export async function addOriginalResponse(studentId, yesCount, overall) {
  const { feedbackForm, QUESTION_MAX_MARKS } = await import("../src/lib/questions.ts");
  await prisma.feedbackQuestion.createMany({ data: feedbackForm(1).questions.map((question) => ({ formVersion: 1, displayOrder: Number(question.number), category: question.section, questionText: question.prompt, type: question.type, maxMarks: QUESTION_MAX_MARKS[question.type], required: question.required })) });
  const submission = await prisma.feedbackSubmission.create({ data: { studentId, assignmentId: "a1", roundId: "r1", semesterId: "sem", sectionId: "sec", formVersion: 1 } });
  const questions = await prisma.feedbackQuestion.findMany({ where: { formVersion: 1 } });
  await prisma.feedbackAnswer.createMany({ data: questions.filter((question) => question.type !== "text").map((question) => ({ submissionId: submission.id, questionId: question.id, rating: question.displayOrder === 17 ? overall : question.displayOrder <= yesCount ? 1 : 0, comment: null })) });
}
