import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { addOriginalResponse, db, reset, round, signIn } from "./helpers.mjs";

const { POST } = await import("../src/app/api/student/feedback/route.ts");
const { GET: dashboard } = await import("../src/app/api/student/dashboard/route.ts");
const { GET: exportReport } = await import("../src/app/api/admin/export/route.ts");
const { GET: reports } = await import("../src/app/api/admin/reports/route.ts");
const { assignmentDetail, buildReport, detailedResponses, questionSummary, semesterTeacherAverages } = await import("../src/lib/reporting.ts");

const key = "semester-5";
const roundId = "r1";
const openDashboard = () => dashboard(new Request("http://test.local/"));
const answers = (likert, overall, extra = {}) => ({ ...Object.fromEntries(Array.from({ length: 18 }, (_, index) => [`${index + 1}_a1`, String(likert)])), "19_a1": String(overall), ...extra });
const submit = (studentId, body) => { signIn({ role: "student", studentId }); return POST(new Request("http://test.local", { method: "POST", body: JSON.stringify({ roundId, assignmentIds: ["a1"], ...body }) })); };

beforeEach(reset);

test("a submission is stored on the final form and scored out of 100", async () => {
  const response = await submit("s1", { formVersion: 2, answers: answers(4, 8, { "20_a1": "More labs" }) });
  assert.equal(response.status, 200);
  assert.equal(db.submissions[0].formVersion, 2);
  assert.equal(db.answers.length, 20);
  const [row] = (await buildReport({ key, roundId })).teacherRows;
  assert.deepEqual([row.totalMarks, row.maximumMarks, row.percentage, row.remarks], [80, 100, 80, "Very Good"]);
});

test("a page still on the old form is told to reload, and nothing is saved", async () => {
  const response = await submit("s1", { answers: answers("yes", 8) });
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /reload/);
  assert.equal(db.submissions.length, 0);
});

test("invalid answers and second submissions are refused", async () => {
  assert.equal((await submit("s1", { formVersion: 2, answers: answers(6, 8) })).status, 400);
  assert.equal(db.submissions.length, 0);
  assert.equal((await submit("s1", { formVersion: 2, answers: answers(5, 8) })).status, 200);
  assert.equal((await submit("s1", { formVersion: 2, answers: answers(5, 8) })).status, 403);
  signIn(null);
  assert.equal((await POST(new Request("http://test.local", { method: "POST", body: "{}" }))).status, 401);
});

test("old and new responses are never combined", async () => {
  await addOriginalResponse("s1", 13, 8);
  await submit("s2", { formVersion: 2, answers: answers(5, 10) });
  const latest = await buildReport({ key, roundId });
  const original = await buildReport({ key, roundId, formVersion: 1 });
  assert.deepEqual(latest.formVersions.map((form) => form.version), [2, 1]);
  assert.deepEqual([latest.teacherRows[0].totalMarks, latest.teacherRows[0].maximumMarks], [100, 100]);
  assert.deepEqual([original.teacherRows[0].totalMarks, original.teacherRows[0].maximumMarks], [21, 26]);
  assert.equal(original.teacherRows[0].percentage.toFixed(2), "80.77");
  assert.equal(latest.studentSummary.completed, 2, "participation counts both forms");
  assert.deepEqual([latest.teacherRows[0].totalStudents, original.teacherRows[0].totalStudents], [3, 3], "eligibility does not depend on the form");
  assert.equal((await semesterTeacherAverages(key, roundId)).rows[0].percentage, 100);
  assert.equal((await semesterTeacherAverages(key, roundId, 1)).rows[0].maximumMarks, 26);
  const detailed = await detailedResponses({ key, roundId, formVersion: 1 });
  assert.deepEqual([detailed.total, detailed.rows[0].answers[0], detailed.rows[0].answers[13], detailed.rows[0].answers[16]], [1, "Yes", "No", 8]);
});

test("a semester with only old responses still reports them by default", async () => {
  await addOriginalResponse("s1", 16, 8);
  assert.equal((await buildReport({ key, roundId })).teacherRows[0].percentage.toFixed(2), "92.31");
});

test("students see the form they answered", async () => {
  await addOriginalResponse("s1", 13, 8);
  signIn({ role: "student", studentId: "s1" });
  const data = await (await openDashboard()).json();
  assert.deepEqual([data.submittedFormVersion, data.submittedAnswers["1_a1"], data.submittedAnswers["14_a1"], data.submittedAnswers["17_a1"]], [1, "yes", "no", "8"]);
});

test("a student promoted to a new semester can fill in the new form", async () => {
  await addOriginalResponse("s1", 13, 8);
  db.submissions[0].semesterId = "previous-semester";
  db.submissions[0].roundId = "previous-round";
  db.submissions[0].assignmentId = "previous-assignment";
  signIn({ role: "student", studentId: "s1" });
  const before = await (await openDashboard()).json();
  assert.deepEqual([before.submitted, before.submittedAt, before.submittedFormVersion, before.submittedAnswers], [false, null, null, {}]);
  assert.equal((await submit("s1", { formVersion: 2, answers: answers(4, 8) })).status, 200);
  const after = await (await openDashboard()).json();
  assert.deepEqual([after.submitted, after.submittedFormVersion, after.submittedAnswers["1_a1"]], [true, 2, "4"]);
});

test("question results and comments", async () => {
  await submit("s1", { formVersion: 2, answers: answers(4, 8, { "20_a1": "More labs" }) });
  await submit("s2", { formVersion: 2, answers: answers(2, 6) });
  const summary = await questionSummary({ key, roundId });
  assert.equal(summary.length, 19);
  assert.deepEqual([summary[17].number, summary[17].ratingCounts, summary[17].positiveRate, summary[17].averageRating], [18, [0, 1, 0, 1, 0], 50, 3]);
  assert.deepEqual([summary[18].averageRating, summary[18].maxMarks], [7, 10]);
  const detail = await assignmentDetail("a1", key, roundId);
  assert.equal(detail.questions.length, 21);
  assert.deepEqual(detail.questions[19].comments, ["More labs"]);
});

test("Excel workbook and admin-only access", async () => {
  await addOriginalResponse("s3", 13, 8);
  await submit("s1", { formVersion: 2, answers: answers(4, 8) });
  const url = `http://test.local/?key=${key}&roundId=${roundId}&type=complete`;
  assert.equal((await exportReport(new Request(url))).status, 401);
  assert.equal((await reports(new Request(url))).status, 401);
  signIn({ role: "admin" });
  const read = async (query = "") => { const response = await exportReport(new Request(url + query)); const book = XLSX.read(await response.arrayBuffer()); return { response, rows: (name) => XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, defval: "" }) }; };
  const current = await read();
  assert.deepEqual(current.rows("Teacher Summary")[1].slice(8, 13), [80, 100, 80, 0.8, "Very Good"]);
  const [headers, first] = current.rows("Question Summary");
  assert.deepEqual(headers.slice(6), ["1 - Strongly Disagree", "2 - Disagree", "3 - Neutral", "4 - Agree", "5 - Strongly Agree", "Total Responses", "Agree Rate (4-5)", "Average Rating", "Rating Out Of"]);
  assert.deepEqual(first.slice(6), [0, 0, 0, 1, 0, 1, 1, 4, 5]);
  const original = await read("&formVersion=1");
  assert.match(original.response.headers.get("content-disposition"), /_Form_V1\.xlsx$/);
  assert.deepEqual(original.rows("Question Summary")[0].slice(6, 8), ["Yes", "No"]);
});

test("a closed round refuses feedback", async () => {
  round.status = "CLOSED";
  assert.equal((await submit("s1", { formVersion: 2, answers: answers(4, 8) })).status, 409);
  assert.equal(db.submissions.length, 0);
});

test("the student export follows the chosen status, in Nepal time", async () => {
  await submit("s1", { formVersion: 2, answers: answers(4, 8) });
  db.submissions[0].submittedAt = new Date("2026-12-29T00:00:00Z");
  signIn({ role: "admin" });
  const response = await exportReport(new Request(`http://test.local/?key=${key}&roundId=${roundId}&type=student&status=completed`));
  const rows = XLSX.utils.sheet_to_json(XLSX.read(await response.arrayBuffer()).Sheets["Student Participation"], { header: 1, raw: false });
  assert.equal(rows.length, 2);
  assert.equal(rows[1][8], "2026-12-29 05:45");
});
