import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { parseTeachingAssignments } from "@/lib/csv";

export async function POST(request: Request) {
  const session = readSession();
  if (!session || session.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    const body = await request.json() as { content?: string; fallbackSections?: string[] };
    if (!body.content) return NextResponse.json({ error: "Choose an XLSX or CSV assignment file." }, { status: 400 });
    const assignments = parseTeachingAssignments(Buffer.from(body.content, "base64"), body.fallbackSections);
    const semesters = [...new Set(assignments.map((assignment) => assignment.sourceSemester).filter(Boolean))];
    return NextResponse.json({ assignments, count: assignments.length, semesters });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not read assignment file." }, { status: 400 });
  }
}
