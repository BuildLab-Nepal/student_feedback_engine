import { currentAssignments, roundLabel, surveyLabel } from "@/lib/roster";
import { prisma } from "@/lib/prisma";
import { CURRENT_FORM, FEEDBACK_FORMS, feedbackForm } from "@/lib/questions";
import { scoreResponses, scoreTotals, summarizeRatings } from "@/lib/scoring";

export type ResponseStatus = "all" | "completed" | "incomplete" | "not_started";
export type ReportFilters = { key: string; roundId: string; section?: string; studentId?: string; teacher?: string; module?: string; teachingType?: string; formVersion?: number; status?: ResponseStatus };
const teachingTypes = (assignment: { lecture: boolean; tutorial: boolean; practical: boolean }): string[] => [assignment.lecture ? "L" : "", assignment.tutorial ? "T" : "", assignment.practical ? "P" : ""].filter(Boolean);

/** Marks from different form versions are never combined: each report covers one
 * version, defaulting to the newest one that has responses in the round. */
async function resolveFormVersion(roundId: string, requested?: number) {
  const used = await prisma.feedbackSubmission.groupBy({ by: ["formVersion"], where: { roundId } });
  const versions = used.map((item) => item.formVersion).sort((a, b) => b - a);
  const form = feedbackForm(requested && FEEDBACK_FORMS.some((item) => item.version === requested) ? requested : versions[0] ?? CURRENT_FORM.version);
  return { form, formVersions: versions.map((version) => ({ version, label: feedbackForm(version).label })) };
}

/** Eligibility and participation count every submission in the round; marks use only one form's. */
const onForm = <T extends { formVersion: number }>(submissions: T[], version: number) => submissions.filter((submission) => submission.formVersion === version);

export function studentResponseStatus(assignedReviews: number, completedReviews: number) {
  if (completedReviews === 0) return "Not Started";
  if (assignedReviews > 0 && completedReviews === assignedReviews) return "Completed";
  return "Incomplete";
}

export function responseStatus(value: string | null): ResponseStatus {
  return value === "completed" || value === "incomplete" || value === "not_started" ? value : "all";
}

function matchesResponseStatus(status: string, filter: ResponseStatus | undefined) {
  return !filter || filter === "all" || (filter === "completed" && status === "Completed") || (filter === "incomplete" && status === "Incomplete") || (filter === "not_started" && status === "Not Started");
}

type EligibilityAssignment = {
  retired: boolean;
  teacher: { active: boolean };
  roundAssignments: { studentIds: string[] }[];
  submissions: { studentId: string }[];
  section: { students: { id: string }[] };
};

function eligibleStudentIds(assignment: EligibilityAssignment, open: boolean) {
  const current = !open ? (assignment.roundAssignments[0]?.studentIds || []) : assignment.retired || !assignment.teacher.active ? [] : assignment.section.students.map(({ id }) => id);
  return [...new Set([...current, ...assignment.submissions.map(({ studentId }) => studentId)])];
}

async function getRound(key: string, roundId: string) {
  return prisma.feedbackRound.findFirst({
    where: { id: roundId, semester: { key } },
    include: { semester: { include: { batch: true } } }
  });
}

function assignmentScope(round: { id: string; status: string }) {
  return round.status === "CLOSED"
    ? { roundAssignments: { some: { roundId: round.id } } }
    : { OR: [currentAssignments, { submissions: { some: { roundId: round.id } } }] };
}

export async function buildReport(filters: ReportFilters) {
  const round = await getRound(filters.key, filters.roundId);
  if (!round) return null;
  const { semester } = round;
  const roundId = round.id;
  const label = `${surveyLabel(semester)} · ${roundLabel(round.number)}`;
  const isLive = round.status !== "CLOSED";
  const { form, formVersions } = await resolveFormVersion(roundId, filters.formVersion);
  const sectionWhere = filters.section ? { name: filters.section } : {};
  const assignmentWhere = { semesterId: semester.id, section: sectionWhere, ...(filters.teacher ? { teacher: { name: filters.teacher } } : {}), ...(filters.module ? { module: { name: filters.module } } : {}) };
  const assignments = await prisma.teachingAssignment.findMany({
    where: { ...assignmentWhere, ...assignmentScope(round) },
    include: {
      teacher: true, module: true, roundAssignments: { where: { roundId } },
      section: { include: { students: { where: { semesterId: semester.id, status: "ACTIVE", submissions: { none: { roundId } } }, select: { id: true } } } },
      submissions: { where: { roundId }, include: { answers: true } }
    },
    orderBy: [{ section: { name: "asc" } }, { teacher: { name: "asc" } }]
  });
  const filteredAssignments = filters.teachingType ? assignments.filter((assignment) => teachingTypes(assignment).includes(filters.teachingType!)) : assignments;
  const targetsByStudent = new Map<string, typeof assignments>();
  for (const assignment of filteredAssignments) {
    for (const studentId of eligibleStudentIds(assignment, isLive)) {
      const targets = targetsByStudent.get(studentId) || [];
      targets.push(assignment);
      targetsByStudent.set(studentId, targets);
    }
  }
  const allStudents = await prisma.student.findMany({
    where: { OR: [
      { id: { in: [...targetsByStudent.keys()] } },
      ...(isLive ? [{ semesterId: semester.id, status: "ACTIVE" as const, submissions: { none: { roundId } },
        ...(filters.section ? { section: { name: filters.section } } : {}) }] : [])
    ] },
    include: { section: true, submissions: { where: { roundId }, select: { assignmentId: true, submittedAt: true } } },
    orderBy: { name: "asc" }
  });
  const students = filters.studentId ? allStudents.filter(({ id }) => id === filters.studentId) : allStudents;
  const teacherRows = filteredAssignments.map((assignment) => {
    return { assignmentId: assignment.id, teacher: assignment.teacher.name, semester: label, section: assignment.section.name, subject: assignment.module.name, teachingTypes: teachingTypes(assignment), totalStudents: eligibleStudentIds(assignment, isLive).length, ...scoreResponses(onForm(assignment.submissions, form.version), form.maxMarks) };
  });
  const allStudentRows = students.map((student) => {
    const targets = targetsByStudent.get(student.id) || [];
    const targetIds = new Set(targets.map((assignment) => assignment.id));
    const completed = student.submissions.filter((submission) => targetIds.has(submission.assignmentId));
    const progress = targets.length ? (completed.length / targets.length) * 100 : 0;
    const latest = completed.reduce<Date | null>((date, submission) => !date || submission.submittedAt > date ? submission.submittedAt : date, null);
    const first = completed.reduce<Date | null>((date, submission) => !date || submission.submittedAt < date ? submission.submittedAt : date, null);
    return { studentId: student.id, name: student.name, email: student.email, semester: label, section: targets[0]?.section.name || student.section.name, assignedReviews: targets.length, completedReviews: completed.length, progress, status: studentResponseStatus(targets.length, completed.length), submittedAt: latest?.toISOString() || null, firstResponseAt: first?.toISOString() || null, lastResponseAt: latest?.toISOString() || null };
  });
  const studentRows = allStudentRows.filter((student) => matchesResponseStatus(student.status, filters.status));
  const totalMarks = teacherRows.reduce((sum, row) => sum + row.totalMarks, 0);
  const maximumMarks = teacherRows.reduce((sum, row) => sum + row.maximumMarks, 0);
  const completedStudents = studentRows.filter((row) => row.status === "Completed").length;
  return { semester: { key: semester.key, name: label, academicYear: semester.academicYear, eligibilityReconstructed: round.eligibilityReconstructed }, formVersion: form.version, formVersions, filters, options: { sections: [...new Set(assignments.map((item) => item.section.name))].sort(), teachers: [...new Set(assignments.map((item) => item.teacher.name))].sort(), modules: [...new Set(assignments.map((item) => item.module.name))].sort(), students: allStudents.map((row) => ({ id: row.id, name: row.name, section: targetsByStudent.get(row.id)?.[0]?.section.name || row.section.name })) }, teacherRows, studentRows, teacherSummary: { teachers: new Set(teacherRows.map((row) => row.teacher)).size, sections: new Set(teacherRows.map((row) => row.section)).size, eligibleEvaluations: teacherRows.reduce((sum, row) => sum + row.totalStudents, 0), responses: teacherRows.reduce((sum, row) => sum + row.responses, 0), responseRate: teacherRows.reduce((sum, row) => sum + row.totalStudents, 0) ? teacherRows.reduce((sum, row) => sum + row.responses, 0) / teacherRows.reduce((sum, row) => sum + row.totalStudents, 0) * 100 : 0, score: maximumMarks ? totalMarks / maximumMarks * 100 : 0 }, studentSummary: { total: studentRows.length, completed: completedStudents, incomplete: studentRows.filter((row) => row.status === "Incomplete").length, notStarted: studentRows.filter((row) => row.status === "Not Started").length, completionRate: studentRows.length ? completedStudents / studentRows.length * 100 : 0 } };
}

export async function detailedResponses(filters: ReportFilters, page = 1, pageSize = 25) {
  const round = await getRound(filters.key, filters.roundId);
  if (!round) return null;
  const { semester } = round;
  const roundId = round.id;
  const label = `${surveyLabel(semester)} · ${roundLabel(round.number)}`;
  const { form, formVersions } = await resolveFormVersion(roundId, filters.formVersion);
  const questions = await prisma.feedbackQuestion.findMany({ where: { formVersion: form.version }, orderBy: { displayOrder: "asc" } });
  const assignments = await prisma.teachingAssignment.findMany({ where: { semesterId: semester.id, ...assignmentScope(round), ...(filters.section ? { section: { name: filters.section } } : {}), ...(filters.teacher ? { teacher: { name: filters.teacher } } : {}), ...(filters.module ? { module: { name: filters.module } } : {}) }, include: { teacher: true, module: true, section: true, submissions: { where: { roundId, formVersion: form.version }, include: { answers: true } } } });
  const selected = filters.teachingType ? assignments.filter((assignment) => teachingTypes(assignment).includes(filters.teachingType!)) : assignments;
  const rows = selected.flatMap((assignment) => assignment.submissions.map((submission) => {
    const answers = new Map(submission.answers.map((answer) => [answer.questionId, answer]));
    return { responseId: `RSP-${round.number}-${semester.name.replace(/\s+/g, "").toUpperCase()}-${assignment.section.name}-${submission.id.slice(-6).toUpperCase()}`, submissionId: submission.id, assignmentId: assignment.id, semester: label, section: assignment.section.name, teacher: assignment.teacher.name, subject: assignment.module.name, teachingTypes: teachingTypes(assignment), submittedAt: submission.submittedAt.toISOString(), answers: questions.map((question) => { const answer = answers.get(question.id); if (!answer) return ""; if (question.type === "text") return answer.comment || ""; if (question.type === "yesno") return answer.rating ? "Yes" : "No"; return answer.rating || ""; }) };
  })).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  const start = Math.max(0, (page - 1) * pageSize);
  return { semester: { name: label, academicYear: semester.academicYear }, formVersion: form.version, formVersions, questions: questions.map((question) => ({ id: question.id, order: question.displayOrder, text: question.questionText, type: question.type, maxMarks: question.maxMarks })), total: rows.length, page, pageSize, rows: rows.slice(start, start + pageSize), allRows: rows };
}

export async function questionSummary(filters: ReportFilters) {
  const detailed = await detailedResponses(filters, 1, Number.MAX_SAFE_INTEGER);
  if (!detailed) return null;
  const report = await buildReport(filters);
  if (!report) return null;
  const rows = report.teacherRows.flatMap((teacher) => detailed.questions.flatMap((question, index) => {
    if (question.type === "text") return [];
    const responses = detailed.allRows.filter((response) => response.assignmentId === teacher.assignmentId);
    const ratings = responses.map((response) => response.answers[index]).filter((value) => value !== "").map((value) => value === "Yes" ? 1 : value === "No" ? 0 : Number(value));
    const { responses: totalResponses, ...summary } = summarizeRatings(question.type, ratings);
    return [{ teacher: teacher.teacher, semester: teacher.semester, section: teacher.section, subject: teacher.subject, number: question.order, question: question.text, type: question.type, maxMarks: question.maxMarks, totalResponses, ...summary }];
  }));
  return rows;
}

/** Semester-wide management view: one weighted result per teacher, independent
 * of the section-by-section rows used in the interactive Teacher Review. */
export async function semesterTeacherAverages(key: string, roundId: string, formVersion?: number) {
  const round = await getRound(key, roundId);
  if (!round) return null;
  const { semester } = round;
  const label = `${surveyLabel(semester)} · ${roundLabel(round.number)}`;
  const isLive = round.status !== "CLOSED";
  const { form } = await resolveFormVersion(roundId, formVersion);
  const assignments = await prisma.teachingAssignment.findMany({
    where: { semesterId: semester.id, ...assignmentScope(round) },
    include: {
      teacher: true, module: true, roundAssignments: { where: { roundId } },
      section: { include: { students: { where: { semesterId: semester.id, status: "ACTIVE", submissions: { none: { roundId } } } } } },
      submissions: { where: { roundId }, include: { answers: true } }
    }
  });
  const grouped = new Map<string, { teacher: string; sections: Set<string>; subjects: Set<string>; types: Set<string>; students: Set<string>; responses: number; totalMarks: number }>();
  assignments.forEach((assignment) => {
    const item = grouped.get(assignment.teacherId) || { teacher: assignment.teacher.name, sections: new Set<string>(), subjects: new Set<string>(), types: new Set<string>(), students: new Set<string>(), responses: 0, totalMarks: 0 };
    item.sections.add(assignment.section.name); item.subjects.add(assignment.module.name); teachingTypes(assignment).forEach((type) => item.types.add(type)); eligibleStudentIds(assignment, isLive).forEach((id) => item.students.add(id)); const score = scoreResponses(onForm(assignment.submissions, form.version), form.maxMarks); item.responses += score.responses; item.totalMarks += score.totalMarks; grouped.set(assignment.teacherId, item);
  });
  return { semester: { name: label, academicYear: semester.academicYear, eligibilityReconstructed: round.eligibilityReconstructed }, formVersion: form.version, rows: [...grouped.values()].sort((a, b) => a.teacher.localeCompare(b.teacher)).map((item) => ({ teacher: item.teacher, semester: label, sections: [...item.sections].sort().join(", "), subjects: [...item.subjects].sort().join(", "), teachingTypes: [...item.types].join(" "), totalStudents: item.students.size, ...scoreTotals(item.responses, item.totalMarks, form.maxMarks) })) };
}

export async function assignmentDetail(assignmentId: string, key: string, roundId: string, formVersion?: number) {
  const round = await getRound(key, roundId);
  if (!round) return null;
  const assignment = await prisma.teachingAssignment.findFirst({
    where: { id: assignmentId, semesterId: round.semesterId, ...assignmentScope(round) },
    include: {
      teacher: true, module: true, roundAssignments: { where: { roundId } },
      section: { include: { students: { where: { semesterId: round.semesterId, status: "ACTIVE", submissions: { none: { roundId } } } } } },
      submissions: { where: { roundId }, include: { answers: true } }
    }
  });
  if (!assignment) return null;
  const { form } = await resolveFormVersion(roundId, formVersion);
  const questions = await prisma.feedbackQuestion.findMany({ where: { formVersion: form.version }, orderBy: { displayOrder: "asc" } });
  const submissions = onForm(assignment.submissions, form.version);
  const { responses, averageMarks, percentage, remarks } = scoreResponses(submissions, form.maxMarks);
  const answers = submissions.flatMap((submission) => submission.answers);
  const eligible = eligibleStudentIds(assignment, round.status !== "CLOSED").length;
  return { teacher: assignment.teacher.name, module: assignment.module.name, semester: `${surveyLabel(round.semester)} · ${roundLabel(round.number)}`, section: assignment.section.name, teachingTypes: teachingTypes(assignment), eligibleStudents: eligible, responses, responseRate: eligible ? responses / eligible * 100 : 0, averageMarks, maxMarks: form.maxMarks, percentage, remarks, questions: responses ? questions.map((question) => {
    const given = answers.filter((answer) => answer.questionId === question.id);
    return { number: question.displayOrder, question: question.questionText, type: question.type, maxMarks: question.maxMarks, comments: given.flatMap((answer) => answer.comment ? [answer.comment] : []), ...summarizeRatings(question.type, given.map((answer) => answer.rating)) };
  }) : [] };
}

export async function studentDetail(studentId: string, key: string, roundId: string) {
  const round = await getRound(key, roundId);
  if (!round) return null;
  const { semester } = round;
  const label = `${surveyLabel(semester)} · ${roundLabel(round.number)}`;
  const student = await prisma.student.findUnique({
    where: { id: studentId }, include: { section: true, submissions: { where: { roundId } } }
  });
  if (!student) return null;
  const submitted = new Map(student.submissions.map((submission) => [submission.assignmentId, submission.submittedAt]));
  const placements = submitted.size ? { id: { in: [...submitted.keys()] } } : round.status === "CLOSED" ?
    { roundAssignments: { some: { roundId, studentIds: { has: studentId } } } } :
    student.status === "ACTIVE" && student.semesterId === semester.id ?
      { sectionId: student.sectionId, ...currentAssignments } : { id: { in: [] as string[] } };
  const assignments = await prisma.teachingAssignment.findMany({
    where: { semesterId: semester.id, ...placements }, include: { teacher: true, module: true, section: true },
    orderBy: [{ teacher: { name: "asc" } }, { module: { name: "asc" } }]
  });
  const completed = assignments.filter((assignment) => submitted.has(assignment.id)).length;
  return {
    name: student.name, email: student.email, semester: label,
    section: assignments[0]?.section.name || student.section.name,
    assignedReviews: assignments.length, completedReviews: completed,
    progress: assignments.length ? completed / assignments.length * 100 : 0,
    reviews: assignments.map((assignment) => ({
      teacher: assignment.teacher.name, module: assignment.module.name, teachingTypes: teachingTypes(assignment),
      status: submitted.has(assignment.id) ? "Completed" : "Not Started",
      submittedAt: submitted.get(assignment.id)?.toISOString() || null
    }))
  };
}
