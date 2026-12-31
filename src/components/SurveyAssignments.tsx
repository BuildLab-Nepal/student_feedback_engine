"use client";

import { useEffect, useState } from "react";
import { isAssignmentIdCsv, parseRosterCsv } from "@/lib/csv";
import { mergeImportedAssignments } from "@/lib/assignments";
import type { TeachingAssignment } from "@/lib/models";
import type { SurveyView } from "@/components/FeedbackForm";

const types = ["Lecture", "Tutorial", "Practical"];
const columns = ["id", "faculty_id", "section", "module", "module_code", "teaching_types", "action"];

export default function SurveyAssignments({ survey, disabled, onDirtyChange, onSave, onManageFaculty }: {
  survey: SurveyView;
  disabled: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onSave: (rows: TeachingAssignment[]) => Promise<boolean>;
  onManageFaculty: () => void;
}) {
  const [faculty, setFaculty] = useState<{ id: string; name: string; staffId?: string; active: boolean }[]>([]);
  const [newRowId, setNewRowId] = useState("");
  const [draft, setDraft] = useState(survey.assignments || []);
  const [preview, setPreview] = useState<TeachingAssignment[]>();
  const [file, setFile] = useState<File>();
  const [fallbackSections, setFallbackSections] = useState<string[]>([]);
  const [replaceTypes, setReplaceTypes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const saved = survey.assignments || [];
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const savedById = new Map(saved.map((row) => [row.id, row]));
  const sections = new Map<string, TeachingAssignment[]>();
  for (const row of draft) {
    // Keep existing rows in place while their section field is being edited.
    const original = savedById.get(row.id);
    const section = original ? original.section || "Unassigned section" : "New assignments";
    const rows = sections.get(section) || [];
    rows.push(row);
    sections.set(section, rows);
  }

  useEffect(() => { onDirtyChange(changed || !!preview); }, [changed, preview, onDirtyChange]);
  useEffect(() => {
    if (!newRowId) return;
    const editor = document.getElementById(`assignment-${newRowId}`);
    if (!(editor instanceof HTMLDetailsElement)) return;
    const group = editor.closest(".assignment-group");
    if (group instanceof HTMLDetailsElement) group.open = true;
    editor.open = true;
    editor.querySelector<HTMLInputElement>("input")?.focus();
  }, [newRowId]);

  function loadFaculty() {
    fetch("/api/admin/library", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Could not load the faculty Library.");
      setFaculty((await response.json()).faculty);
    }).catch((caught) => setError(caught.message));
  }

  useEffect(loadFaculty, []);

  useEffect(() => { setDraft(survey.assignments || []); setPreview(undefined); }, [survey.assignments]);

  function setRow(id: string, patch: Partial<TeachingAssignment>) {
    setDraft((rows) => rows.map((row) => row.id === id ? { ...row, ...patch } : row));
    setPreview(undefined);
  }

  function add() {
    const id = crypto.randomUUID();
    setNewRowId(id);
    setDraft((rows) => [...rows, {
      id, facultyKey: "", facultyName: "", section: survey.sections?.[0] || "",
      sections: [], moduleName: "", classType: "Lecture"
    }]);
    setPreview(undefined);
  }

  function reviewIds(csv: string) {
    const records = parseRosterCsv(csv);
    if (!records.length) throw new Error("The CSV has no rows.");
    const unexpected = Object.keys(records[0].fields).filter((key) => !columns.includes(key));
    if (unexpected.length) {
      throw new Error(`The ID-based CSV has unsupported columns: ${unexpected.join(", ")}. Use the saved-assignment template or remove ID and action columns to import by faculty name.`);
    }
    const rows = [...saved];
    const seen = new Set<string>();
    const errors: string[] = [];
    for (const { fields, row } of records) {
      try {
        const f = fields;
        if (f.id && seen.has(f.id)) throw new Error("Duplicate assignment ID.");
        if (f.id) seen.add(f.id);
        const index = f.id ? rows.findIndex((item) => item.id === f.id) : -1;
        const existing = rows[index];
        const action = (f.action || "upsert").toLowerCase();
        if (!["upsert", "retire"].includes(action)) throw new Error("Use upsert or retire.");
        if (action === "retire") {
          if (existing) rows.splice(index, 1);
          else if (!f.id) throw new Error("Retire requires a saved assignment ID.");
          continue;
        }
        const teacher = faculty.find((item) => item.id === (f.faculty_id || existing?.facultyKey) && item.active);
        const section = f.section?.toUpperCase() || existing?.section || "";
        const moduleName = f.module || existing?.moduleName || "";
        const moduleCode = f.module_code || existing?.moduleCode || "";
        const classType = f.teaching_types?.split(/[|,]/).map((type) => type.trim()).join(", ") || existing?.classType || "";
        if (!teacher || !section || !moduleName || !classType || classType.split(", ").some((type) => !types.includes(type))) {
          throw new Error("Use an active faculty ID, section, module, and valid teaching types.");
        }
        const next = { id: existing?.id || crypto.randomUUID(), facultyKey: teacher.id, facultyName: teacher.name, section, sections: [section], moduleName, moduleCode, classType };
        if (f.id && !existing) {
          if (rows.some((item) => item.facultyKey === teacher.id && item.section === section && item.moduleName === moduleName && (item.moduleCode || "") === moduleCode && item.classType === classType)) continue;
          throw new Error("Assignment ID is no longer current. Export the latest assignments.");
        }
        if (existing) rows[index] = next;
        else if (!rows.some((item) => item.facultyKey === teacher.id && item.section === section && item.moduleName === moduleName && (item.moduleCode || "") === moduleCode && item.classType === classType)) rows.push(next);
      } catch (caught) {
        errors.push(`Row ${row}: ${caught instanceof Error ? caught.message : "Invalid assignment."}`);
      }
    }
    if (errors.length) throw new Error(errors.join("\n"));
    return rows;
  }

  async function previewFile(selectedFile: File) {
    setBusy(true);
    setError("");
    setNotice("");
    setPreview(undefined);
    try {
      if (selectedFile.size > 5 * 1024 * 1024) throw new Error("Choose a file under 5 MB.");
      if (/\.(csv|tsv)$/i.test(selectedFile.name)) {
        const csv = await selectedFile.text();
        if (isAssignmentIdCsv(csv)) {
          setPreview(reviewIds(csv));
          return;
        }
      }
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read the assignment file."));
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.readAsDataURL(selectedFile);
      });
      const response = await fetch("/api/admin/assignments/import", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, fallbackSections: survey.sections?.length === 1 ? survey.sections : fallbackSections })
      });
      const result = await response.json() as { assignments?: TeachingAssignment[]; error?: string };
      if (!response.ok) throw new Error(result.error || "Could not preview the assignment file.");
      const matching = (result.assignments || []).filter((item) => !item.sourceSemester || item.sourceSemester === survey.semester);
      if (!matching.length) throw new Error("The file has no rows for this semester.");
      const incoming = matching.map((item) => {
        const teachers = faculty.filter((teacher) => teacher.name.toLowerCase() === item.facultyName.toLowerCase());
        if (teachers.length > 1 || teachers[0]?.active === false) {
          throw new Error(`Review the Library entry for ${item.facultyName}. The import needs one active match or a new faculty name.`);
        }
        const teacher = teachers[0];
        return { ...item, facultyKey: teacher?.id || "", facultyName: teacher?.name || item.facultyName, createFaculty: !teacher };
      });
      setPreview(mergeImportedAssignments(saved, incoming, replaceTypes));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not preview the assignment file.");
    } finally {
      setBusy(false);
    }
  }

  function exportCsv(template: boolean) {
    const cell = (value: string) => '"' + (/^[=+@\-\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
    const rows = template ? [] : saved.map((item) => [item.id, item.facultyKey, item.section || "", item.moduleName, item.moduleCode || "", item.classType, ""].map(cell).join(","));
    const url = URL.createObjectURL(new Blob([[columns.join(","), ...rows].join("\n") + "\n"], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = template ? "assignment-template.csv" : "assignments.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function apply(rows: TeachingAssignment[]) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (await onSave(rows)) {
        setPreview(undefined);
        setNotice("Assignments saved.");
        loadFaculty();
      } else setError("Could not save assignments. Check the survey and try again.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save assignments.");
    } finally {
      setBusy(false);
    }
  }

  if (!survey.key) return <p>Create the survey to add teaching assignments.</p>;
  const newFaculty = [...new Set(preview?.filter((row) => row.createFaculty).map((row) => row.facultyName))];
  return <>
    <div className="panel-heading"><h2>Faculty and teaching assignments</h2><span>{saved.length} active</span></div>
    {error && <p className="form-error assignment-errors" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <fieldset disabled={busy || disabled} className="library-fieldset assignment-fields">
      <div className="assignment-upload">
        <p>Upload an Excel or CSV file with faculty names, modules, and teaching types, or upload a saved-assignment CSV with IDs.</p>
        {!!survey.sections?.length && <fieldset className="assignment-types">
          <legend>For files without sections</legend>
          {survey.sections.map((section) => <label key={section}>
            <input type="checkbox" checked={survey.sections?.length === 1 || fallbackSections.includes(section)} disabled={survey.sections?.length === 1}
              onChange={(event) => {
                setFallbackSections((current) => event.target.checked ? [...current, section] : current.filter((item) => item !== section));
                setPreview(undefined);
              }} />{section}
          </label>)}
        </fieldset>}
        <label className="assignment-replace">
          <input type="checkbox" checked={replaceTypes} onChange={(event) => { setReplaceTypes(event.target.checked); setPreview(undefined); }} />
          Replace existing faculty for the teaching types in this file
        </label>
        <div className="assignment-actions">
          <label>Teaching assignments file<input disabled={changed} type="file" accept=".xlsx,.csv,.tsv" onChange={(event) => {
            const selectedFile = event.target.files?.[0];
            setFile(selectedFile);
            setError("");
            setNotice("");
            setPreview(undefined);
            if (selectedFile) void previewFile(selectedFile);
          }} /></label>
          {file && <button type="button" className="ghost-button" disabled={changed} onClick={() => void previewFile(file)}>Preview file</button>}
          <a href="/teaching-assignment-template.csv" download className="text-button">Download faculty-name template</a>
        </div>
      </div>
      <div className="assignment-actions">
        <button type="button" className="ghost-button" onClick={add}>Add from Library</button>
        <button type="button" className="ghost-button" onClick={onManageFaculty}>Edit faculty names in Library</button>
        <button type="button" className="primary-button" disabled={!changed} onClick={() => setPreview(draft)}>Review assignment changes</button>
      </div>
      <details className="assignment-bulk">
        <summary>Saved-assignment CSV by ID</summary>
        <div className="assignment-actions">
          <button type="button" className="ghost-button" onClick={() => exportCsv(true)}>Download ID template</button>
          <button type="button" className="ghost-button" onClick={() => exportCsv(false)}>Export assignments</button>
        </div>
        <p>Use the teaching assignments file picker above. Use faculty IDs from the Library export. Separate teaching types with a pipe. Set action to retire to remove an assignment from pending feedback.</p>
      </details>
      {preview && <section className="assignment-review"><h3>Review assignment changes</h3>
        {!!newFaculty.length && <p>New faculty profiles: {newFaculty.join(", ")}</p>}
        <ul>{saved.filter((row) => !preview.some((item) => item.id === row.id)).map((row) => <li key={row.id}>Retire · {row.section} · {row.moduleName} · {row.facultyName}</li>)}
        {preview.map((row) => {
          const previous = saved.find((item) => item.id === row.id);
          const action = !previous ? "Create" : previous.facultyKey !== row.facultyKey ? "Replace" :
            ["section", "moduleName", "moduleCode", "classType"].some((key) => previous[key as keyof TeachingAssignment] !== row[key as keyof TeachingAssignment]) ? "Update" : "Unchanged";
          return <li key={row.id}>{action} · {row.section} · {row.moduleName} · {row.facultyName} · {row.classType}</li>;
        })}</ul>
        <div className="assignment-actions"><button type="button" className="primary-button" onClick={() => apply(preview)}>Apply changes</button>
        <button type="button" className="ghost-button" onClick={() => setPreview(undefined)}>Cancel</button></div>
      </section>}
      {!draft.length && <p>No teaching assignments.</p>}
      <div className="assignment-groups">
        {[...sections].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([section, rows]) =>
          <details key={section} className="assignment-group" open={section === "New assignments" || undefined}>
            <summary><strong>{section}</strong> <span>{rows.length}</span></summary>
            <div className="assignment-group-rows">
              {rows.map((row) => <details key={row.id} id={`assignment-${row.id}`} className="assignment-row">
                <summary>
                  <strong>{row.moduleName || "New assignment"}</strong>
                  <span>{[row.facultyName || "Choose faculty", row.classType].filter(Boolean).join(" · ")}</span>
                </summary>
                <div className="assignment-row-editor">
                  <div className="form-grid">
                    <label>Section<input value={row.section || ""} onChange={(event) => setRow(row.id, { section: event.target.value })} /></label>
                    <label>Module<input value={row.moduleName} onChange={(event) => setRow(row.id, { moduleName: event.target.value })} /></label>
                    <label>Module code<input value={row.moduleCode || ""} onChange={(event) => setRow(row.id, { moduleCode: event.target.value })} /></label>
                    <label>Faculty from Library<select value={row.facultyKey} onChange={(event) => {
                      const teacher = faculty.find((item) => item.id === event.target.value);
                      setRow(row.id, { facultyKey: teacher?.id || "", facultyName: teacher?.name || "" });
                    }}><option value="">Choose or replace faculty</option>
                      {row.facultyKey && !faculty.some((item) => item.active && item.id === row.facultyKey) && <option value={row.facultyKey}>{row.facultyName}</option>}
                      {faculty.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}{item.staffId ? ` · ${item.staffId}` : ""}</option>)}
                    </select></label>
                  </div>
                  <div className="assignment-types" role="group" aria-label="Teaching types">{types.map((type) =>
                    <label key={type}><input type="checkbox" checked={row.classType.includes(type)} onChange={(event) => setRow(row.id, { classType: types.filter((value) => value === type ? event.target.checked : row.classType.includes(value)).join(", ") })} /> {type}</label>
                  )}</div>
                  <button type="button" className="text-button" onClick={() => {
                    setDraft((current) => current.filter((item) => item.id !== row.id));
                    setPreview(undefined);
                  }}>{savedById.has(row.id) ? "Retire assignment" : "Remove new assignment"}</button>
                </div>
              </details>)}
            </div>
          </details>
        )}
      </div>
    </fieldset>
  </>;
}
