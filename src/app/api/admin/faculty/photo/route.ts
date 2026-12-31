import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { readSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = readSession();
  if (!session || session.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    const facultyId = String(form.get("facultyId") || "").trim();
    const name = String(form.get("facultyName") || "").trim();
    if (!(file instanceof File) || (!name && !facultyId)) return NextResponse.json({ error: "Faculty name and image are required." }, { status: 400 });
    const formats: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };
    const extension = formats[file.type];
    if (!extension || file.size > 3 * 1024 * 1024) return NextResponse.json({ error: "Upload a JPEG, PNG, WebP, or GIF image smaller than 3 MB." }, { status: 400 });
    const existing = facultyId ? await prisma.teacher.findUnique({ where: { id: facultyId } }) : await prisma.teacher.findUnique({ where: { name } });
    if (!existing) return NextResponse.json({ error: "Faculty profile not found." }, { status: 404 });
    const filename = `${Date.now()}-${crypto.randomUUID()}${extension}`;
    const uploadDirectory = path.join(process.cwd(), "public", "uploads", "faculty");
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(path.join(uploadDirectory, filename), Buffer.from(await file.arrayBuffer()));
    const photoUrl = `/uploads/faculty/${filename}`;
    const teacher = await prisma.teacher.update({ where: { id: existing.id }, data: { photoUrl } });
    return NextResponse.json({ key: teacher.id, name: teacher.name, photoUrl });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not save the faculty photo." }, { status: 503 });
  }
}
