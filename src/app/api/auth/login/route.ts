import { NextResponse } from "next/server";
import { isAllowedStudentEmail, safeEqual, setSession, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { role?: string; email?: string; password?: string; studentId?: string };
    const email = body.email?.trim().toLowerCase() || "";
    if (body.role === "admin") {
      const expectedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || "";
      const expectedPassword = process.env.ADMIN_PASSWORD || "";
      if (!expectedEmail || !expectedPassword || email !== expectedEmail || !safeEqual(body.password || "", expectedPassword)) {
        return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
      }
      setSession({ role: "admin", email });
      return NextResponse.json({ role: "admin", redirect: "/adminfeedback" });
    }

    if (!isAllowedStudentEmail(email)) {
      return NextResponse.json({ error: "Use your college email address." }, { status: 400 });
    }
    if (!body.password) {
      return NextResponse.json({ error: "Enter your password." }, { status: 400 });
    }
    const student = await prisma.student.findUnique({ where: { email } });
    if (!student || !verifyPassword(body.password, student.passwordHash)) return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    if (student.status !== "ACTIVE") return NextResponse.json({ error: "Your account is inactive. Please contact administration." }, { status: 403 });
    setSession({ role: "student", email, studentId: student.id, name: student.name });
    return NextResponse.json({ role: "student", redirect: "/student" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 503 });
  }
}
