import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { withRoundLifecycle } from "@/lib/round-lifecycle";

type Params = { params: { kind: string; id: string } };

async function removal(tx: Prisma.TransactionClient, kind: string, id: string) {
  if (kind === "students") {
    const student = await tx.student.findUnique({
      where: { id }, select: { name: true, status: true, _count: { select: { submissions: true } } }
    });
    if (!student) return null;
    const frozen = await tx.feedbackRoundAssignment.findFirst({
      where: { studentIds: { has: id } }, select: { roundId: true }
    });
    if (student._count.submissions || frozen) return {
      name: student.name, action: student.status === "DROPPED" ? "blocked" : "drop",
      detail: student.status === "DROPPED"
        ? "This dropped student is kept in the system because feedback or a frozen round roster depends on the record."
        : "This student is linked to feedback or a frozen round roster. Marking them dropped preserves that history and revokes feedback access."
    } as const;
    return { name: student.name, action: "delete", detail: "This permanently removes the student account and its Library record." } as const;
  }
  if (kind !== "faculty") return null;
  const teacher = await tx.teacher.findUnique({
    where: { id },
    select: { name: true, active: true, assignments: {
      select: { retired: true, semester: { select: { isOpen: true } }, _count: { select: { submissions: true, roundAssignments: true } } }
    } }
  });
  if (!teacher) return null;
  if (teacher.assignments.some((item) => !item.retired && item.semester.isOpen)) return {
    name: teacher.name, action: "blocked", detail: "Replace or retire this faculty member’s assignments in open rounds before removing them."
  } as const;
  const hasCurrent = teacher.assignments.some((item) => !item.retired);
  const hasHistory = teacher.assignments.some((item) => item._count.submissions || item._count.roundAssignments);
  if (hasCurrent || hasHistory) return {
    name: teacher.name, action: teacher.active ? "deactivate" : "blocked",
    detail: hasHistory
      ? teacher.active
        ? "Feedback or frozen assignment records depend on this faculty member. Deactivating preserves those records."
        : "This inactive faculty member is kept because feedback or frozen assignment records depend on the profile."
      : "This faculty member still has teaching assignments. Deactivate them or retire the assignments before permanently deleting the profile."
  } as const;
  return {
    name: teacher.name, action: "delete",
    detail: "This permanently removes the faculty profile and any retired assignments without feedback history."
  } as const;
}

async function handle({ params }: Params, confirmed?: string) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    return await withRoundLifecycle(async (tx) => {
      const plan = await removal(tx, params.kind, params.id);
      if (!plan) return NextResponse.json({ error: "Library record not found." }, { status: 404 });
      if (!confirmed) return NextResponse.json(plan);
      if (confirmed !== plan.action || plan.action === "blocked") {
        return NextResponse.json({ ...plan, error: "This record’s removal options changed. Review the current option below." }, { status: 409 });
      }

      const where = { id: params.id };
      if (plan.action === "drop") await tx.student.update({ where, data: { status: "DROPPED" } });
      else if (plan.action === "deactivate") await tx.teacher.update({ where, data: { active: false } });
      else if (params.kind === "students") await tx.student.delete({ where });
      else {
        await tx.teachingAssignment.deleteMany({
          where: { teacherId: params.id, retired: true, submissions: { none: {} }, roundAssignments: { none: {} } }
        });
        await tx.teacher.delete({ where });
      }
      return NextResponse.json({ ok: true, action: plan.action });
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not remove this person. Refresh the Library and try again." }, { status: 409 });
  }
}

export function GET(_request: Request, context: Params) {
  return handle(context);
}

export async function POST(request: Request, context: Params) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || !["delete", "drop", "deactivate"].includes(body.action)) {
    return NextResponse.json({ error: "Choose a removal action to confirm." }, { status: 400 });
  }
  return handle(context, body.action);
}
