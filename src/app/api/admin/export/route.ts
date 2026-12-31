import { BRANDING } from "@/lib/branding";
import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { readSession } from "@/lib/auth";
import { CURRENT_FORM, LIKERT_LABELS } from "@/lib/questions";
import { buildReport, detailedResponses, questionSummary, responseStatus, semesterTeacherAverages } from "@/lib/reporting";

const teacherHeaders = ["Teacher", "Semester", "Section", "Subject", "Teaching Type", "Total Students", "Responses", "Response Rate", "Total Marks", "Maximum Marks", "Average Marks", "Percentage", "Remarks"];
const studentHeaders = ["Student Name", "Email", "Semester", "Section", "Assigned Reviews", "Completed Reviews", "Progress %", "Status", "First Response At", "Last Response At"];

function styleSheet(sheet: XLSX.WorkSheet, columns: number, widths: number[]) {
  sheet["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { c: 0, r: 0 }, e: { c: columns - 1, r: Math.max(1, XLSX.utils.decode_range(sheet["!ref"] || "A1").e.r) } }) };
  sheet["!freeze"] = { xSplit: 0, ySplit: 1 };
  sheet["!cols"] = widths.map((wch) => ({ wch }));
  for (let column = 0; column < columns; column += 1) {
    const cell = sheet[XLSX.utils.encode_cell({ r: 0, c: column })];
    if (cell) cell.s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "B62025" } }, alignment: { horizontal: "center", vertical: "center", wrapText: true } };
  }
  sheet["!rows"] = [{ hpt: 34 }];
}

function addEligibilityNote(workbook: XLSX.WorkBook, reconstructed: boolean) {
  if (!reconstructed) return;
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Eligibility totals"],
    ["Reconstructed from available roster and submission records."]
  ]), "Report Notes");
}

/** Marks reports from an older form so they are not mistaken for the current one. */
function formSuffix(version: number) { return version === CURRENT_FORM.version ? "" : `_Form_V${version}`; }

/** Excel cells carry no time zone, so write Nepal time whatever zone the server runs in. */
function excelDate(value: string) { return new Date(new Date(value).toLocaleString("en-US", { timeZone: "Asia/Kathmandu" })); }

function safeFilePart(value: string) { return value.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, ""); }

import { refreshRoundSchedules } from "@/lib/round-lifecycle";

export async function GET(request: Request) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    await refreshRoundSchedules();
    const params = new URL(request.url).searchParams;
    const key = params.get("key");
    const roundId = params.get("roundId");
    if (!key || !roundId) return NextResponse.json({ error: "Choose a semester and feedback round." }, { status: 400 });
    const filters = { key, roundId, section: params.get("section") || undefined, studentId: params.get("studentId") || undefined, teacher: params.get("teacher") || undefined, module: params.get("module") || undefined, teachingType: params.get("teachingType") || undefined, formVersion: Number(params.get("formVersion")) || undefined, status: responseStatus(params.get("status")) };
    const type = params.get("type") || "teacher";
    if (type === "semester") {
      const average = await semesterTeacherAverages(key, roundId, filters.formVersion);
      if (!average) return NextResponse.json({ error: "Survey not found." }, { status: 404 });
      const headers = ["Teacher", "Semester", "Sections Taught", "Subjects Taught", "Teaching Types", "Unique Students", "Feedback Responses", "Total Marks", "Maximum Marks", "Average Marks", "Percentage", "Remarks"];
      const rows = average.rows.map((row) => [row.teacher, row.semester, row.sections, row.subjects, row.teachingTypes, row.totalStudents, row.responses, row.totalMarks, row.maximumMarks, row.averageMarks, row.percentage / 100, row.remarks]);
      const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      styleSheet(sheet, headers.length, [26, 14, 20, 38, 16, 16, 19, 13, 15, 14, 13, 20]);
      rows.forEach((_, index) => { const percentage = sheet[XLSX.utils.encode_cell({ r: index + 1, c: 10 })]; if (percentage) percentage.z = "0.00%"; });
      const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, sheet, "Semester Teacher Average");
      addEligibilityNote(workbook, average.semester.eligibilityReconstructed);
      const output = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
      return new NextResponse(output, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename=${BRANDING.exportPrefix}_${safeFilePart(average.semester.name)}_${average.semester.academicYear}_Teacher_Averages${formSuffix(average.formVersion)}.xlsx` } });
    }
    const [report, detailed, questions] = await Promise.all([buildReport(filters), detailedResponses(filters, 1, Number.MAX_SAFE_INTEGER), questionSummary(filters)]);
    if (!report || !detailed || !questions) return NextResponse.json({ error: "Survey not found." }, { status: 404 });

    const workbook = XLSX.utils.book_new();
    const addTeacherSummary = () => {
      const rows = report.teacherRows.map((row) => [row.teacher, row.semester, row.section, row.subject, row.teachingTypes.join(" "), row.totalStudents, row.responses, row.totalStudents ? row.responses / row.totalStudents : 0, row.totalMarks, row.maximumMarks, row.averageMarks, row.percentage / 100, row.remarks]);
      const sheet = XLSX.utils.aoa_to_sheet([teacherHeaders, ...rows]);
      styleSheet(sheet, teacherHeaders.length, [24, 14, 11, 34, 15, 15, 12, 14, 13, 15, 14, 13, 20]);
      rows.forEach((_, index) => { const responseRate = sheet[XLSX.utils.encode_cell({ r: index + 1, c: 7 })]; const percentage = sheet[XLSX.utils.encode_cell({ r: index + 1, c: 11 })]; if (responseRate) responseRate.z = "0.00%"; if (percentage) percentage.z = "0.00%"; });
      XLSX.utils.book_append_sheet(workbook, sheet, "Teacher Summary");
    };
    const addDetailedResponses = () => {
      const headers = ["Response ID", "Semester", "Section", "Teacher", "Subject", "Teaching Type", "Submitted At", ...detailed.questions.map((question) => `Q${question.order}. ${question.text}`)];
      const rows = detailed.allRows.map((row) => [row.responseId, row.semester, row.section, row.teacher, row.subject, row.teachingTypes.join(" "), excelDate(row.submittedAt), ...row.answers]);
      const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      styleSheet(sheet, headers.length, [23, 14, 11, 24, 34, 15, 22, ...detailed.questions.map(() => 38)]);
      rows.forEach((_, index) => { const date = sheet[XLSX.utils.encode_cell({ r: index + 1, c: 6 })]; if (date) date.z = "yyyy-mm-dd hh:mm"; });
      XLSX.utils.book_append_sheet(workbook, sheet, "Detailed Responses");
    };
    const addStudentParticipation = () => {
      const rows = report.studentRows.map((row) => [row.name, row.email, row.semester, row.section, row.assignedReviews, row.completedReviews, row.progress / 100, row.status, row.firstResponseAt ? excelDate(row.firstResponseAt) : "", row.lastResponseAt ? excelDate(row.lastResponseAt) : ""]);
      const sheet = XLSX.utils.aoa_to_sheet([studentHeaders, ...rows]);
      styleSheet(sheet, studentHeaders.length, [26, 35, 14, 11, 17, 19, 13, 14, 22, 22]);
      rows.forEach((_, index) => { const progress = sheet[XLSX.utils.encode_cell({ r: index + 1, c: 6 })]; const first = sheet[XLSX.utils.encode_cell({ r: index + 1, c: 8 })]; const last = sheet[XLSX.utils.encode_cell({ r: index + 1, c: 9 })]; if (progress) progress.z = "0.00%"; if (first) first.z = "yyyy-mm-dd hh:mm"; if (last) last.z = "yyyy-mm-dd hh:mm"; });
      XLSX.utils.book_append_sheet(workbook, sheet, "Student Participation");
    };
    const addQuestionSummary = () => {
      const yesNoForm = questions.some((row) => row.type === "yesno");
      const countHeaders = yesNoForm ? ["Yes", "No"] : LIKERT_LABELS.map((label, index) => `${index + 1} - ${label}`);
      const headers = ["Teacher", "Semester", "Section", "Subject", "Q.No.", "Question", ...countHeaders, "Total Responses", yesNoForm ? "Positive Rate" : "Agree Rate (4-5)", "Average Rating", "Rating Out Of"];
      const rows = questions.map((row) => {
        const counts = row.type === "yesno" ? [row.yes, row.no] : row.type === "likert" ? row.ratingCounts : countHeaders.map(() => "");
        return [row.teacher, row.semester, row.section, row.subject, row.number, row.question, ...counts, row.totalResponses, row.positiveRate === null ? "" : row.positiveRate / 100, row.averageRating ?? "", row.type === "yesno" ? "" : row.maxMarks];
      });
      const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      styleSheet(sheet, headers.length, [24, 14, 11, 34, 8, 58, ...countHeaders.map(() => yesNoForm ? 9 : 14), 16, 16, 15, 14]);
      rows.forEach((_, index) => { const positive = sheet[XLSX.utils.encode_cell({ r: index + 1, c: headers.length - 3 })]; const average = sheet[XLSX.utils.encode_cell({ r: index + 1, c: headers.length - 2 })]; if (positive) positive.z = "0.00%"; if (average) average.z = "0.00"; });
      XLSX.utils.book_append_sheet(workbook, sheet, "Question Summary");
    };
    if (type === "detailed") addDetailedResponses();
    else if (type === "student") addStudentParticipation();
    else if (type === "complete") { addTeacherSummary(); addDetailedResponses(); addStudentParticipation(); addQuestionSummary(); }
    else addTeacherSummary();

    addEligibilityNote(workbook, report.semester.eligibilityReconstructed);
    const output = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    const fileParts = [BRANDING.exportPrefix, safeFilePart(report.semester.name), report.semester.academicYear, filters.section && safeFilePart(filters.section), filters.teacher && safeFilePart(filters.teacher)].filter(Boolean);
    return new NextResponse(output, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename=${fileParts.join("_")}${formSuffix(report.formVersion)}.xlsx` } });
  } catch (error) { console.error(error); return NextResponse.json({ error: "Could not generate report." }, { status: 503 }); }
}
