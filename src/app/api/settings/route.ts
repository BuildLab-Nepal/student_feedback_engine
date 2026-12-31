import { NextResponse } from "next/server";
import { DEFAULT_SETTINGS } from "@/lib/questions";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try { const semester = await prisma.semester.findFirst({ orderBy: { name: "asc" } }); return NextResponse.json({ survey: semester ? { key: semester.key, semester: semester.name, academicYear: semester.academicYear, moduleName: semester.moduleName, moduleCode: semester.moduleCode, faculty: [], assignments: [], isOpen: semester.isOpen } : { key: "active", ...DEFAULT_SETTINGS, isOpen: true } }); } catch { return NextResponse.json({ survey: { key: "active", ...DEFAULT_SETTINGS, isOpen: true } }); }
}
