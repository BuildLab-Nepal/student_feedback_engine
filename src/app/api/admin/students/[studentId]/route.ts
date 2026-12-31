import { NextResponse } from "next/server";
import { hashPassword, isAllowedStudentEmail, readSession } from "@/lib/auth";
import { normalizeSection, normalizeSemester } from "@/lib/assignments";
import { withRoundLifecycle } from "@/lib/round-lifecycle";

const admin = () => readSession()?.role === "admin";
export async function PUT(request: Request, { params }: { params: { studentId: string } }) {
  if (!admin()) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try { return await withRoundLifecycle(async (tx) => { const body = await request.json() as { name?: string; email?: string; semester?: string; section?: string; active?: boolean; password?: string }; const current = await tx.student.findUnique({ where: { id: params.studentId }, include: { semester: true, section: true } }); if (!current) return NextResponse.json({ error: "Student not found." }, { status: 404 }); if (body.email && !isAllowedStudentEmail(body.email)) return NextResponse.json({ error: "Use an official college email address." }, { status: 400 }); const semesterName = normalizeSemester(body.semester || current.semester.name); const sectionName = normalizeSection(body.section ?? current.section.name); const sections = await tx.section.findMany({ where: { name: sectionName, ...(body.semester && semesterName !== current.semester.name ? { semester: { name: { equals: semesterName, mode: "insensitive" } } } : { semesterId: current.semesterId }) }, take: 2 }); const target = sections.length === 1 ? sections[0] : null; if (!target) return NextResponse.json({ error: `${sectionName} does not belong to ${semesterName}.` }, { status: 400 }); const student = await tx.student.update({ where: { id: current.id }, data: { name: body.name ?? current.name, email: body.email?.trim().toLowerCase() ?? current.email, semesterId: target.semesterId, sectionId: target.id, status: body.active === undefined ? current.status : body.active ? "ACTIVE" : "INACTIVE", ...(body.password ? { passwordHash: hashPassword(body.password) } : {}) }, include: { semester: true, section: true } }); return NextResponse.json({ ok: true, student: { id: student.id, _id: student.id, studentId: student.id, name: student.name, email: student.email, semester: student.semester.name, section: student.section.name, active: student.status === "ACTIVE" } }); }); } catch (error) { console.error(error); return NextResponse.json({ error: "Could not update student." }, { status: 503 }); }
}
export async function DELETE(_request: Request, { params }: { params: { studentId: string } }) {
  if (!admin()) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    await withRoundLifecycle((tx) => tx.student.update({ where: { id: params.studentId }, data: { status: "DROPPED" } }));
    return NextResponse.json({ ok: true, preservedFeedback: true });
  } catch {
    return NextResponse.json({ error: "Could not mark student as dropped." }, { status: 503 });
  }
}
