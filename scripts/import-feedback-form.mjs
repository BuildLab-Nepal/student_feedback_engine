import XLSX from "xlsx";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const source = process.argv[2] || "samples/teaching_assignments.xlsx";
const workbook = XLSX.readFile(source);
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
const labels = { third: "Semester 3", fifth: "Semester 5", "5th": "Semester 5" };
let semester = "";
let section = "";
let imported = 0;

function value(row, key) { return String(row[key] ?? "").trim(); }
function enabled(value) { return ["1", "true", "yes", "y"].includes(String(value).trim().toLowerCase()); }
function keyFor(name) { return name.toLowerCase().replace("semester ", "semester-"); }

try {
  for (const row of rows) {
    const semesterCell = value(row, "Semester").toLowerCase();
    if (semesterCell) semester = labels[semesterCell.replace(" semester", "")] || "";
    const sectionCell = value(row, "Section");
    if (sectionCell) section = sectionCell.toUpperCase().replace(/\s+/g, "");
    if (!semester || !section) continue;
    const moduleName = value(row, "Subject");
    const teacherName = value(row, "Lecturer/ Teacher");
    if (!moduleName || !teacherName) continue;
    const setup = await prisma.semester.upsert({ where: { key: keyFor(semester) }, create: { key: keyFor(semester), name: semester, isOpen: false, rounds: { create: [{ number: 1 }, { number: 2 }] }, academicYear: "2026", moduleName: `${semester} Feedback`, batch: { connectOrCreate: { where: { name: "Imported 2026" }, create: { name: "Imported 2026" } } } }, update: { academicYear: "2026" } });
    const sectionRecord = await prisma.section.upsert({ where: { semesterId_name: { semesterId: setup.id, name: section } }, create: { semesterId: setup.id, name: section }, update: {} });
    const teacher = await prisma.teacher.upsert({ where: { name: teacherName }, create: { name: teacherName }, update: {} });
    const module = await prisma.module.upsert({ where: { name_code: { name: moduleName, code: "" } }, create: { name: moduleName, code: "" }, update: {} });
    const identity = { semesterId: setup.id, sectionId: sectionRecord.id, moduleId: module.id, teacherId: teacher.id };
    const types = { lecture: enabled(row["Lecture - L"]), tutorial: enabled(row["Tutorial - T"]), practical: enabled(row["Practical - P"]) };
    await prisma.$transaction(async (tx) => {
      if (!teacher.active) throw new Error("Use Survey Setup to manage inactive faculty.");
      const active = await tx.teachingAssignment.findFirst({ where: { ...identity, retired: false } });
      if (active && Object.entries(types).every(([key, value]) => active[key] === value)) return;
      if (active) await tx.teachingAssignment.update({ where: { id: active.id }, data: { retired: true } });
      await tx.teachingAssignment.create({ data: { ...identity, ...types } });
    }, { isolationLevel: "Serializable" });
    imported += 1;
  }
  console.log(`Imported ${imported} teaching assignments for Semester 3 and Semester 5.`);
} finally {
  await prisma.$disconnect();
}
