import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withRoundLifecycle } from "@/lib/round-lifecycle";
import { SEMESTERS } from "@/lib/questions";

const admin = () => readSession()?.role === "admin";
import { randomUUID } from "node:crypto";
import { currentAssignments, initialRounds } from "@/lib/roster";
import { syncAssignments, type AssignmentInput } from "@/lib/teaching-roster";
import type { FeedbackRound, Semester } from "@prisma/client";
async function view(semester: Semester & { batch: { name: string } | null; rounds: FeedbackRound[] }) {
  const assignments = await prisma.teachingAssignment.findMany({ where: { semesterId: semester.id, ...currentAssignments }, include: { section: true, teacher: true, module: true } });
  const sections = await prisma.section.findMany({ where: { semesterId: semester.id }, select: { name: true }, orderBy: { name: "asc" } });
  return { sections: sections.map(({ name }) => name), batchName: semester.batch?.name, rounds: semester.rounds, key: semester.key, semester: semester.name, academicYear: semester.academicYear, moduleName: semester.moduleName, moduleCode: semester.moduleCode, isOpen: semester.isOpen, faculty: [...new Set(assignments.map((a) => a.teacher.name))], assignments: assignments.map((a) => ({ id: a.id, facultyKey: a.teacherId, facultyName: a.teacher.name, photoUrl: a.teacher.photoUrl || "", moduleName: a.module.name, moduleCode: a.module.code, classType: [a.lecture && "Lecture", a.tutorial && "Tutorial", a.practical && "Practical"].filter(Boolean).join(", "), section: a.section.name, sections: [a.section.name], sourceSemester: semester.name })) };
}

export async function GET() {
  if (!admin()) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try { const records = await prisma.semester.findMany({ include: { batch: true, rounds: { orderBy: { number: "asc" } } }, orderBy: { name: "asc" } }); const surveys = await Promise.all(records.map(view)); return NextResponse.json({ surveys, survey: surveys[0] || null, semesters: SEMESTERS }); } catch { return NextResponse.json({ error: "Could not load survey settings." }, { status: 503 }); }
}

export async function PUT(request: Request) {
  if (!admin()) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    const body = await request.json() as {
      key?: string; semester?: string; batchName?: string; academicYear?: string;
      moduleName?: string; moduleCode?: string; isOpen?: boolean; sections?: string[];
      assignments?: AssignmentInput[]; expectedAssignmentIds?: string[];
    };
    const name = body.semester?.trim() || "";
    const batchName = body.batchName?.trim() || "";
    if (!SEMESTERS.includes(name) || !batchName) {
      return NextResponse.json({ error: "Choose a semester and enter a batch name." }, { status: 400 });
    }
    const semester = await withRoundLifecycle(async (tx) => {
      const current = body.key ? await tx.semester.findUniqueOrThrow({ where: { key: body.key }, include: { batch: true, rounds: { orderBy: { number: "asc" } } } }) : null;
      if (current && current.name !== name) throw new Error("An existing survey cannot change semester.");
      if (body.assignments) {
        if (!current) throw new Error("Save the survey before changing assignments.");
        const active = await tx.teachingAssignment.findMany({ where: { semesterId: current.id, ...currentAssignments }, select: { id: true } });
        if (JSON.stringify(active.map(({ id }) => id).sort()) !== JSON.stringify([...(body.expectedAssignmentIds || [])].sort())) {
          throw new Error("Assignments changed. Reload the survey before applying changes.");
        }
        await syncAssignments(tx, current.id, body.assignments);
        return current;
      }
      const batch = current?.batch
        ? await tx.batch.update({ where: { id: current.batch.id }, data: { name: batchName } })
        : await tx.batch.upsert({ where: { name: batchName }, create: { name: batchName }, update: {} });
      const details = {
        academicYear: body.academicYear || "", moduleName: body.moduleName || "", moduleCode: body.moduleCode || "",
        batchId: batch.id
      };
      const saved = current
        ? await tx.semester.update({ where: { id: current.id }, data: details, include: { batch: true, rounds: { orderBy: { number: "asc" } } } })
        : await tx.semester.create({ data: { ...details, key: randomUUID(), name, isOpen: false, rounds: { create: initialRounds } }, include: { batch: true, rounds: { orderBy: { number: "asc" } } } });
      for (const raw of body.sections || []) {
        const section = raw.trim().toUpperCase();
        if (section) await tx.section.upsert({
          where: { semesterId_name: { semesterId: saved.id, name: section } },
          create: { semesterId: saved.id, name: section }, update: {}
        });
      }
      return saved;
    });
    const surveys = await Promise.all((await prisma.semester.findMany({ include: { batch: true, rounds: { orderBy: { number: "asc" } } }, orderBy: { name: "asc" } })).map(view));
    return NextResponse.json({ survey: surveys.find((item) => item.key === semester.key), surveys });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error && !("code" in error) ? error.message : "Could not save survey. Check the batch and reload before retrying." }, { status: 409 });
  }
}
