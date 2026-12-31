import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { withRoundLifecycle } from "@/lib/round-lifecycle";

type Context = { params: { id: string } };

async function update(request: Request, { params }: Context, retire: boolean) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.surveyKey !== "string" || !body.surveyKey) {
    return NextResponse.json({ error: "Choose the assignment’s batch and semester." }, { status: 400 });
  }
  try {
    return await withRoundLifecycle(async (tx) => {
      const assignment = await tx.teachingAssignment.findFirst({
        where: { id: params.id, retired: false, semester: { key: body.surveyKey } }, include: { module: true }
      });
      if (!assignment) return NextResponse.json({ error: "This assignment has changed. Refresh the Library and try again." }, { status: 409 });
      if (retire) {
        await tx.teachingAssignment.update({ where: { id: assignment.id }, data: { retired: true } });
        return NextResponse.json({ ok: true });
      }
      const { sectionId, teacherId, moduleName, moduleCode, lecture, tutorial, practical } = body;
      if (typeof sectionId !== "string" || typeof teacherId !== "string" || typeof moduleName !== "string" ||
          !moduleName.trim() || typeof moduleCode !== "string" || typeof lecture !== "boolean" ||
          typeof tutorial !== "boolean" || typeof practical !== "boolean" || !(lecture || tutorial || practical)) {
        return NextResponse.json({ error: "Choose a section, faculty member, module, and at least one teaching type." }, { status: 400 });
      }
      const [section, teacher] = await Promise.all([
        tx.section.findFirst({ where: { id: sectionId, semesterId: assignment.semesterId } }),
        tx.teacher.findFirst({ where: { id: teacherId, active: true } })
      ]);
      if (!section || !teacher) return NextResponse.json({ error: "Choose a section in this batch and an active faculty member." }, { status: 400 });
      const name = moduleName.trim();
      const code = moduleCode.trim();
      if (sectionId === assignment.sectionId && teacherId === assignment.teacherId && name === assignment.module.name &&
          code === assignment.module.code && lecture === assignment.lecture && tutorial === assignment.tutorial &&
          practical === assignment.practical) return NextResponse.json({ ok: true });

      const module = await tx.module.upsert({ where: { name_code: { name, code } }, create: { name, code }, update: {} });
      const identity = { semesterId: assignment.semesterId, sectionId, teacherId, moduleId: module.id };
      const duplicate = await tx.teachingAssignment.findFirst({ where: { ...identity, retired: false, id: { not: assignment.id } } });
      if (duplicate) return NextResponse.json({ error: "That faculty member is already assigned to this module and section." }, { status: 409 });
      await tx.teachingAssignment.update({ where: { id: assignment.id }, data: { retired: true } });
      await tx.teachingAssignment.create({ data: { ...identity, lecture, tutorial, practical } });
      return NextResponse.json({ ok: true });
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not change this assignment. Refresh the Library and try again." }, { status: 409 });
  }
}

export function PATCH(request: Request, context: Context) {
  return update(request, context, false);
}

export function DELETE(request: Request, context: Context) {
  return update(request, context, true);
}
