import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withRoundLifecycle } from "@/lib/round-lifecycle";

export async function GET(_request: Request, { params }: { params: { key: string } }) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try { const survey = await prisma.semester.findUnique({ where: { key: params.key }, include: { assignments: true, students: true, submissions: true } }); if (!survey) return NextResponse.json({ error: "Survey setup not found." }, { status: 404 }); return NextResponse.json({ survey: { key: survey.key, semester: survey.name, academicYear: survey.academicYear }, stats: { students: survey.students.length, responses: survey.submissions.length, assignments: survey.assignments.length } }); } catch { return NextResponse.json({ error: "Could not load survey deletion details." }, { status: 503 }); }
}

export async function DELETE(request: Request, { params }: { params: { key: string } }) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  const confirmation = ((await request.json().catch(() => ({}))) as { confirmation?: string }).confirmation?.trim();
  if (confirmation !== "DELETE") return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });
  try {
    return await withRoundLifecycle(async (tx) => {
      const survey = await tx.semester.findUnique({
        where: { key: params.key }, include: { _count: { select: { students: true, submissions: true, rounds: { where: { status: { not: "DRAFT" } } } } } }
      });
      if (!survey) return NextResponse.json({ error: "Survey setup not found." }, { status: 404 });
      if (survey._count.students || survey._count.submissions || survey._count.rounds) {
        return NextResponse.json({ error: "This survey has roster or collection history and cannot be deleted." }, { status: 409 });
      }
      await tx.semester.delete({ where: { id: survey.id } });
      return NextResponse.json({ ok: true, deletedResponses: 0 });
    });
  } catch {
    return NextResponse.json({ error: "Could not delete the survey." }, { status: 409 });
  }
}
