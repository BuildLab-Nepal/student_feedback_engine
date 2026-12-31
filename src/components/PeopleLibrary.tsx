"use client";

import { useEffect, useRef, useState } from "react";

type Kind = "students" | "faculty";
type Mode = "import" | "update";
type FacultyAssignment = {
  id: string; teacherId: string; surveyKey: string; survey: string; semester: string;
  sectionId: string; section: string; moduleName: string; moduleCode: string;
  lecture: boolean; tutorial: boolean; practical: boolean;
};
const teachingTypes = ["lecture", "tutorial", "practical"] as const;

type Person = {
  id: string; name: string; email?: string; sectionId?: string; status?: string;
  staffId?: string; active?: boolean; photoUrl?: string; assignments?: FacultyAssignment[];
};
type Library = { students: Person[]; faculty: Person[]; sections: { id: string; name: string; survey: string; surveyKey: string }[]; surveys: { key: string; semester: string; label: string }[] };
type BatchRequest = { kind: Kind; mode: Mode; csv?: string; records?: Record<string, string>[]; surveyKey?: string };
type Preview = {
  changes: { row: number; name: string; action: string; details: string }[];
  errors: string[]; confirmation: string | null;
};

type Removal = { kind: Kind; id: string; name: string; action: "delete" | "drop" | "deactivate" | "blocked"; detail: string };
const removalLabels = { delete: "Delete permanently", drop: "Mark dropped", deactivate: "Deactivate", blocked: "" };
const searchText = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const statusLabels: Record<string, string> = { ACTIVE: "Active", INACTIVE: "Inactive", DROPPED: "Dropped" };
const placementLabel = (value: string) => value.replace(/^(Semester \d+) · \1(?= · |$)/i, "$1");

function csvCell(value: string) {
  const safe = /^[=+@\-\t\r]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PeopleLibrary({ onChanged, initialSurveyKey = "", initialKind = "students" }: {
  onChanged: () => void; initialSurveyKey?: string; initialKind?: Kind;
}) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [data, setData] = useState<Library>();
  const [facultySemester, setFacultySemester] = useState("");
  const [facultySurvey, setFacultySurvey] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [survey, setSurvey] = useState(initialSurveyKey);
  const [section, setSection] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [editor, setEditor] = useState<Record<string, string> | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const editing = editor !== null;
  const editorId = editor?.id;
  useEffect(() => { if (editing) nameInput.current?.focus(); }, [editing, editorId]);
  const [passwordId, setPasswordId] = useState("");
  const [mode, setMode] = useState<Mode>("import");
  const [csv, setCsv] = useState("");
  const [pending, setPending] = useState<{ payload: BatchRequest; result: Preview }>();
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [removal, setRemoval] = useState<Removal>();
  const [removalError, setRemovalError] = useState("");
  const [assignmentEdit, setAssignmentEdit] = useState<{ mode: "edit" | "remove"; row: FacultyAssignment }>();
  const [assignmentError, setAssignmentError] = useState("");
  const assignmentDialog = useRef<HTMLDialogElement>(null);
  const assignmentOpen = !!assignmentEdit;
  useEffect(() => {
    const dialog = assignmentDialog.current;
    if (assignmentOpen && dialog && !dialog.open) dialog.showModal();
    else if (!assignmentOpen && dialog?.open) dialog.close();
  }, [assignmentOpen]);
  const removalDialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const removalOpen = !!removal;
  useEffect(() => {
    const dialog = removalDialog.current;
    if (removalOpen && dialog && !dialog.open) dialog.showModal();
    else if (!removalOpen && dialog?.open) dialog.close();
  }, [removalOpen]);

  async function load() {
    try {
      const response = await fetch("/api/admin/library", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load the Library.");
      setData(await response.json());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load the Library.");
    }
  }

  useEffect(() => { void load(); }, []);
  const sectionById = new Map(data?.sections.map((item) => [item.id, item]));
  const personStatus = (person: Person) => person.status || (person.active === false ? "INACTIVE" : "ACTIVE");
  const people = data?.[kind] || [];
  const searchTerms = searchText(query).trim().split(/\s+/).filter(Boolean);
  const visibleAssignments = (person: Person) => (person.assignments || []).filter((row) =>
    (!facultySemester || row.semester === facultySemester) && (!facultySurvey || row.surveyKey === facultySurvey));
  const filtered = people.filter((person) => {
    const placement = sectionById.get(person.sectionId || "");
    const searchable = searchText([person.name, person.email, person.staffId, person.id].join(" "));
    return searchTerms.every((term) => searchable.includes(term))
      && (!status || personStatus(person) === status)
      && (kind !== "faculty" || !(facultySemester || facultySurvey) || visibleAssignments(person).length > 0)
      && (!survey || placement?.surveyKey === survey)
      && (!section || person.sectionId === section);
  });
  const columns = kind === "students" ? (mode === "import" ? ["name", "email", "section_id", "password"] : ["id", "name", "email", "section_id", "status"]) :
    (mode === "import" ? ["name", "staff_id", "status"] : ["id", "name", "staff_id", "status"]);

  async function run(payload: BatchRequest, confirmation?: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/library", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, confirmation })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (confirmation) {
        setPending(undefined);
        setEditor(null);
        setSelected([]);
        setMessage("Library changes saved.");
        await load();
        onChanged();
      } else setPending({ payload, result });
    } catch (caught) {
      setPending(undefined);
      setError(caught instanceof Error ? caught.message : "Could not save the changes.");
    } finally {
      setBusy(false);
    }
  }

  function edit(person?: Person) {
    setPending(undefined);
    setEditor(person ? {
      id: person.id, name: person.name, email: person.email || "", section_id: person.sectionId || "",
      staff_id: person.staffId || "", status: personStatus(person)
    } : { name: "", status: "ACTIVE" });
  }

  function resetView(value: Kind) {
    setKind(value);
    setSelected([]);
    setEditor(null);
    setPending(undefined);
    setCsv("");
    setPasswordId("");
    setStatus("");
    setSection("");
    setSurvey("");
  }

  async function resetPassword(password: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/students/${encodeURIComponent(passwordId)}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password })
      });
      if (!response.ok) throw new Error((await response.json()).error);
      setPasswordId("");
      setMessage("Password reset.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not reset password.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(id: string, file: File) {
    const body = new FormData();
    body.set("facultyId", id);
    body.set("file", file);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/faculty/photo", { method: "POST", body });
      if (!response.ok) throw new Error((await response.json()).error);
      await load();
      onChanged();
      setMessage("Faculty photo saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not upload photo.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(target: { kind: Kind; id: string }, action?: Removal["action"]) {
    setBusy(true);
    setRemovalError("");
    setError("");
    setMessage("");
    try {
      const url = `/api/admin/library/${target.kind}/${encodeURIComponent(target.id)}`;
      const response = await fetch(url, action ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action })
      } : { cache: "no-store" });
      const result = await response.json();
      if (response.status === 409 && result.action) {
        setRemoval({ ...target, ...result });
        setRemovalError(result.error);
        await load();
        return;
      }
      if (!response.ok) throw new Error(result.error || "Could not remove this person.");
      if (!action) {
        setRemoval({ ...target, ...result });
        return;
      }
      setRemoval(undefined);
      setSelected((current) => current.filter((id) => id !== target.id));
      setEditor((current) => current?.id === target.id ? null : current);
      if (passwordId === target.id) setPasswordId("");
      setPending(undefined);
      setMessage(action === "delete" ? "Record permanently deleted." : action === "drop" ? "Student marked dropped." : "Faculty member deactivated.");
      await load();
      onChanged();
      searchInput.current?.focus();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not remove this person.";
      if (action) setRemovalError(message);
      else setError(message);
    } finally { setBusy(false); }
  }

  async function saveAssignment() {
    if (!assignmentEdit) return;
    const { row, mode } = assignmentEdit;
    setBusy(true);
    setAssignmentError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/assignments/${encodeURIComponent(row.id)}`, {
        method: mode === "edit" ? "PATCH" : "DELETE",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(row)
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) await load();
        throw new Error(result.error || "Could not save assignment.");
      }
      setAssignmentEdit(undefined);
      setMessage(mode === "edit" ? "Assignment updated." : "Assignment removed from this batch and semester.");
      await load();
      onChanged();
    } catch (caught) {
      setAssignmentError(caught instanceof Error ? caught.message : "Could not save assignment.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel library-panel people-library">
    <div className="panel-heading"><h2>People Library</h2><button type="button" className="primary-button" disabled={busy} onClick={() => { setPasswordId(""); edit(); }}>Add {kind === "students" ? "student" : "faculty"}</button></div>
    <div className="admin-tabs" aria-label="Library views">
      {(["students", "faculty"] as const).map((value) => <button type="button" key={value} aria-pressed={kind === value} className={kind === value ? "active" : ""} disabled={busy} onClick={() => resetView(value)}>{value === "students" ? "Students" : "Faculty"}</button>)}
    </div>
    {error && <p role="alert" className="form-error">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!data && !error && <p role="status">Loading Library…</p>}
    <div className="people-search" role="search" aria-label="Search people">
      <label>Search {kind === "students" ? "students" : "faculty"}<input ref={searchInput} value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder={kind === "students" ? "Name, email or ID" : "Name or staff ID"} /></label>
      {query && <button type="button" className="ghost-button" onClick={() => { setQuery(""); searchInput.current?.focus(); }}>Clear search</button>}
    </div>
    <div className="form-grid people-filters">
      <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>{kind === "students" && <option value="DROPPED">Dropped</option>}</select></label>
      {kind === "faculty" && <>
        <label>Semester<select value={facultySemester} onChange={(event) => { setFacultySemester(event.target.value); setFacultySurvey(""); }}><option value="">All semesters</option>{[...new Set(data?.surveys?.map((item) => item.semester))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((semester) => <option key={semester}>{semester}</option>)}</select></label>
        <label>Batch and semester<select value={facultySurvey} onChange={(event) => setFacultySurvey(event.target.value)}><option value="">All batches</option>{data?.surveys?.filter((item) => !facultySemester || item.semester === facultySemester).map((item) => <option key={item.key} value={item.key}>{placementLabel(item.label)}</option>)}</select></label>
      </>}
      {kind === "students" && <>
        <label>Batch and semester<select value={survey} onChange={(event) => { setSurvey(event.target.value); setSection(""); setSelected([]); }}><option value="">All batches and semesters</option>{data?.surveys.map((item) => <option key={item.key} value={item.key}>{placementLabel(item.label)}</option>)}</select></label>
        <label>Section<select value={section} onChange={(event) => { setSection(event.target.value); setSelected([]); }}><option value="">All sections</option>{data?.sections.filter((item) => !survey || item.surveyKey === survey).map((item) => <option key={item.id} value={item.id}>{item.name} · {placementLabel(item.survey)}</option>)}</select></label>
      </>}
    </div>
    {editor && <form className="stack-form people-editor" onChange={() => setPending(undefined)} onSubmit={(event) => {
      event.preventDefault();
      const keys = kind === "students" ? ["id", "name", "email", "section_id", "status", "password"] : ["id", "name", "staff_id", "status"];
      void run({ kind, mode: editor.id ? "update" : "import", records: [Object.fromEntries(keys.map((key) => [key, editor[key] || ""]))] });
    }}>
      <h3>{editor.id ? "Edit" : "Add"} {kind === "students" ? "student" : "faculty member"}</h3>
      <label>Name<input ref={nameInput} required value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })} /></label>
      {kind === "students" ? <>
        <label>College email<input required type="email" value={editor.email || ""} onChange={(event) => setEditor({ ...editor, email: event.target.value })} /></label>
        <label>Placement<select required value={editor.section_id || ""} onChange={(event) => setEditor({ ...editor, section_id: event.target.value })}><option value="">Choose section</option>{data?.sections.map((item) => <option key={item.id} value={item.id}>{placementLabel(item.survey)} / {item.name}</option>)}</select></label>
        {!editor.id && <label>Initial password<input required type="password" autoComplete="new-password" onChange={(event) => setEditor({ ...editor, password: event.target.value })} /></label>}
      </> : <label>Staff ID<input value={editor.staff_id || ""} onChange={(event) => setEditor({ ...editor, staff_id: event.target.value })} /></label>}
      <label>Status<select value={editor.status} onChange={(event) => setEditor({ ...editor, status: event.target.value })}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>{kind === "students" && <option value="DROPPED">Dropped</option>}</select></label>
      <button className="primary-button" disabled={busy}>Preview changes</button><button className="ghost-button" type="button" onClick={() => { setEditor(null); setPending(undefined); }}>Cancel</button>
    </form>}
    {passwordId && <form className="stack-form people-editor" onSubmit={(event) => {
      event.preventDefault();
      void resetPassword(String(new FormData(event.currentTarget).get("password")));
    }}><label>New password<input required type="password" name="password" autoComplete="new-password" /></label><button className="primary-button" disabled={busy}>Save password</button><button className="ghost-button" type="button" onClick={() => setPasswordId("")}>Cancel</button></form>}
    <details className="people-editor people-bulk"><summary>Bulk import and update</summary>
      <label>Operation<select value={mode} onChange={(event) => { setMode(event.target.value as Mode); setCsv(""); }}><option value="import">Import new records</option><option value="update">Update existing records</option></select></label>
      <button type="button" className="ghost-button" onClick={() => download(`${kind}-${mode}.csv`, columns.join(",") + "\n")}>Download template</button>
      <button type="button" className="ghost-button" onClick={() => {
        const keys = kind === "students" ? ["id", "name", "email", "section_id", "status"] : ["id", "name", "staff_id", "status"];
        download(`${kind}-update.csv`, [keys.join(","), ...filtered.map((item) => (kind === "students" ?
          [item.id, item.name, item.email || "", item.sectionId || "", personStatus(item)] :
          [item.id, item.name, item.staffId || "", personStatus(item)]).map(csvCell).join(","))].join("\n"));
      }}>Export filtered records</button>
      {kind === "students" && <button type="button" className="ghost-button" onClick={() => download("sections.csv", ["section_id,survey,section", ...(data?.sections || []).map((item) => [item.id, item.survey, item.name].map(csvCell).join(","))].join("\n"))}>Download section IDs</button>}
      <label>CSV file<input type="file" accept=".csv,text/csv" onChange={async (event) => { const file = event.target.files?.[0]; if (file) setCsv(await file.text()); }} /></label>
      <label>CSV contents<textarea rows={5} value={csv} onChange={(event) => setCsv(event.target.value)} /></label>
      <button className="primary-button" disabled={!csv.trim() || busy} onClick={() => run({ kind, mode, csv, ...(kind === "students" && mode === "import" && survey ? { surveyKey: survey } : {}) })}>Preview CSV</button>
    </details>
    {pending && <section className="people-editor" aria-label="Change preview"><h3>Review changes</h3>
      {pending.result.errors.map((item) => <p className="form-error" key={item}>{item}</p>)}
      <ul>{pending.result.changes.map((item) => <li key={item.row}>{item.action} · {item.name} · {item.details}</li>)}</ul>
      <button className="primary-button" disabled={busy || !pending.result.confirmation} onClick={() => run(pending.payload, pending.result.confirmation || undefined)}>Apply changes</button>
      <button type="button" className="ghost-button" onClick={() => setPending(undefined)}>Cancel preview</button>
    </section>}
    {selected.length > 0 && <div className="people-selection">
      <strong>{selected.length} selected</strong>
      {kind === "students" && <><label>Destination section<select value={destination} onChange={(event) => setDestination(event.target.value)}><option value="">Choose destination</option>{data?.sections.map((item) => <option key={item.id} value={item.id}>{placementLabel(item.survey)} / {item.name}</option>)}</select></label><button type="button" className="ghost-button" disabled={!destination || busy} onClick={() => run({ kind, mode: "update", records: selected.map((id) => ({ id, section_id: destination })) })}>Preview move</button></>}
      {(kind === "students" ? ["DROPPED", "ACTIVE"] : ["INACTIVE", "ACTIVE"]).map((value) => <button type="button" className="ghost-button" key={value} disabled={busy} onClick={() => run({ kind, mode: "update", records: selected.map((id) => ({ id, status: value })) })}>{value === "ACTIVE" ? "Reactivate" : value === "DROPPED" ? "Mark dropped" : "Deactivate"}</button>)}
      <button type="button" className="ghost-button" onClick={() => setSelected([])}>Clear selection</button>
    </div>}
    {data && <div className="assignment-actions">
      <p className="people-count" role="status">{filtered.length} of {people.length} {kind === "students" ? "students" : "faculty members"}</p>
      {kind === "students" && !!filtered.length && <button type="button" className="text-button" disabled={busy} onClick={() => setSelected(filtered.map(({ id }) => id))}>Select all shown</button>}
    </div>}
    {!!filtered.length && <div className="assignment-table-wrap people-table-wrap" role="region" aria-label="People roster" tabIndex={0}>
    <table className="people-table" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader"><span className="people-select-label">Select</span></th><th scope="col" role="columnheader">Name</th><th scope="col" role="columnheader">{kind === "students" ? "Placement" : "Assignments"}</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Actions</th></tr></thead><tbody role="rowgroup">
      {filtered.map((person) => {
        const placement = sectionById.get(person.sectionId || "");
        const assignments = kind === "faculty" ? visibleAssignments(person) : [];
        return <tr key={person.id} role="row" className={selected.includes(person.id) ? "people-selected" : undefined}>
          <td role="cell" className="people-select"><input type="checkbox" aria-label={`Select ${person.name}`} checked={selected.includes(person.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id))} /></td>
          <td role="cell" className="people-identity">
            <div className="people-person">
              {person.photoUrl ? <img className="library-photo" src={person.photoUrl} alt="" /> :
                <span aria-hidden="true" className="people-initials">{person.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>}
              <div><b>{person.name}</b>{(person.email || person.staffId) && <small>{person.email || person.staffId}</small>}</div>
            </div>
          </td>
          <td role="cell" className="people-placement">{placement ? <><b>{placementLabel(placement.survey)}</b><small>Section {placement.name}</small></> :
            assignments.length ? <details key={`${facultySemester}:${facultySurvey}`}><summary>{assignments.length} {assignments.length === 1 ? "assignment" : "assignments"}</summary>
              <ul className="people-assignment-list">{assignments.map((row) => <li key={row.id}>
                <b>{row.moduleName}{row.moduleCode ? ` · ${row.moduleCode}` : ""}</b>
                <small>{placementLabel(row.survey)} · Section {row.section}</small>
                <small>{teachingTypes.filter((type) => row[type]).map((type) => type[0].toUpperCase() + type.slice(1)).join(" · ")}</small>
                <div className="people-actions">
                  <button type="button" className="ghost-button" disabled={busy} onClick={() => { setAssignmentError(""); setAssignmentEdit({ mode: "edit", row }); }}>Edit assignment</button>
                  <button type="button" className="danger-button" disabled={busy} onClick={() => { setAssignmentError(""); setAssignmentEdit({ mode: "remove", row }); }}>Remove assignment</button>
                </div>
              </li>)}</ul></details> : "Unassigned"}</td>
          <td role="cell" className="people-state"><span className={`people-status people-status-${personStatus(person).toLowerCase()}`}>{statusLabels[personStatus(person)] || personStatus(person)}</span></td>
          <td role="cell" className="people-row-actions"><div className="people-actions">
            <button type="button" className="ghost-button" disabled={busy} aria-label={`Edit ${person.name}`} onClick={() => { setPasswordId(""); edit(person); }}>{kind === "faculty" ? "Edit profile" : "Edit"}</button>
            {kind === "students" ? <button type="button" className="ghost-button" disabled={busy} onClick={() => { setEditor(null); setPasswordId(person.id); }}>Reset password</button> :
              <label className="ghost-button people-photo-control">Upload photo<input disabled={busy} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPhoto(person.id, file); }} /></label>}
            <button type="button" className="danger-button" disabled={busy} aria-label={`Delete ${person.name}`} onClick={() => remove({ kind, id: person.id })}>{kind === "faculty" ? "Delete profile" : "Delete"}</button>
          </div></td>
        </tr>;
      })}
    </tbody></table></div>}
    {data && !filtered.length && <p className="people-empty">{query.trim() || status || survey || section || (kind === "faculty" && (facultySemester || facultySurvey)) ? "No matches. Try another search or adjust your filters." : kind === "students" ? "No students in the Library yet." : "No faculty in the Library yet."}</p>}

    <dialog ref={assignmentDialog} className="people-removal-dialog people-assignment-dialog" aria-labelledby="people-assignment-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) setAssignmentEdit(undefined); }}>
      {assignmentEdit && <form className="stack-form" onSubmit={(event) => { event.preventDefault(); void saveAssignment(); }}>
        <h3 id="people-assignment-title">{assignmentEdit.mode === "edit" ? "Edit teaching assignment" : "Remove teaching assignment?"}</h3>
        <div>{assignmentEdit.row.moduleName} · {placementLabel(assignmentEdit.row.survey)} · Section {assignmentEdit.row.section}</div>
        {assignmentEdit.mode === "remove" ? <div>This removes the assignment from pending feedback for this batch and semester. Past feedback and other assignments stay in place.</div> : <>
          <label>Section<select required value={assignmentEdit.row.sectionId} onChange={(event) => {
            const sectionId = event.target.value;
            setAssignmentEdit({ ...assignmentEdit, row: { ...assignmentEdit.row, sectionId, section: sectionById.get(sectionId)?.name || "" } });
          }}>{data?.sections.filter((item) => item.surveyKey === assignmentEdit.row.surveyKey).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Faculty<select required value={assignmentEdit.row.teacherId} onChange={(event) => setAssignmentEdit({ ...assignmentEdit, row: { ...assignmentEdit.row, teacherId: event.target.value } })}>
            {data?.faculty.filter((item) => item.active || item.id === assignmentEdit.row.teacherId).map((item) => <option key={item.id} value={item.id}>{item.name}{!item.active ? " (inactive)" : ""}</option>)}
          </select></label>
          <label>Module<input required value={assignmentEdit.row.moduleName} onChange={(event) => setAssignmentEdit({ ...assignmentEdit, row: { ...assignmentEdit.row, moduleName: event.target.value } })} /></label>
          <label>Module code<input value={assignmentEdit.row.moduleCode} onChange={(event) => setAssignmentEdit({ ...assignmentEdit, row: { ...assignmentEdit.row, moduleCode: event.target.value } })} /></label>
          <fieldset className="assignment-types people-assignment-types"><legend>Teaching types</legend>{teachingTypes.map((type) =>
            <label key={type}><input type="checkbox" checked={assignmentEdit.row[type]} onChange={(event) => setAssignmentEdit({ ...assignmentEdit, row: { ...assignmentEdit.row, [type]: event.target.checked } })} />{type[0].toUpperCase() + type.slice(1)}</label>
          )}</fieldset>
        </>}
        {assignmentError && <div className="form-error" role="alert">{assignmentError}</div>}
        <div className="people-actions">
          <button autoFocus type="button" className="ghost-button" disabled={busy} onClick={() => setAssignmentEdit(undefined)}>Cancel</button>
          <button className={assignmentEdit.mode === "edit" ? "primary-button" : "danger-button"} disabled={busy}>{busy ? "Saving…" : assignmentEdit.mode === "edit" ? "Save assignment" : "Remove assignment"}</button>
        </div>
      </form>}
    </dialog>
    <dialog ref={removalDialog} className="people-removal-dialog" aria-labelledby="people-removal-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) setRemoval(undefined); }}>
      {removal && <>
        <h3 id="people-removal-title">Remove {removal.name}?</h3>
        <p>{removal.detail}</p>
        {removalError && <p className="form-error" role="alert">{removalError}</p>}
        <div className="people-actions">
          <button autoFocus type="button" className="ghost-button" disabled={busy} onClick={() => setRemoval(undefined)}>{removal.action === "blocked" ? "Close" : "Cancel"}</button>
          {removal.action !== "blocked" && <button type="button" className="danger-button" disabled={busy} onClick={() => remove(removal, removal.action)}>{busy ? "Saving…" : removalLabels[removal.action]}</button>}
        </div>
      </>}
    </dialog>
  </section>;
}
