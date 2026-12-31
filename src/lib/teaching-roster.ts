import type { Prisma } from "@prisma/client";
import { normalizeSection } from "@/lib/assignments";

export type AssignmentInput = {
  facultyKey?: string;
  facultyName: string;
  moduleName: string;
  moduleCode?: string;
  classType: string;
  section?: string;
  sections?: string[];
  createFaculty?: boolean;
};

export async function syncAssignments(tx: Prisma.TransactionClient, semesterId: string, rows: AssignmentInput[]) {
  const current = await tx.teachingAssignment.findMany({ where: { semesterId, retired: false } });
  const retained = new Set<string>();
  const identities = new Set<string>();
  for (const row of rows) {
    const sectionName = normalizeSection(row.section || row.sections?.[0] || "");
    const moduleName = row.moduleName.trim();
    const code = row.moduleCode?.trim() || "";
    const lecture = row.classType.includes("Lecture");
    const tutorial = row.classType.includes("Tutorial");
    const practical = row.classType.includes("Practical");
    if (!sectionName || !moduleName || !(lecture || tutorial || practical)) {
      throw new Error("Each assignment needs a section, module, and teaching type.");
    }
    const facultyName = row.facultyName.trim();
    const byId = row.facultyKey ? await tx.teacher.findUnique({ where: { id: row.facultyKey } }) : null;
    const matches = byId ? [byId] : await tx.teacher.findMany({
      where: { name: { equals: facultyName, mode: "insensitive" } }, take: 2
    });
    const teacher = !matches.length && row.createFaculty === true && !row.facultyKey && facultyName
      ? await tx.teacher.create({ data: { name: facultyName } })
      : matches.length === 1 && matches[0].active ? matches[0] : null;
    if (!teacher) throw new Error(`Choose active faculty from the Library for ${row.facultyName}.`);
    const section = await tx.section.upsert({
      where: { semesterId_name: { semesterId, name: sectionName } },
      create: { semesterId, name: sectionName }, update: {}
    });
    const module = await tx.module.upsert({
      where: { name_code: { name: moduleName, code } }, create: { name: moduleName, code }, update: {}
    });
    const identity = JSON.stringify([section.id, module.id, teacher.id]);
    if (identities.has(identity)) throw new Error("Duplicate teaching assignment.");
    identities.add(identity);
    const previous = current.find((item) => item.sectionId === section.id && item.moduleId === module.id && item.teacherId === teacher.id);
    if (previous && previous.lecture === lecture && previous.tutorial === tutorial && previous.practical === practical) {
      retained.add(previous.id);
      continue;
    }
    if (previous) await tx.teachingAssignment.update({ where: { id: previous.id }, data: { retired: true } });
    const created = await tx.teachingAssignment.create({ data: {
      semesterId, sectionId: section.id, moduleId: module.id, teacherId: teacher.id, lecture, tutorial, practical
    } });
    retained.add(created.id);
  }
  await tx.teachingAssignment.updateMany({
    where: { semesterId, retired: false, id: { notIn: [...retained] } }, data: { retired: true }
  });
}
