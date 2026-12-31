export type CsvStudent = {
  /** Retained only to read legacy files; new imports use email as the identifier. */
  studentId?: string;
  email: string;
  password?: string;
  name: string;
  program?: string;
  semester?: string;
  level?: string;
  section?: string;
  row: number;
};

function splitCsvLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && line[index + 1] === '"' && quoted) {
      current += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

export function parseStudentsCsv(csv: string): CsvStudent[] {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((header) => header.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const get = (row: string[], names: string[], trim = true) => {
    const index = names.map((name) => headers.indexOf(name)).find((value) => value >= 0);
    const value = index === undefined ? "" : row[index] || "";
    return trim ? value.trim() : value;
  };
  return lines.slice(1).map((line, index) => {
    const row = splitCsvLine(line);
    return {
      studentId: get(row, ["studentid", "id", "rollno", "rollnumber"]),
      email: get(row, ["email", "studentemail"]).toLowerCase(),
      password: get(row, ["password", "studentpassword", "loginpassword"], false),
      name: get(row, ["name", "studentname", "fullname"]),
      program: get(row, ["program", "course"]),
      semester: get(row, ["semester"]),
      level: get(row, ["level"]),
      section: get(row, ["section"]),
      row: index + 2
    };
  }).filter((student) => student.name || student.email || student.password.trim() || student.semester || student.section);
}

export function parseFacultyCsv(csv: string): string[] {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return [];

  const firstRow = splitCsvLine(lines[0]);
  const normalizedHeaders = firstRow.map((header) => header.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const nameHeaderIndex = ["name", "faculty", "facultyname", "teacher", "teachername", "fullname"]
    .map((name) => normalizedHeaders.indexOf(name))
    .find((index) => index >= 0);
  const hasHeader = nameHeaderIndex !== undefined;
  const nameIndex = hasHeader ? nameHeaderIndex : 0;

  return lines
    .slice(hasHeader ? 1 : 0)
    .map((line) => splitCsvLine(line)[nameIndex]?.trim() || "")
    .filter(Boolean);
}

type SheetRow = Record<string, unknown>;
const column = (row: SheetRow, names: string[]) => Object.entries(row).find(([key]) => names.includes(key.toLowerCase().replace(/[^a-z0-9]/g, "")))?.[1];
const text = (value: unknown) => String(value ?? "").trim();
const marked = (value: unknown) => ["1", "true", "yes", "y"].includes(text(value).toLowerCase());

export function canonicalSemester(value: string) {
  const normalized = text(value).toLowerCase();
  const words: Record<string, string> = { first: "1", second: "2", third: "3", fourth: "4", fifth: "5", sixth: "6", seventh: "7", eighth: "8" };
  const roman = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"].indexOf(normalized.replace(/^semester\s+/, ""));
  const number = normalized.match(/\b([1-8])(?:st|nd|rd|th)?\b/)?.[1] || Object.entries(words).find(([word]) => new RegExp(`\\b${word}\\b`).test(normalized))?.[1] || (roman >= 0 ? roman + 1 : "");
  return number ? `Semester ${number}` : "";
}

function moduleLabel(row: SheetRow) {
  const labels = [
    ["Lecture", ["lecturel", "lecture", "l"]],
    ["Tutorial", ["tutorialt", "tutorial", "t"]],
    ["Practical", ["practicalp", "practical", "p"]]
  ] as const;
  return labels.filter(([, names]) => marked(column(row, [...names]))).map(([label]) => label).join(", ");
}

export function parseTeachingAssignments(file: Buffer, fallbackSections: string[] = []): TeachingAssignment[] {
  const rows = workbookTable(file, (headers) =>
    headers.some((key) => ["facultyname", "faculty", "teacher", "teachername", "lecturer", "lecturerteacher"].includes(key)) &&
    headers.some((key) => ["modulename", "module", "subject"].includes(key))
  );
  if (!rows.length) throw new Error("No teaching assignments found. Include faculty, module, section, and teaching types.");
  const first = rows[0].fields;
  const wideSectionColumns = Object.keys(first).filter((header) => /^[A-Za-z]+\d+[A-Za-z0-9-]*$/.test(header.trim()));
  let previousSection = "";
  let previousSemester = "";
  let previousModule = "";
  let previousFaculty = "";
  const assignments: TeachingAssignment[] = [];
  rows.forEach(({ row: rowNumber, fields: row }, index) => {
    // The official feedback_form.xlsx uses blank cells to mean "same semester/section".
    const rawSemester = text(column(row, ["semester"]));
    const semesterFromTemplate = canonicalSemester(rawSemester);
    if (rawSemester && !semesterFromTemplate) throw new Error(`Row ${rowNumber}: Unknown semester "${rawSemester}".`);
    const sectionFromTemplate = text(column(row, ["section"]));
    if (semesterFromTemplate) previousSemester = semesterFromTemplate;
    if (sectionFromTemplate) previousSection = normalizeSection(sectionFromTemplate);
    const moduleName = text(column(row, ["modulename", "module", "subject"])) || previousModule;
    const facultyName = text(column(row, ["facultyname", "faculty", "teacher", "teachername", "lecturer", "lecturerteacher"])) || previousFaculty;
    const moduleCode = text(column(row, ["modulecode", "code", "subjectcode"]));
    const rawClassType = text(column(row, ["classtype", "teachingtype", "teachingtypes", "type", "deliverytype"])) || moduleLabel(row);
    if (moduleName) previousModule = moduleName;
    if (facultyName) previousFaculty = facultyName;
    if (!moduleName && !facultyName && !rawClassType) return;
    const teachingTypes = rawClassType.split(/[|,;/]/).map((value) => value.trim().toLowerCase()).filter(Boolean);
    const classType = CLASS_TYPES.filter((type) => teachingTypes.some((value) => value === type.toLowerCase() || value === type[0].toLowerCase())).join(", ");
    if (!moduleName || !facultyName || !classType) throw new Error(`Row ${rowNumber}: Enter a module, faculty member, and at least one teaching type.`);
    const sections = wideSectionColumns.length
      ? wideSectionColumns.filter((header) => { const value = text(row[header]); return value !== "" && value !== "-" && Number.isFinite(Number(value)); }).map(normalizeSection)
      : (text(column(row, ["sections", "assignedsections"])) || previousSection || fallbackSections.join("|")).split(/[,;|]/).map(normalizeSection).filter(Boolean);
    if (!sections.length && !wideSectionColumns.length) throw new Error(`Row ${rowNumber}: Include a section in the file or select sections under 'For files without sections'.`);
    sections.forEach((section, sectionIndex) => assignments.push({ id: `assignment-${Date.now()}-${index}-${sectionIndex}-${facultyKey(facultyName)}`, facultyKey: facultyKey(facultyName), facultyName, moduleName, moduleCode, classType, section, sections: [section], sourceSemester: previousSemester || undefined }));
  });
  const unique = new Map<string, TeachingAssignment>();
  assignments.forEach((assignment) => {
    const key = JSON.stringify([assignment.sourceSemester, assignment.section, assignment.facultyName.toLowerCase(), assignment.moduleName, assignment.moduleCode]);
    const existing = unique.get(key);
    if (!existing) {
      unique.set(key, assignment);
      return;
    }
    existing.classType = CLASS_TYPES.filter((type) => existing.classType.includes(type) || assignment.classType.includes(type)).join(", ");
  });
  if (!unique.size) throw new Error("No section assignments were found. Use numeric section cells or a sections column.");
  return [...unique.values()];
}
import * as XLSX from "xlsx";
import { CLASS_TYPES, facultyKey, normalizeSection } from "./assignments";
import type { TeachingAssignment } from "./models";

export function parseRosterCsv(csv: string) {
  const rows = csvRows(csv);
  const headers = rows.shift()?.cells.map((value) => value.trim().toLowerCase()) || [];
  if (!headers.length || new Set(headers).size !== headers.length || headers.some((header) => !/^[a-z_]+$/.test(header))) {
    throw new Error("Use the column headers from the template.");
  }
  return rows.map(({ row, cells }) => {
    if (cells.length !== headers.length) {
      throw new Error(`Row ${row} does not match the CSV headers.`);
    }
    return { row, fields: Object.fromEntries(headers.map((header, i) => [header, header === "password" ? cells[i] : cells[i].trim()])) };
  });
}

export const headerKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export function isAssignmentIdCsv(csv: string) {
  const headers = csvRows(csv)[0]?.cells.map(headerKey) || [];
  return headers.some((header) => ["id", "facultyid", "action"].includes(header));
}

export function csvRows(csv: string) {
  const input = csv.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const firstLine = input.split("\n").find((line) => line.trim()) || "";
  const delimiter = firstLine.includes("\t") ? "\t" : !firstLine.includes(",") && firstLine.includes(";") ? ";" : ",";
  const rows: { row: number; cells: string[] }[] = [];
  let row = 1;
  let line = 1;
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let closed = false;
  for (let index = 0; index <= input.length; index++) {
    const char = input[index] ?? "\n";
    if (quoted) {
      if (index === input.length) throw new Error(`Row ${row} has an unclosed quoted field.`);
      if (char === '"' && input[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else cell += char;
    } else if (char === delimiter || char === "\n") {
      cells.push(cell);
      cell = "";
      closed = false;
      if (char === "\n") {
        if (cells.some((value) => value.trim())) rows.push({ row, cells });
        cells = [];
        row = line + 1;
      }
    } else if (char === '"' && !closed && !cell.trim()) {
      cell = "";
      quoted = true;
    } else if (!closed || char.trim()) {
      if (closed || char === '"') throw new Error(`Row ${row} has an invalid quoted field.`);
      cell += char;
    }
    if (char === "\n") line++;
  }
  return rows;
}

export function workbookTable(file: ArrayBuffer | Buffer, matches: (headers: string[]) => boolean) {
  const workbook = XLSX.read(file, { type: "array", raw: true });
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const range = XLSX.utils.decode_range(sheet["!ref"] || "A1");
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, blankrows: true, defval: "", raw: false });
    const start = rows.findIndex((cells) => matches(cells.map(headerKey)));
    if (start < 0) continue;
    const embedded = rows.slice(0, start).some((cells) => cells.some((value) => value.trim()));
    const headers = rows[start].map((value) => value.trim());
    const records = [];
    for (let index = start + 1; index < rows.length; index++) {
      const cells = rows[index];
      if (!cells.some((value) => value.trim())) {
        if (embedded) break;
        continue;
      }
      const fields = Object.fromEntries(headers.flatMap((key, column) => key ? [[key, cells[column] || ""]] : []));
      records.push({ row: range.s.r + index + 1, fields });
    }
    return records;
  }
  return [];
}
