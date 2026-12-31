import type { StudentStatus } from "@prisma/client";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword, isAllowedStudentEmail, readSession } from "@/lib/auth";
import { canonicalSemester, parseRosterCsv } from "@/lib/csv";
import { normalizeSection } from "@/lib/assignments";
import { prisma } from "@/lib/prisma";
import { withRoundLifecycle } from "@/lib/round-lifecycle";
import { surveyLabel } from "@/lib/roster";

const studentsQuery = {
  select: { id: true, name: true, email: true, status: true, semesterId: true, sectionId: true },
  orderBy: { name: "asc" }
} as const;
const facultyQuery = {
  include: { assignments: {
    where: { retired: false },
    include: { semester: { include: { batch: true } }, section: true, module: true }
  } },
  orderBy: { name: "asc" }
} as const;
const sectionsQuery = {
  include: { semester: { include: { batch: true } } },
  orderBy: { name: "asc" }
} as const;

export async function GET() {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  const [students, faculty, sections, surveys] = await Promise.all([
    prisma.student.findMany(studentsQuery), prisma.teacher.findMany(facultyQuery), prisma.section.findMany(sectionsQuery),
    prisma.semester.findMany({ include: { batch: true }, orderBy: [{ name: "asc" }, { academicYear: "asc" }] })
  ]);
  return NextResponse.json({
    students,
    surveys: surveys.map((item) => ({ key: item.key, semester: item.name, label: surveyLabel(item) })),
    faculty: faculty.map(({ assignments, ...teacher }) => ({
      ...teacher,
      assignments: assignments.map((item) => ({
        id: item.id, teacherId: teacher.id, surveyKey: item.semester.key, survey: surveyLabel(item.semester),
        semester: item.semester.name, sectionId: item.sectionId, section: item.section.name,
        moduleName: item.module.name, moduleCode: item.module.code,
        lecture: item.lecture, tutorial: item.tutorial, practical: item.practical
      }))
    })),
    sections: sections.map((item) => ({ id: item.id, name: item.name, surveyKey: item.semester.key, survey: surveyLabel(item.semester) }))
  });
}

type Row = { row: number; fields: Record<string, string> };
type Change = { row: number; name: string; action: string; details: string };
class StalePreview extends Error {}

export async function POST(request: Request) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    const body = await request.json() as {
      kind: "students" | "faculty"; mode: "import" | "update"; csv?: string;
      records?: Record<string, string>[]; confirmation?: string;
      surveyKey?: string; defaultSection?: string; skipInvalid?: boolean;
    };
    if (!["students", "faculty"].includes(body.kind) || !["import", "update"].includes(body.mode)) {
      throw new Error("Choose a Library operation.");
    }
    const rows: Row[] = body.csv !== undefined ? parseRosterCsv(body.csv) :
      (body.records || []).map((fields, index) => ({ row: index + 1, fields }));
    if (!rows.length || rows.length > 1000) throw new Error("Provide between 1 and 1,000 rows.");
    const scoped = body.kind === "students" && body.mode === "import" && !!body.surveyKey;
    const allowed = body.kind === "students" ? ["id", "name", "email", "section_id", "status", "password"] :
      ["id", "name", "staff_id", "status"];
    if (scoped) allowed.push("section", "semester");
    const result = await withRoundLifecycle(async (tx) => {
      const survey = scoped ? await tx.semester.findUnique({ where: { key: body.surveyKey } }) : null;
      if (scoped && !survey) throw new Error("Save the survey before importing students.");
      const [students, faculty, sections] = await Promise.all([
        body.kind === "students" ? tx.student.findMany(studentsQuery) : [],
        body.kind === "faculty" ? tx.teacher.findMany(facultyQuery) : [],
        body.kind === "students" ? tx.section.findMany({ ...sectionsQuery, where: survey ? { semesterId: survey.id } : undefined }) : []
      ]);
      const changes: Change[] = [];
      const errors: string[] = [];
      const operations: { before: unknown; after: unknown; apply: () => Promise<unknown> }[] = [];
      const seen = new Set<string>();
      let duplicate = false;
      function unique(key: string) {
        if (seen.has(key)) {
          duplicate = true;
          throw new Error("Duplicate record or identifier in this upload.");
        }
      }
      for (const { row, fields: f } of rows) {
        try {
          if (Object.entries(f).some(([key, value]) => !allowed.includes(key) || typeof value !== "string")) {
            throw new Error("Unexpected column or value. Use the template.");
          }
          if (body.kind === "students") {
            const existing = body.mode === "update" ? students.find((item) => item.id === f.id) :
              students.find((item) => item.email.toLowerCase() === f.email?.trim().toLowerCase());
            if (body.mode === "update" && !existing) throw new Error("Unknown student ID.");
            if (existing) unique(`id:${existing.id}`);
            const email = f.email?.trim().toLowerCase() || existing?.email || "";
            unique(`email:${email}`);
            const name = f.name?.trim() || existing?.name || "";
            if (survey && f.semester && canonicalSemester(f.semester) !== survey.name) {
              throw new Error(`Semester "${f.semester}" does not match ${survey.name}.`);
            }
            const sectionById = sections.find((item) => item.id === (f.section_id || (!survey ? existing?.sectionId : undefined)));
            const sectionName = normalizeSection(f.section_id || f.section || body.defaultSection || "");
            // Section names (e.g. S261) are accepted when they identify exactly one section in scope.
            const sectionsByName = !sectionById && sectionName ? sections.filter((item) => normalizeSection(item.name) === sectionName) : [];
            const section = sectionById || (sectionsByName.length === 1 ? sectionsByName[0] : undefined);
            const status = f.status?.toUpperCase() || existing?.status || "ACTIVE";
            if (!name) throw new Error("Enter a student name.");
            if (!/^[^\s@]+@[^\s@]+$/.test(email) || !isAllowedStudentEmail(email)) throw new Error("Enter a valid college email.");
            if (!section || (survey && f.section && normalizeSection(f.section) !== normalizeSection(section.name))) {
              throw new Error(survey ? "Choose a section from this survey or enter its name in the file." :
                sectionsByName.length > 1 ? `Section ${sectionName} exists in more than one semester. Choose the batch and semester filter first, or use its section ID.` :
                  "Enter a valid section ID or section name.");
            }
            if (status !== "ACTIVE" && status !== "INACTIVE" && status !== "DROPPED") throw new Error("Use ACTIVE, INACTIVE, or DROPPED.");
            if (students.some((item) => item.id !== existing?.id && item.email.toLowerCase() === email)) throw new Error("Email belongs to another student.");
            if (existing && f.password && body.mode === "update") throw new Error("Use Reset password for existing students.");
            if (!existing && !f.password?.trim()) throw new Error("Enter the new student's login password.");
            const data = { name, email, status: status as StudentStatus, sectionId: section.id, semesterId: section.semesterId };
            const unchanged = existing && Object.entries(data).every(([key, value]) => existing[key as keyof typeof existing] === value);
            const rename = scoped && existing && existing.semesterId === section.semesterId && existing.sectionId === section.id &&
              existing.email === email && existing.status === status && existing.name !== name;
            if (existing && body.mode === "import" && !unchanged && !rename) throw new Error("Email already exists. Use Edit or Preview move in the Library.");
            const moved = existing && existing.sectionId !== section.id;
            if (existing) seen.add(`id:${existing.id}`);
            seen.add(`email:${email}`);
            const placement = `${surveyLabel(section.semester)} / ${section.name} · ${status}`;
            changes.push({ row, name, action: rename ? "Rename" : unchanged ? "Unchanged" : moved ? "Move" : existing ? "Update" : "Create", details: rename ? `Previous name: ${existing.name} · ${placement}` : placement });
            operations.push({ before: existing, after: { ...data, initialPassword: existing ? undefined : f.password }, apply: () => unchanged ?
              Promise.resolve() : existing ? tx.student.update({ where: { id: existing.id }, data }) :
                tx.student.create({ data: { ...data, passwordHash: hashPassword(f.password) } }) });
          } else {
            const staffId = f.staff_id?.trim().toUpperCase() || null;
            const existing = body.mode === "update" ? faculty.find((item) => item.id === f.id) :
              staffId ? faculty.find((item) => item.staffId === staffId) : undefined;
            if (body.mode === "update" && !existing) throw new Error("Unknown faculty ID.");
            if (existing) unique(`id:${existing.id}`);
            const name = f.name?.trim() || existing?.name || "";
            const status = f.status?.toUpperCase() || (existing?.active === false ? "INACTIVE" : "ACTIVE");
            if (!name || !["ACTIVE", "INACTIVE"].includes(status)) throw new Error("Enter a name and use ACTIVE or INACTIVE.");
            const data = { name, staffId: staffId || existing?.staffId || null, active: status === "ACTIVE" };
            unique(`name:${name.toLowerCase()}`);
            if (data.staffId) unique(`staff:${data.staffId}`);
            const nameMatch = faculty.find((item) => item.id !== existing?.id && item.name.toLowerCase() === name.toLowerCase());
            if (nameMatch && (staffId || nameMatch.staffId || body.mode !== "import" || nameMatch.active !== data.active)) {
              throw new Error("Name matches a Library record. Review the match and use Bulk update with its ID.");
            }
            if (faculty.some((item) => item.id !== existing?.id && !!data.staffId && item.staffId === data.staffId)) throw new Error("Staff ID belongs to another teacher.");
            if (!data.active && existing?.active && existing.assignments.some((item) => item.semester.isOpen)) {
              throw new Error("Replace or retire this teacher’s assignments in open surveys first.");
            }
            const unchanged = !!nameMatch || (existing && existing.name === name && existing.staffId === data.staffId && existing.active === data.active);
            if (existing && body.mode === "import" && !unchanged) throw new Error("Staff ID already exists. Use Bulk update.");
            if (existing) seen.add(`id:${existing.id}`);
            seen.add(`name:${name.toLowerCase()}`);
            if (data.staffId) seen.add(`staff:${data.staffId}`);
            changes.push({ row, name, action: unchanged ? "Unchanged" : existing ? "Update" : "Create", details: status });
            operations.push({ before: existing || nameMatch, after: data, apply: () => unchanged ? Promise.resolve() :
              existing ? tx.teacher.update({ where: { id: existing.id }, data }) : tx.teacher.create({ data }) });
          }
        } catch (error) {
          errors.push(`Row ${row}: ${error instanceof Error ? error.message : "Invalid data."}`);
        }
      }
      const canApply = operations.length > 0 && (!errors.length || (scoped && body.skipInvalid === true && !duplicate));
      const confirmation = createHash("sha256").update(JSON.stringify({
        kind: body.kind, mode: body.mode, surveyKey: body.surveyKey, defaultSection: body.defaultSection,
        skipInvalid: body.skipInvalid, changes, errors, operations: operations.map(({ before, after }) => [before, after])
      })).digest("hex");
      if (body.confirmation && (!canApply || body.confirmation !== confirmation)) throw new StalePreview();
      if (body.confirmation) for (const operation of operations) await operation.apply();
      return { changes, errors, confirmation: canApply ? confirmation : null, applied: !!body.confirmation };
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof StalePreview || (error && typeof error === "object" && "code" in error)) {
      return NextResponse.json({ error: "The Library changed or a conflict occurred. Preview the changes again." }, { status: 409 });
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not process Library changes." }, { status: 400 });
  }
}
