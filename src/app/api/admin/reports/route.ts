import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { assignmentDetail, buildReport, detailedResponses, responseStatus, studentDetail } from "@/lib/reporting";

import { refreshRoundSchedules } from "@/lib/round-lifecycle";

export async function GET(request: Request) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    await refreshRoundSchedules();
    const params = new URL(request.url).searchParams;
    const key = params.get("key");
    const roundId = params.get("roundId");
    if (!key || !roundId) return NextResponse.json({ error: "Choose a semester and feedback round." }, { status: 400 });
    const formVersion = Number(params.get("formVersion")) || undefined;
    const assignmentId = params.get("assignmentId");
    if (assignmentId) { const detail = await assignmentDetail(assignmentId, key, roundId, formVersion); return detail ? NextResponse.json({ detail }) : NextResponse.json({ error: "Report row not found." }, { status: 404 }); }
    const studentDetailId = params.get("studentDetailId");
    if (studentDetailId) { const detail = await studentDetail(studentDetailId, key, roundId); return detail ? NextResponse.json({ studentDetail: detail }) : NextResponse.json({ error: "Student not found." }, { status: 404 }); }
    const filters = { key, roundId, section: params.get("section") || undefined, studentId: params.get("studentId") || undefined, teacher: params.get("teacher") || undefined, module: params.get("module") || undefined, teachingType: params.get("teachingType") || undefined, formVersion, status: responseStatus(params.get("status")) };
    if (params.get("view") === "detailed") {
      const page = Math.max(1, Number(params.get("page")) || 1);
      const pageSize = Math.min(100, Math.max(25, Number(params.get("pageSize")) || 25));
      const detailed = await detailedResponses(filters, page, pageSize);
      return detailed ? NextResponse.json(detailed) : NextResponse.json({ error: "Semester survey not found." }, { status: 404 });
    }
    const report = await buildReport(filters);
    return report ? NextResponse.json(report) : NextResponse.json({ error: "Semester survey not found." }, { status: 404 });
  } catch (error) { console.error(error); return NextResponse.json({ error: "Could not load report data." }, { status: 503 }); }
}
