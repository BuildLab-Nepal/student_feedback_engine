"use client";

import { useState } from "react";
import { csvRows, headerKey, workbookTable } from "@/lib/csv";

const columns: Record<string, string> = {
  name: "name", studentname: "name", fullname: "name",
  email: "email", studentemail: "email", collegeemail: "email", emailaddress: "email", collegeemailaddress: "email",
  section: "section", sectionname: "section", sourcesection: "section",
  sectionid: "section_id", semester: "semester", status: "status", password: "password",
  initialpassword: "password", loginpassword: "password", studentpassword: "password"
};

type SourceRow = { row: number; fields: Record<string, string> };
type Payload = {
  kind: "students"; mode: "import"; surveyKey: string; defaultSection: string; skipInvalid: boolean;
  records: Record<string, string>[];
};
type Preview = {
  confirmation: string | null; errors: string[];
  changes: { row: number; name: string; action: string; details: string }[];
};

function hasRosterHeaders(headers: string[]) {
  const fields = new Set(headers.map((header) => columns[headerKey(header)]));
  return ["name", "email", "password"].every((field) => fields.has(field));
}

function studentRows(csv: string) {
  const rows = csvRows(csv);
  const headers = rows.shift()?.cells || [];
  if (!hasRosterHeaders(headers)) {
    throw new Error("Include the Name, Email, and Password columns.");
  }
  return rows.map(({ row, cells }) => {
    if (cells.length !== headers.length) throw new Error(`Row ${row} has ${cells.length} cells. The header has ${headers.length} columns.`);
    return { row, fields: Object.fromEntries(headers.map((header, index) => [header, cells[index]])) };
  });
}

function studentFields(fields: Record<string, string>) {
  const record: Record<string, string> = {};
  for (const [header, value] of Object.entries(fields)) {
    const key = columns[headerKey(header)];
    if (!key || !value.trim()) continue;
    const normalized = key === "password" ? value : value.trim();
    if (record[key] && record[key] !== normalized) throw new Error(`Conflicting ${key} values.`);
    record[key] = normalized;
  }
  return record;
}

function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SurveyStudentImport({ surveyKey, sections, count, disabled, onImported, onBusyChange, onManage }: {
  surveyKey: string; sections: string[]; count: number; disabled: boolean;
  onImported: () => void; onBusyChange: (busy: boolean) => void; onManage: () => void;
}) {
  const [csv, setCsv] = useState("");
  const [source, setSource] = useState<{ name: string; rows: SourceRow[] }>();
  const [defaultSection, setDefaultSection] = useState("");
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [preview, setPreview] = useState<{ payload: Payload; result: Preview; rows: SourceRow[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function clearPreview() {
    setPreview(undefined);
    setError("");
    setNotice("");
  }

  async function readFile(file: File) {
    clearPreview();
    setSource(undefined);
    setCsv("");
    setBusy(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("Choose a file under 5 MB.");
      if (/\.xlsx$/i.test(file.name)) {
        const rows = workbookTable(await file.arrayBuffer(), hasRosterHeaders);
        if (!rows.length) throw new Error("No student roster found. Include the Name, Email, and Password columns.");
        setSource({ name: file.name, rows });
      } else setCsv(await file.text());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not read the roster.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(apply: boolean) {
    if (apply && !preview?.result.confirmation) return;
    setBusy(true);
    onBusyChange(true);
    setError("");
    try {
      const rows = apply && preview ? preview.rows : source?.rows || studentRows(csv);
      if (!rows.length) throw new Error("Add at least one student.");
      const payload: Payload = apply && preview ? preview.payload : {
        kind: "students", mode: "import", surveyKey, defaultSection: defaultSection || (sections.length === 1 ? sections[0] : ""), skipInvalid,
        records: rows.map(({ row, fields }) => {
          try {
            return studentFields(fields);
          } catch (caught) {
            throw new Error(`Row ${row}: ${caught instanceof Error ? caught.message : "Invalid student."}`);
          }
        })
      };
      const response = await fetch("/api/admin/library", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, confirmation: apply ? preview?.result.confirmation : undefined })
      });
      const result = await response.json() as Preview & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not import students.");
      if (!apply) {
        setPreview({ payload, result, rows });
        return;
      }
      const created = result.changes.filter(({ action }) => action === "Create");
      const renamed = result.changes.filter(({ action }) => action === "Rename");
      const changes = [created.length && `Created ${created.length} student ${created.length === 1 ? "account" : "accounts"}.`, renamed.length && `Updated ${renamed.length} student ${renamed.length === 1 ? "name" : "names"}.`,
        result.errors.length && `Skipped ${result.errors.length} ${result.errors.length === 1 ? "row" : "rows"}.`].filter(Boolean);
      setNotice(changes.join(" "));
      if (!result.errors.length) setPreview(undefined);
      else setPreview({ payload, result: { ...result, confirmation: null }, rows });
      onImported();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not import students.");
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  const created = preview?.result.changes.filter(({ action }) => action === "Create").length || 0;
  const renamed = preview?.result.changes.filter(({ action }) => action === "Rename").length || 0;
  const issues = preview?.result.errors.map((issue) => issue.replace(/^Row (\d+):/, (_, index) => `Row ${preview.rows[Number(index) - 1]?.row ?? index}:`)) || [];
  return <section className="panel student-import" aria-labelledby="student-import-heading">
    <div className="panel-heading">
      <div><h2 id="student-import-heading">Student roster</h2><span>{count} students</span></div>
      <button type="button" className="ghost-button" disabled={disabled || busy} onClick={onManage}>Manage roster in Library</button>
    </div>
    <p className="panel-copy">Upload an Excel or CSV roster, or paste cells from a spreadsheet. Each new student needs a name, college email, and login password. Reimport the same email and section to correct an existing name.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!sections.length && <p>Add sections in Survey details or import teaching assignments to continue.</p>}
    <fieldset disabled={busy || disabled || !sections.length} className="library-fieldset student-import-fields">
      <label>Roster file<input type="file" accept=".csv,.tsv,.xlsx" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void readFile(file);
      }} /></label>
      {source ? <div className="assignment-actions"><span>{source.name} · {source.rows.length} rows</span><button type="button" className="text-button" onClick={() => { setSource(undefined); clearPreview(); }}>Remove file</button></div> :
        <label>Paste or edit roster<textarea className="csv-input" rows={4} placeholder={"Name\tEmail\tSection\tPassword"} value={csv} onChange={(event) => { setCsv(event.target.value); clearPreview(); }} /></label>}
      <label>Section for rows without a section<select value={defaultSection || (sections.length === 1 ? sections[0] : "")} onChange={(event) => { setDefaultSection(event.target.value); clearPreview(); }}>
        <option value="" disabled={sections.length === 1}>Use the section in each row</option>
        {sections.map((section) => <option key={section}>{section}</option>)}
      </select></label>
      <label className="student-import-option"><input type="checkbox" checked={skipInvalid} onChange={(event) => { setSkipInvalid(event.target.checked); clearPreview(); }} /> Allow valid rows to be imported while leaving rows with errors for later</label>
      <div className="assignment-actions">
        <button type="button" className="primary-button" disabled={!source && !csv.trim()} onClick={() => void submit(false)}>{busy ? "Working…" : "Preview roster"}</button>
        <button type="button" className="text-button" onClick={() => downloadCsv("student-roster-template.csv", "name,email,section,password\n")}>Download template</button>
      </div>
    </fieldset>
    {preview && <section className="assignment-review student-import-review" aria-label="Student import preview">
      <h3>{preview.result.confirmation ? "Review student import" : "Student import results"}</h3>
      {!notice && <p>{created} to create · {renamed} to rename · {preview.result.changes.length - created - renamed} unchanged · {issues.length} with errors</p>}
      {!!issues.length && <ul className="form-error">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      {!notice && <details><summary>View valid rows</summary><ul>
        {preview.result.changes.map(({ row, action, name, details }) => <li key={row}>{action} · {name} · {details}</li>)}
      </ul></details>}
      {preview.result.confirmation && created + renamed > 0 && <button type="button" className="primary-button" disabled={busy || disabled} onClick={() => void submit(true)}>Apply roster changes</button>}
    </section>}
  </section>;
}
