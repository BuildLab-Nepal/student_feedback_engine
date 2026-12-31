export type StudentResponseCsvRow = {
  name: string;
  email: string;
  semester: string;
  section: string;
  assignedReviews: number;
  completedReviews: number;
  progress: number;
  status: string;
  submittedAt: string | null;
};

const headers = ["Student Name", "Email", "Semester", "Section", "Assigned Reviews", "Completed Reviews", "Progress", "Status", "Submitted At"];

export function csvValue(value: string | number) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function submittedAtLabel(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Not submitted";
}

export function studentResponseCsv(rows: StudentResponseCsvRow[]) {
  const records = rows.map((row) => [row.name, row.email, row.semester, row.section, row.assignedReviews, row.completedReviews, `${row.progress.toFixed(2)}%`, row.status, submittedAtLabel(row.submittedAt)]);
  return `\ufeff${[headers, ...records].map((record) => record.map(csvValue).join(",")).join("\r\n")}\r\n`;
}

export function studentResponseFilename(semester: string, section: string, status: string) {
  const safe = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const parts = status === "all" ? ["student_feedback", "status"] : ["student_feedback", safe(status)];
  parts.push(safe(semester));
  if (section) parts.push(safe(section));
  return `${parts.filter(Boolean).join("_")}.csv`;
}
