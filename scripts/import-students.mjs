import crypto from "node:crypto";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const source = process.argv[2] || "public/student_import_template.csv";
const requiredColumns = ["name", "email", "password", "semester", "section"];

function parseLine(line) {
  const values = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      values.push(value.trim());
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value.trim());
  return values;
}

function readCsv(file) {
  const lines = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) throw new Error("The CSV needs a header and at least one student row.");
  const headers = parseLine(lines[0]).map((header) => header.trim().toLowerCase());
  const missing = requiredColumns.filter((column) => !headers.includes(column));
  if (missing.length) throw new Error(`CSV is missing required column(s): ${missing.join(", ")}.`);
  return lines.slice(1).map((line, index) => {
    const cells = parseLine(line);
    const record = Object.fromEntries(headers.map((header, cellIndex) => [header, cells[cellIndex] || ""]));
    return { row: index + 2, ...record };
  });
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function normalizedSection(value) {
  return String(value).trim().toUpperCase().replace(/\s+/g, "");
}

function normalizedSemester(value) {
  return String(value).trim().replace(/\s+/g, " ");
}

// Same rule as isAllowedStudentEmail in src/lib/auth.ts.
function validCollegeEmail(value) {
  const domain = value.trim().toLowerCase().match(/^[^\s@]+@([^\s@]+)$/)?.[1];
  if (!domain) return false;
  const allowed = (process.env.STUDENT_EMAIL_DOMAINS || "").toLowerCase().split(",").map((item) => item.trim()).filter(Boolean);
  return !allowed.length || allowed.some((item) => domain === item || domain.endsWith(`.${item}`));
}

try {
  if (!fs.existsSync(source)) throw new Error(`CSV file not found: ${source}`);
  const records = readCsv(source);
  const errors = [];
  const valid = [];
  const seenEmails = new Set();

  for (const record of records) {
    const name = String(record.name).trim();
    const email = String(record.email).trim().toLowerCase();
    const password = String(record.password || "");
    const semesterName = normalizedSemester(record.semester);
    const sectionName = normalizedSection(record.section);
    if (!name || !email || !semesterName || !sectionName) {
      errors.push(`Row ${record.row}: name, email, semester, and section are required.`);
      continue;
    }
    if (!validCollegeEmail(email)) {
      errors.push(`Row ${record.row}: ${email} is not an allowed college email.`);
      continue;
    }
    if (seenEmails.has(email)) {
      errors.push(`Row ${record.row}: duplicate email ${email} in this CSV.`);
      continue;
    }
    seenEmails.add(email);

    const matches = await prisma.semester.findMany({ where: { name: { equals: semesterName, mode: "insensitive" } }, take: 2 });
    if (matches.length > 1) { errors.push(`Row ${record.row}: multiple batches use ${semesterName}. Import with an explicit section ID in the Library.`); continue; }
    const semester = matches[0];
    if (!semester) {
      errors.push(`Row ${record.row}: semester '${semesterName}' does not exist. Import teaching assignments first.`);
      continue;
    }
    const section = await prisma.section.findUnique({ where: { semesterId_name: { semesterId: semester.id, name: sectionName } } });
    if (!section) {
      errors.push(`Row ${record.row}: section '${sectionName}' does not exist in ${semesterName}.`);
      continue;
    }
    const assignmentCount = await prisma.teachingAssignment.count({ where: { semesterId: semester.id, sectionId: section.id, retired: false } });
    if (!assignmentCount) {
      errors.push(`Row ${record.row}: ${semesterName} · ${sectionName} has no teaching assignments, so this student would have nobody to review.`);
      continue;
    }
    const existing = await prisma.student.findUnique({ where: { email } });
    if (!existing && !password) {
      errors.push(`Row ${record.row}: password is required for a new student.`);
      continue;
    }
    valid.push({ name, email, password, semesterId: semester.id, sectionId: section.id, existing: Boolean(existing) });
  }

  if (errors.length) {
    console.error("Student import was not applied. Fix the following CSV rows:");
    errors.forEach((error) => console.error(`- ${error}`));
    process.exitCode = 1;
  } else {
    await prisma.$transaction(valid.map((student) => prisma.student.upsert({
      where: { email: student.email },
      create: { name: student.name, email: student.email, passwordHash: hashPassword(student.password), semesterId: student.semesterId, sectionId: student.sectionId, status: "ACTIVE" },
      update: { name: student.name, semesterId: student.semesterId, sectionId: student.sectionId, status: "ACTIVE", ...(student.password ? { passwordHash: hashPassword(student.password) } : {}) }
    })));
    const created = valid.filter((student) => !student.existing).length;
    const updated = valid.length - created;
    console.log(`Imported ${valid.length} students (${created} created, ${updated} updated) from ${source}.`);
    console.log("Students can sign in with their email and CSV password, then review only teachers assigned to their semester and section.");
  }
} finally {
  await prisma.$disconnect();
}
