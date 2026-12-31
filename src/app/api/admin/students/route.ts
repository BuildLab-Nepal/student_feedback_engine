import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { hashPassword, isAllowedStudentEmail, readSession } from "@/lib/auth";
import { parseStudentsCsv } from "@/lib/csv";
import { normalizeSection, normalizeSemester } from "@/lib/assignments";
import { prisma } from "@/lib/prisma";
import { withRoundLifecycle } from "@/lib/round-lifecycle";

const admin = () => readSession()?.role === "admin";
async function target(tx: Prisma.TransactionClient, semester: string, section: string) { const sections = await tx.section.findMany({ take: 2, where: { name: normalizeSection(section), semester: { name: { equals: normalizeSemester(semester), mode: "insensitive" } } } }); return sections.length === 1 ? sections[0] : null; }
const row = (student: { id: string; name: string; email: string; status: "ACTIVE" | "INACTIVE" | "DROPPED"; semester: { name: string }; section: { name: string } }) => ({ id: student.id, _id: student.id, studentId: student.id, name: student.name, email: student.email, semester: student.semester.name, section: student.section.name, active: student.status === "ACTIVE" });

export async function GET() {
  if (!admin()) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try { const students = await prisma.student.findMany({ include: { semester: true, section: true }, orderBy: { name: "asc" } }); return NextResponse.json({ students: students.map(row) }); } catch { return NextResponse.json({ error: "Could not load student records." }, { status: 503 }); }
}

export async function POST(request: Request) {
  if (!admin()) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    const body = await request.json() as { csv?: string; preview?: boolean; student?: { name: string; email: string; password?: string; semester?: string; section?: string; active?: boolean } };
    const records = body.student ? [{ ...body.student, row: 1 }] : parseStudentsCsv(body.csv || "");
    if (!records.length) return NextResponse.json({ error: "No student rows found." }, { status: 400 });
    const groups = Object.entries(records.reduce<Record<string, number>>((a, s) => { const k = `${s.semester} · ${normalizeSection(s.section || "")}`; a[k] = (a[k] || 0) + 1; return a; }, {})).map(([label, count]) => ({ label, count }));
    return await withRoundLifecycle(async (tx) => {
      const emails = records.map(({ email }) => String(email || "").trim().toLowerCase());
      const existing = await tx.student.findMany({ where: { email: { in: emails } }, select: { email: true } });
      const existingEmails = new Set(existing.map(({ email }) => email));
      const errors: string[] = [];
      const valid: { placement: { name: string; semesterId: string; sectionId: string }; email: string; password: string }[] = [];
      for (const [index, item] of records.entries()) {
        const email = emails[index];
        const name = String(item.name || "").trim();
        const semester = String(item.semester || "");
        const section = String(item.section || "");
        if (!name || !email || !semester || !section || !isAllowedStudentEmail(email)) {
          errors.push(`Row ${item.row}: Name, college email, semester, and section are required.`);
          continue;
        }
        const mapped = await target(tx, semester, section);
        if (!mapped) {
          errors.push(`Row ${item.row}: ${section} does not exist in ${semester}.`);
          continue;
        }
        const password = typeof item.password === "string" ? item.password : "";
        if (!existingEmails.has(email) && !password.trim()) {
          errors.push(`Row ${item.row}: Enter the new student's login password.`);
          continue;
        }
        existingEmails.add(email);
        valid.push({ email, password, placement: { name, sectionId: mapped.id, semesterId: mapped.semesterId } });
      }
      if (body.preview) return NextResponse.json({ ok: true, preview: { total: records.length, valid: valid.length, errors, groups } });
      if (errors.length) return NextResponse.json({ error: errors[0], errors }, { status: 400 });
      const savedEmails = new Set(existing.map(({ email }) => email));
      for (const { email, placement, password } of valid) {
        if (savedEmails.has(email)) await tx.student.update({ where: { email }, data: placement });
        else {
          await tx.student.create({ data: { ...placement, email, passwordHash: hashPassword(password) } });
          savedEmails.add(email);
        }
      }
      return NextResponse.json({ ok: true, imported: valid.length });
    });
  } catch (error) { console.error(error); return NextResponse.json({ error: "Could not import students." }, { status: 503 }); }
}
