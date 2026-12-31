"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import FeedbackForm, { type StudentView, type SurveyView } from "@/components/FeedbackForm";
import { LIKERT_LABELS, SEMESTERS, type QuestionType } from "@/lib/questions";
import FeedbackCollection from "@/components/FeedbackCollection";
import PeopleLibrary from "@/components/PeopleLibrary";
import SurveyAssignments from "@/components/SurveyAssignments";
import SurveyStudentImport from "@/components/SurveyStudentImport";
import type { TeachingAssignment } from "@/lib/models";
import { studentResponseCsv, studentResponseFilename } from "@/lib/student-response-csv";

type AdminData = { survey: SurveyView; surveys: SurveyView[]; students: StudentRow[]; stats: { students: number; submissions: number; completion: number }; recent: { studentName: string; studentEmail: string; submittedAt: string }[] };
type StudentRow = StudentView & { _id: string; active: boolean; surveyKey: string; submitted: boolean };
const defaultRound = (survey?: SurveyView) => survey?.rounds?.find((item) => item.status === "OPEN")?.id || survey?.rounds?.filter((item) => item.status === "CLOSED").at(-1)?.id || survey?.rounds?.[0]?.id || "";
const labelSurvey = (survey: SurveyView) => {
  const batch = survey.batchName?.trim();
  if (batch === survey.semester || batch?.startsWith(`${survey.semester} · `)) return batch;
  return [survey.semester, batch].filter(Boolean).join(" · ");
};
const previewStudent: StudentView = { name: "Sample Student", studentId: "SAMPLE-001", email: "student@example.edu", program: "B.Sc. (Hons) in Information Technology", level: "Level 2", semester: "Semester 4" };

export default function AdminPage() {
  const router = useRouter();
  const [data, setData] = useState<AdminData | null>(null);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [tab, setTab] = useState<"overview" | "survey" | "students" | "collection" | "preview" | "reports">("overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewSurveyKey, setPreviewSurveyKey] = useState("");
  const [librarySurveyKey, setLibrarySurveyKey] = useState("");
  const [libraryKind, setLibraryKind] = useState<"students" | "faculty">("students");
  useEffect(() => { load(); }, []);
  const [reportSurveyKey, setReportSurveyKey] = useState("");
  const [reportRoundId, setReportRoundId] = useState("");
  async function load() { try { const overview = await fetch("/api/admin/overview"); if (overview.status === 401) return router.replace("/adminfeedback"); const result = await overview.json(); if (!overview.ok) throw new Error(result.error); setData(result); setStudents(result.students || []); setReportSurveyKey((current) => current || result.surveys?.[0]?.key || result.survey?.key || ""); } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to load admin workspace."); } }
  async function logoutOnError() { await fetch("/api/auth/logout", { method: "POST" }); router.replace("/login"); }
  if (error) return <main className="app-shell"><AppHeader admin /><div className="center-error"><h2>Could not load admin workspace</h2><p>{error}</p><button className="ghost-button" onClick={logoutOnError}>Return to sign in</button></div></main>;
  if (!data) return <div className="page-loader"><div className="spinner" />Loading administration...</div>;
  const reportSurvey = data.surveys.find((item) => item.key === reportSurveyKey);
  const exportRound = reportSurvey?.rounds?.some((item) => item.id === reportRoundId) ? reportRoundId : defaultRound(reportSurvey);
  return <main className="app-shell"><AppHeader admin /><div className="page-wrap admin-wrap"><div className="admin-heading"><div><div className="eyebrow">ADMINISTRATION · {data.survey.academicYear}</div><h1>Feedback Administration</h1><p>Manage surveys, students, teaching assignments, and reports.</p></div><div className="report-download"><label>Report semester<select value={reportSurveyKey} onChange={(event) => setReportSurveyKey(event.target.value)}>{data.surveys.map((survey) => <option key={survey.key} value={survey.key}>{labelSurvey(survey)}</option>)}</select></label><label>Report round<select value={exportRound} onChange={(event) => setReportRoundId(event.target.value)}>{reportSurvey?.rounds?.map((item) => <option key={item.id} value={item.id}>Round {item.number}</option>)}</select></label><button className="primary-button" onClick={() => downloadReport(reportSurveyKey, exportRound)} disabled={!exportRound}>Download Excel <span>↓</span></button></div></div><div className="admin-tabs">{([["overview", "Overview"], ["survey", "Survey setup"], ["students", "Library"], ["collection", "Feedback Collection"], ["preview", "Student preview"], ["reports", "Reports"]] as const).map(([value, label]) => <button key={value} className={tab === value ? "active" : ""} disabled={saving} onClick={() => { setTab(value); setNotice(""); if (value === "students") { setLibrarySurveyKey(""); setLibraryKind("students"); } }}>{label}{value === "students" && <span className="tab-count">{students.length}</span>}</button>)}</div>{notice && <div className="toast success-toast">{notice}</div>}{tab === "overview" && <Overview data={data} setTab={setTab} onExport={() => downloadReport(reportSurveyKey, exportRound)} />}{tab === "survey" && <SurveySettings students={students} survey={data.surveys.find((item) => item.key === previewSurveyKey) || data.survey} surveys={data.surveys} saving={saving} setSaving={setSaving} onStudentsImported={load} onManageRoster={(key, kind) => { setPreviewSurveyKey(key); setLibrarySurveyKey(key); setLibraryKind(kind); setTab("students"); setNotice(""); }} onPreview={(key) => { setPreviewSurveyKey(key); setTab("preview"); setNotice(""); }} onSaved={(survey, surveys, message) => { setData((current) => current ? { ...current, survey, surveys } : current); setReportSurveyKey(survey.key || ""); setNotice(message || "Survey saved."); }} />}{tab === "students" && <PeopleLibrary onChanged={load} initialSurveyKey={librarySurveyKey} initialKind={libraryKind} />}{tab === "collection" && <FeedbackCollection surveys={data.surveys} onChanged={load} />}{tab === "preview" && <PreviewPanel surveys={data.surveys} students={students} initialKey={previewSurveyKey} onSetup={(key) => { setPreviewSurveyKey(key); setTab("survey"); }} />}{tab === "reports" && <ReportsPanel surveys={data.surveys} students={students} />}</div></main>;
}

function Overview({ data, setTab, onExport }: { data: AdminData; setTab: (tab: "overview" | "survey" | "students" | "collection" | "preview" | "reports") => void; onExport: () => void }) {
  return <><div className="metric-grid"><Metric label="Active students" value={data.stats.students} detail="from your current roster" tone="blue" /><Metric label="Responses received" value={data.stats.submissions} detail={`of ${data.stats.students} students`} tone="green" /><Metric label="Completion rate" value={`${data.stats.completion}%`} detail={data.survey.rounds?.find((item) => item.status === "OPEN") ? `Round ${data.survey.rounds.find((item) => item.status === "OPEN")?.number}` : "No open round"} tone="orange" /><Metric label="Faculty covered" value={data.survey.faculty.length} detail="in the active survey" tone="purple" /></div><div className="overview-grid"><section className="panel"><div className="panel-heading"><div><div className="eyebrow">CURRENT SURVEY</div><h2>{data.survey.moduleName}</h2></div><button className="text-button" onClick={() => setTab("survey")}>Edit setup →</button></div><div className="survey-detail-grid"><span><b>Semester</b>{data.survey.semester}</span><span><b>Module code</b>{data.survey.moduleCode || "Not set"}</span><span><b>Academic year</b>{data.survey.academicYear}</span><span><b>Status</b><i className={data.survey.isOpen === false ? "status-closed" : "status-open"}>{data.survey.isOpen === false ? "Closed" : "Open"}</i></span></div><div className="faculty-chips">{data.survey.faculty.map((faculty) => <span key={faculty}>{faculty}</span>)}</div></section><section className="panel"><div className="panel-heading"><div><div className="eyebrow">LATEST ACTIVITY</div><h2>Recent submissions</h2></div><button className="text-button" onClick={onExport}>Export →</button></div>{data.recent.length ? <div className="activity-list">{data.recent.map((item) => <div className="activity-row" key={`${item.studentEmail}-${item.submittedAt}`}><span className="activity-avatar">{item.studentName.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span><div><b>{item.studentName}</b><small>{item.studentEmail}</small></div><time>{new Date(item.submittedAt).toLocaleDateString()}</time></div>)}</div> : <div className="empty-state"><span>◌</span><p>No submissions yet. Your activity will appear here.</p></div>}</section></div><section className="next-step"><div className="next-step-icon">✦</div><div><b>Recommended next step</b><p>Import your current student CSV, then use Student preview to verify the faculty list before sending the login link.</p></div><button className="ghost-button" onClick={() => setTab("survey")}>Import roster →</button></section></>;
}

function Metric({ label, value, detail, tone }: { label: string; value: number | string; detail: string; tone: string }) { return <div className={`metric-card ${tone}`}><div className="metric-icon">{tone === "blue" ? "◈" : tone === "green" ? "✓" : tone === "orange" ? "◔" : "✦"}</div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>; }

function PreviewPanel({ surveys, students, initialKey, onSetup }: {
  surveys: SurveyView[]; students: StudentRow[]; initialKey: string; onSetup: (key: string) => void;
}) {
  const [selectedKey, setSelectedKey] = useState(initialKey);
  const [section, setSection] = useState("");
  const [studentId, setStudentId] = useState("");
  const survey = surveys.find((item) => item.key === selectedKey) || surveys[0];
  if (!survey?.key) return <section className="panel preview-empty">
    <h2>No survey to preview</h2><button type="button" className="ghost-button" onClick={() => onSetup("")}>Go to Survey setup</button>
  </section>;

  const sections = [...(survey.sections || [])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const activeSection = sections.includes(section) ? section :
    sections.find((name) => survey.assignments?.some((item) => item.section === name)) || sections[0] || "";
  const semesterStudents = students.filter((student) => student.surveyKey === survey.key && student.active && student.section === activeSection);
  const selectedStudent = semesterStudents.find((student) => student.studentId === studentId);
  const assignments = (survey.assignments || []).filter((item) => (item.section || item.sections?.[0]) === activeSection);
  const previewSurvey = { ...survey, semester: labelSurvey(survey), assignments, faculty: [...new Set(assignments.map((item) => item.facultyName))] };
  const student = selectedStudent || { ...previewStudent, semester: previewSurvey.semester, section: activeSection };

  return <div className="preview-shell">
    <div className="preview-banner">
      <div><b>Student preview</b><span>See the saved teaching assignments for a section.</span></div>
      <label className="preview-select">Batch and semester<select value={survey.key} onChange={(event) => { setSelectedKey(event.target.value); setSection(""); setStudentId(""); }}>
        {surveys.map((item) => <option key={item.key} value={item.key}>{labelSurvey(item)}</option>)}
      </select></label>
      {!!sections.length && <label className="preview-select">Student section<select value={activeSection} onChange={(event) => { setSection(event.target.value); setStudentId(""); }}>
        {sections.map((item) => <option key={item}>{item}</option>)}
      </select></label>}
      {!!semesterStudents.length && <label className="preview-select">Student<select value={studentId} onChange={(event) => setStudentId(event.target.value)}>
        <option value="">Sample student</option>
        {semesterStudents.map((item) => <option key={item.studentId} value={item.studentId}>{item.name} · {item.email}</option>)}
      </select></label>}
    </div>
    {assignments.length ? <FeedbackForm key={JSON.stringify([survey.key, activeSection, studentId])} survey={previewSurvey} student={student} readOnly /> :
      <section className="panel preview-empty">
        <h2>{activeSection ? `No teaching assignments for ${activeSection}` : "No sections in this survey"}</h2>
        <button type="button" className="ghost-button" onClick={() => onSetup(survey.key || "")}>Go to Survey setup</button>
      </section>}
  </div>;
}

function SurveyRegistry({ surveys, students, selectedKey, disabled, onSelect }: {
  surveys: SurveyView[]; students: StudentRow[]; selectedKey?: string; disabled: boolean; onSelect: (survey: SurveyView) => void;
}) {
  return <section className="panel survey-registry">
    <div className="panel-heading"><h2>Surveys</h2></div>
    {surveys.length ? <div className="survey-registry-grid">{surveys.map((item) => {
      const assigned = students.filter((student) => student.surveyKey === item.key).length;
      const round = item.rounds?.find((entry) => entry.status === "OPEN");
      const label = labelSurvey(item);
      const title = [item.moduleName === item.batchName || item.moduleName === label ? "" : item.moduleName, item.moduleCode].filter(Boolean).join(" · ");
      return <button type="button" className="survey-registry-card" key={item.key} disabled={disabled}
        aria-pressed={item.key === selectedKey} onClick={() => onSelect(item)}>
        <span className="survey-registry-top">
          <span><b>{label}</b>{title && <small>{title}</small>}</span>
          <span className={`status-pill ${round ? "open" : "closed"}`}>{round ? `Round ${round.number} open` : "No open round"}</span>
        </span>
        <span className="survey-registry-meta"><span><b>{item.faculty.length}</b> faculty</span><span><b>{assigned}</b> students</span></span>
      </button>;
    })}</div> : <p>No surveys yet.</p>}
  </section>;
}

function SurveySettings({ survey, surveys, students, saving, setSaving, onSaved, onStudentsImported, onPreview, onManageRoster }: {
  survey: SurveyView; surveys: SurveyView[]; students: StudentRow[]; saving: boolean; setSaving: (value: boolean) => void;
  onSaved: (survey: SurveyView, surveys: SurveyView[], message?: string) => void;
  onStudentsImported: () => void;
  onPreview: (key: string) => void;
  onManageRoster: (key: string, kind: "students" | "faculty") => void;
}) {
  const emptySurvey: SurveyView = {
    semester: SEMESTERS[0], batchName: "", academicYear: survey.academicYear, moduleName: "", moduleCode: "",
    faculty: [], isOpen: true, sections: [], assignments: []
  };
  const [form, setForm] = useState<SurveyView>(survey.key === "active" ? emptySurvey : survey);
  const [saved, setSaved] = useState<SurveyView>(form);
  const [newSections, setNewSections] = useState("");
  const [assignmentsDirty, setAssignmentsDirty] = useState(false);
  const detailsDirty = form !== saved || !!newSections.trim();
  const [error, setError] = useState("");
  const [deleteInfo, setDeleteInfo] = useState<{ semester: string; academicYear: string; students: number; responses: number; assignments: number } | null>(null);

  function select(next: SurveyView) {
    setForm(next);
    setSaved(next);
    setNewSections("");
    setError("");
    setAssignmentsDirty(false);
  }

  function choose(next: SurveyView) {
    if (saving || next.key === saved.key && next.key) return;
    if ((detailsDirty || assignmentsDirty) && !window.confirm("Discard unsaved changes to this survey?")) return;
    select(next);
  }

  async function persist(assignments?: TeachingAssignment[]) {
    setSaving(true);
    setError("");
    try {
      const payload = assignments ? { ...saved, assignments, expectedAssignmentIds: saved.assignments?.map(({ id }) => id) || [] } :
        { ...form, moduleName: form.moduleName.trim() || labelSurvey(form), assignments: undefined, sections: newSections.split(",") };
      const response = await fetch("/api/admin/settings", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save survey.");
      if (assignments && detailsDirty) {
        setSaved(result.survey);
        setForm((current) => ({ ...current, assignments: result.survey.assignments }));
      } else if (!assignments && assignmentsDirty) {
        const next = { ...result.survey, assignments: saved.assignments };
        setSaved(next);
        setForm(next);
        setNewSections("");
      } else {
        select(result.survey);
      }
      onSaved(result.survey, result.surveys);
      return true;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not save survey.";
      setError(message);
      if (assignments) throw new Error(message);
      return false;
    } finally { setSaving(false); }
  }

  async function requestDelete() {
    const response = await fetch("/api/admin/settings/" + encodeURIComponent(saved.key || ""));
    const result = await response.json();
    if (!response.ok || result.stats.responses || result.stats.students) {
      setError(result.error || "Close this survey to preserve its roster and responses.");
      return;
    }
    setDeleteInfo({ ...result.survey, ...result.stats });
  }

  async function confirmDelete(confirmation: string) {
    const response = await fetch("/api/admin/settings/" + encodeURIComponent(saved.key || ""), {
      method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation })
    });
    if (!response.ok) {
      setError((await response.json()).error);
      return false;
    }
    const remaining = surveys.filter((item) => item.key !== saved.key);
    const next = remaining[0] || emptySurvey;
    select(next);
    setDeleteInfo(null);
    onSaved(next, remaining, "Survey deleted.");
    return true;
  }

  function openLibrary(kind: "students" | "faculty") {
    if ((!detailsDirty && !assignmentsDirty) || window.confirm("Discard unsaved changes and open the Library?")) {
      onManageRoster(saved.key || "", kind);
    }
  }

  return <div className="survey-setup"><SurveyRegistry surveys={surveys} students={students} selectedKey={saved.key} disabled={saving} onSelect={choose} /><div className="setup-layout">
    <form className="panel setup-form" onSubmit={(event) => { event.preventDefault(); void persist(); }}>
      <div className="panel-heading"><h2>Survey details</h2><button type="button" className="text-button" disabled={saving} onClick={() => choose(emptySurvey)}>＋ New survey</button></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <label className="survey-picker">Survey<select value={form.key || ""} disabled={saving} onChange={(event) => choose(surveys.find((item) => item.key === event.target.value) || emptySurvey)}>
        <option value="">New survey</option>{surveys.map((item) => <option key={item.key} value={item.key}>{labelSurvey(item)}</option>)}
      </select></label>
      <fieldset className="form-grid setup-fields" disabled={saving}>
        <label>Batch name<input required value={form.batchName || ""} onChange={(event) => setForm({ ...form, batchName: event.target.value })} /></label>
        <label>Semester<select disabled={!!form.key} value={form.semester} onChange={(event) => setForm({ ...form, semester: event.target.value })}>{SEMESTERS.map((semester) => <option key={semester}>{semester}</option>)}</select></label>
        <label>Academic year<input required value={form.academicYear} onChange={(event) => setForm({ ...form, academicYear: event.target.value })} /></label>
        <label>Survey title (optional)<input value={form.moduleName} placeholder={labelSurvey(form)} onChange={(event) => setForm({ ...form, moduleName: event.target.value })} /></label>
        <label>Module code<input value={form.moduleCode} onChange={(event) => setForm({ ...form, moduleCode: event.target.value })} /></label>
        <label>New sections<input value={newSections} onChange={(event) => setNewSections(event.target.value)} placeholder="A6, A7, A8" /></label>
      </fieldset>
      {!!saved.sections?.length && <p>Sections {saved.sections.join(", ")}</p>}
      {!saved.key && <p>Save the survey to import faculty assignments and students.</p>}
      <div className="setup-actions">
        <button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save survey settings"}</button>
        {saved.key && <button className="ghost-button" type="button" disabled={saving} onClick={() => {
          if ((!detailsDirty && !assignmentsDirty) || window.confirm("Discard unsaved changes and open Student preview?")) onPreview(saved.key || "");
        }}>Open Student preview</button>}
        {saved.key && <button className="danger-button" type="button" disabled={saving} onClick={requestDelete}>Delete empty survey</button>}
      </div>
    </form>
    {saved.key && <section className="panel faculty-editor"><SurveyAssignments key={saved.key} survey={saved} disabled={saving} onDirtyChange={setAssignmentsDirty} onSave={persist} onManageFaculty={() => openLibrary("faculty")} /></section>}
  </div>
  {saved.key && <SurveyStudentImport key={saved.key} surveyKey={saved.key} sections={saved.sections || []}
    count={students.filter((student) => student.surveyKey === saved.key).length} disabled={saving} onImported={onStudentsImported} onBusyChange={setSaving}
    onManage={() => openLibrary("students")} />}
  {deleteInfo && <DeleteSurveyModal details={deleteInfo} onCancel={() => setDeleteInfo(null)} onConfirm={confirmDelete} />}</div>;
}

function DeleteSurveyModal({ details, onCancel, onConfirm }: { details: { semester: string; academicYear: string; students: number; responses: number; assignments: number }; onCancel: () => void; onConfirm: (confirmation: string) => Promise<boolean> }) {
  const [value, setValue] = useState(""); const [deleting, setDeleting] = useState(false);
  const expected = details.responses ? details.semester : "DELETE";
  async function remove() { setDeleting(true); const ok = await onConfirm(value); setDeleting(false); if (!ok) return; }
  return <div className="modal-backdrop"><div className="review-modal delete-survey-modal"><div className="modal-kicker">DELETE SURVEY</div><h2>Delete {details.semester} Survey?</h2><p>{details.responses ? `Warning: this survey contains ${details.responses} submitted feedback responses. Deleting it permanently removes those responses.` : "This survey has no submitted responses and is safe to delete."}</p><div className="delete-details"><span>Academic year</span><b>{details.academicYear}</b><span>Students</span><b>{details.students}</b><span>Teaching assignments</span><b>{details.assignments}</b><span>Responses</span><b>{details.responses}</b></div><label className="delete-confirmation">Type <b>{expected}</b> to confirm<input value={value} onChange={(event) => setValue(event.target.value)} autoFocus /></label><div className="modal-actions"><button type="button" className="ghost-button" onClick={onCancel} disabled={deleting}>Cancel</button><button type="button" className="danger-button" onClick={remove} disabled={value !== expected || deleting}>{deleting ? "Deleting..." : "Delete Survey"}</button></div></div></div>;
}
type ReportRow = { assignmentId: string; teacher: string; semester: string; section: string; subject: string; teachingTypes: string[]; totalStudents: number; responses: number; totalMarks: number; maximumMarks: number; averageMarks: number; percentage: number; remarks: string };
type StudentReportRow = { studentId: string; name: string; email: string; semester: string; section: string; assignedReviews: number; completedReviews: number; progress: number; status: string; submittedAt: string | null };
type ReportData = { semester: { key: string; name: string; academicYear: string; eligibilityReconstructed?: boolean }; formVersion: number; teacherRows: ReportRow[]; studentRows: StudentReportRow[]; options: { sections: string[]; teachers: string[]; modules: string[]; students: { id: string; name: string; section: string }[] }; teacherSummary: { teachers: number; sections: number; eligibleEvaluations: number; responses: number; responseRate: number; score: number }; studentSummary: { total: number; completed: number; incomplete: number; notStarted: number; completionRate: number } };
type FormVersionOption = { version: number; label: string };
type QuestionResult = { number: number; question: string; type: QuestionType; maxMarks: number; comments: string[]; responses: number; yes: number; no: number; ratingCounts: number[]; positiveRate: number | null; averageRating: number | null };
type TeacherDetail = { teacher: string; module: string; semester: string; section: string; teachingTypes: string[]; eligibleStudents: number; responses: number; responseRate: number; averageMarks: number; maxMarks: number; percentage: number; remarks: string; questions: QuestionResult[] };
type DetailedReport = { total: number; page: number; pageSize: number; questions: { id: string; order: number; text: string }[]; rows: { responseId: string; semester: string; section: string; teacher: string; subject: string; teachingTypes: string[]; submittedAt: string; answers: (string | number)[] }[] };

function ReportsPanel({ surveys, students }: { surveys: SurveyView[]; students: StudentRow[] }) {
  const [mode, setMode] = useState<"teacher" | "detailed" | "student">("teacher");
  const [filters, setFilters] = useState({ key: surveys[0]?.key || "", roundId: defaultRound(surveys[0]), section: "", studentId: "", status: "all", teacher: "", module: "", teachingType: "", formVersion: "" });
  const [appliedFilters, setAppliedFilters] = useState({ key: surveys[0]?.key || "", roundId: defaultRound(surveys[0]), section: "", studentId: "", status: "all", teacher: "", module: "", teachingType: "", formVersion: "" });
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailed, setDetailed] = useState<DetailedReport | null>(null);
  const [detailedPage, setDetailedPage] = useState(1);
  const [downloadType, setDownloadType] = useState("complete");
  const [detail, setDetail] = useState<TeacherDetail | null>(null);
  const [forms, setForms] = useState<{ key: string; versions: FormVersionOption[] }>({ key: "", versions: [] });
  const [studentDetail, setStudentDetail] = useState<{ name: string; email: string; semester: string; section: string; assignedReviews: number; completedReviews: number; progress: number; reviews: { teacher: string; module: string; teachingTypes: string[]; status: string; submittedAt: string | null }[] } | null>(null);
  const requestId = useRef(0);
  // Only the filters visible in a view apply to it.
  const filtersFor = (view: typeof mode) => view === "student" ? { ...filters, teacher: "", module: "", teachingType: "", formVersion: "" } : { ...filters, studentId: "", status: "all" };
  const load = async (page = 1, selectedMode = mode) => {
    const id = ++requestId.current;
    if (!filters.key || !filters.roundId) { setLoading(false); return; }
    const requestedFilters = filtersFor(selectedMode);
    setLoading(true);
    setError("");
    const query = new URLSearchParams(Object.entries(requestedFilters).filter(([, value]) => value));
    if (selectedMode === "detailed") {
      query.set("view", "detailed");
      query.set("page", String(page));
      query.set("pageSize", "25");
    }
    try {
      const response = await fetch(`/api/admin/reports?${query}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load report data.");
      if (id !== requestId.current) return;
      setForms({ key: requestedFilters.roundId, versions: result.formVersions || [] });
      if (selectedMode === "detailed") { setDetailed(result); setDetailedPage(page); }
      else { setReport(result); setAppliedFilters(requestedFilters); }
    } catch (caught) {
      if (id === requestId.current) setError(caught instanceof Error ? caught.message : "Could not load report data.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };
  useEffect(() => {
    setReport(null);
    setDetailed(null);
    setDetail(null);
    setStudentDetail(null);
    void load();
    return () => { requestId.current += 1; };
  }, [filters.key, filters.roundId]);
  const update = (field: keyof typeof filters, value: string) => setFilters((current) => ({ ...current, [field]: value, ...(field === "key" ? { roundId: defaultRound(surveys.find((item) => item.key === value)), section: "", studentId: "", teacher: "", module: "", formVersion: "" } : field === "roundId" ? { section: "", studentId: "", teacher: "", module: "", formVersion: "" } : field === "section" ? { studentId: "" } : {}) }));
  const clear = () => setFilters((current) => ({ ...current, section: "", studentId: "", status: "all", teacher: "", module: "", teachingType: "", formVersion: "" }));
  const selectedSurvey = surveys.find((survey) => survey.key === filters.key);
  const availableSections = [...new Set([...(selectedSurvey?.sections || []), ...(appliedFilters.key === filters.key ? report?.options.sections || [] : [])])];
  const currentStudents = students.filter((student) => student.surveyKey === filters.key && student.active)
    .map((student) => ({ studentId: student.studentId, name: student.name, section: student.section }));
  const historicalStudents = appliedFilters.key === filters.key
    ? (report?.options.students || []).map((student) => ({ ...student, studentId: student.id })) : [];
  const availableStudents = [...new Map([...currentStudents, ...historicalStudents].map((student) => [student.studentId, student])).values()]
    .filter((student) => !filters.section || student.section === filters.section);
  const download = () => { const type = mode === "teacher" ? downloadType : mode; const query = new URLSearchParams(Object.entries({ ...filtersFor(mode), type }).filter(([, value]) => value) as [string, string][]); window.location.href = `/api/admin/export?${query}`; };
  const downloadStudentCsv = () => { if (!report?.studentRows.length) return; const blob = new Blob([studentResponseCsv(report.studentRows)], { type: "text/csv;charset=utf-8" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = studentResponseFilename(report.semester.name, appliedFilters.section, appliedFilters.status); link.click(); URL.revokeObjectURL(url); };
  const openDetail = async (assignmentId: string) => { const response = await fetch(`/api/admin/reports?assignmentId=${encodeURIComponent(assignmentId)}&formVersion=${report?.formVersion || ""}&key=${encodeURIComponent(appliedFilters.key)}&roundId=${encodeURIComponent(appliedFilters.roundId)}`); const result = await response.json(); if (response.ok) setDetail(result.detail); };
  const openStudentDetail = async (studentId: string) => { const response = await fetch(`/api/admin/reports?studentDetailId=${encodeURIComponent(studentId)}&key=${encodeURIComponent(appliedFilters.key)}&roundId=${encodeURIComponent(appliedFilters.roundId)}`); const result = await response.json(); if (response.ok) setStudentDetail(result.studentDetail); };
  return <section className="reports-panel"><div className="panel-heading reports-heading"><div><div className="eyebrow">REPORTING</div><h2>Feedback Reports</h2><p className="panel-copy">Review teacher feedback results and student submission activity.</p></div></div><div className="report-filters"><label>Semester<select value={filters.key} onChange={(event) => update("key", event.target.value)}>{surveys.map((survey) => <option key={survey.key} value={survey.key}>{labelSurvey(survey)}</option>)}</select></label><label>Feedback round<select value={filters.roundId} onChange={(event) => update("roundId", event.target.value)}>{selectedSurvey?.rounds?.map((item) => <option key={item.id} value={item.id}>Round {item.number} · {item.status.toLowerCase()}</option>)}</select></label><label>Section<select value={filters.section} onChange={(event) => update("section", event.target.value)}><option value="">All Sections</option>{availableSections.map((item) => <option key={item}>{item}</option>)}</select></label>{mode !== "student" && <><label>Teacher<select value={filters.teacher} onChange={(event) => update("teacher", event.target.value)}><option value="">All Teachers</option>{(report?.options.teachers || []).map((item) => <option key={item}>{item}</option>)}</select></label><label>Module<select value={filters.module} onChange={(event) => update("module", event.target.value)}><option value="">All Modules</option>{(report?.options.modules || []).map((item) => <option key={item}>{item}</option>)}</select></label><label>Teaching type<select value={filters.teachingType} onChange={(event) => update("teachingType", event.target.value)}><option value="">All Types</option><option value="L">Lecture</option><option value="T">Tutorial</option><option value="P">Practical</option></select></label>{forms.key === filters.roundId && forms.versions.length > 1 && <label>Feedback form<select value={filters.formVersion} onChange={(event) => update("formVersion", event.target.value)}>{forms.versions.map((form, index) => <option value={index === 0 ? "" : form.version} key={form.version}>{form.label}</option>)}</select></label>}</>}{mode === "student" && <><label>Student<select value={filters.studentId} onChange={(event) => update("studentId", event.target.value)}><option value="">All Students</option>{availableStudents.map((item) => <option value={item.studentId} key={item.studentId}>{item.name} · {item.section}</option>)}</select></label><label>Response Status<select value={filters.status} onChange={(event) => update("status", event.target.value)}><option value="all">All Students</option><option value="completed">Completed</option><option value="incomplete">Incomplete</option><option value="not_started">Not Started</option></select></label></>}<button className="primary-button" onClick={() => load(1)}>Apply Filters</button><button className="ghost-button" onClick={clear}>Clear</button>{mode === "student" && <button className="ghost-button" onClick={downloadStudentCsv} disabled={!report?.studentRows.length}>Download CSV</button>}{mode === "teacher" && <label>Download<select value={downloadType} onChange={(event) => setDownloadType(event.target.value)}><option value="complete">Complete Workbook</option><option value="teacher">Teacher Summary</option><option value="detailed">Detailed Responses</option><option value="student">Student Participation</option></select></label>}<button className="ghost-button" onClick={download}>Download Excel ↓</button></div><div className="report-mode"><button className={mode === "teacher" ? "active" : ""} onClick={() => { setMode("teacher"); void load(1, "teacher"); }}>Teacher Review</button><button className={mode === "detailed" ? "active" : ""} onClick={() => { setMode("detailed"); load(1, "detailed"); }}>Detailed Responses</button><button className={mode === "student" ? "active" : ""} onClick={() => { setMode("student"); void load(1, "student"); }}>Student Response</button></div>{loading ? <div className="report-loading"><span className="spinner" />Loading report data...</div> : error ? <div className="empty-state"><p>{error}</p><button className="ghost-button" onClick={() => load(detailedPage)}>Retry</button></div> : report && mode === "teacher" ? <><div className="metric-grid report-metrics"><Metric label="Teachers" value={report.teacherSummary.teachers} detail="in filtered results" tone="blue" /><Metric label="Sections" value={report.teacherSummary.sections} detail="represented" tone="purple" /><Metric label="Eligible evaluations" value={report.teacherSummary.eligibleEvaluations} detail="across assignments" tone="orange" /><Metric label="Feedback responses" value={report.teacherSummary.responses} detail={`${report.teacherSummary.responseRate.toFixed(2)}% response rate`} tone="green" /><Metric label="Feedback score" value={`${report.teacherSummary.score.toFixed(2)}%`} detail="weighted overall score" tone="green" /></div>{report.semester.eligibilityReconstructed && <p>Eligibility totals were reconstructed from available roster and submission records.</p>}<ReportTable rows={report.teacherRows} onDetail={openDetail} /></> : detailed && mode === "detailed" ? <DetailedResponsesTable data={detailed} onPage={(page) => load(page, "detailed")} /> : report ? <><div className="metric-grid report-metrics"><Metric label="Total students" value={report.studentSummary.total} detail="active roster" tone="blue" /><Metric label="Completed" value={report.studentSummary.completed} detail="all evaluations submitted" tone="green" /><Metric label="Incomplete" value={report.studentSummary.incomplete} detail="some evaluations submitted" tone="orange" /><Metric label="Not started" value={report.studentSummary.notStarted} detail="no evaluations submitted" tone="purple" /><Metric label="Completion rate" value={`${report.studentSummary.completionRate.toFixed(2)}%`} detail="completed students" tone="green" /></div><StudentReportTable rows={report.studentRows} onDetail={openStudentDetail} /></> : null}{detail && <ReportDetail detail={detail} onClose={() => setDetail(null)} />}{studentDetail && <StudentReportDetail detail={studentDetail} onClose={() => setStudentDetail(null)} />}</section>;
}

function ReportTable({ rows, onDetail }: { rows: ReportRow[]; onDetail: (id: string) => void }) { return <div className="report-table-wrap">{rows.length ? <table className="report-table"><thead><tr>{["Teacher", "Semester", "Section", "Subject", "Teaching Type", "Total Students", "Responses", "Total Marks", "Maximum Marks", "Average Marks", "Percentage", "Remarks", ""].map((head) => <th key={head}>{head}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.assignmentId}><td>{row.teacher}</td><td>{row.semester}</td><td>{row.section}</td><td>{row.subject}</td><td><span className="report-types">{row.teachingTypes.map((type) => <i key={type}>{type}</i>)}</span></td><td>{row.totalStudents}</td><td>{row.responses}</td><td>{row.totalMarks}</td><td>{row.maximumMarks}</td><td>{row.averageMarks.toFixed(2)}</td><td>{row.percentage.toFixed(2)}%</td><td>{row.remarks}</td><td><button className="text-button" onClick={() => onDetail(row.assignmentId)}>View</button></td></tr>)}</tbody></table> : <div className="empty-state"><p>No feedback responses found for the selected filters.</p></div>}</div>; }
function DetailedResponsesTable({ data, onPage }: { data: DetailedReport; onPage: (page: number) => void }) { const pages = Math.max(1, Math.ceil(data.total / data.pageSize)); return <><div className="detailed-count">{data.total} anonymous teacher evaluations · page {data.page} of {pages}</div><div className="report-table-wrap"><table className="report-table detailed-table"><thead><tr>{["Response ID", "Semester", "Section", "Teacher", "Subject", "Teaching Type", "Submitted At", ...data.questions.map((question) => `Q${question.order}`)].map((head) => <th key={head} title={data.questions.find((question) => `Q${question.order}` === head)?.text}>{head}</th>)}</tr></thead><tbody>{data.rows.map((row) => <tr key={row.responseId}><td>{row.responseId}</td><td>{row.semester}</td><td>{row.section}</td><td>{row.teacher}</td><td>{row.subject}</td><td>{row.teachingTypes.join(" ")}</td><td>{new Date(row.submittedAt).toLocaleString()}</td>{row.answers.map((answer, index) => <td key={index}>{answer}</td>)}</tr>)}</tbody></table></div>{pages > 1 && <div className="report-pagination"><button className="ghost-button" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</button><span>Showing {(data.page - 1) * data.pageSize + 1}–{Math.min(data.page * data.pageSize, data.total)} of {data.total}</span><button className="ghost-button" disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>Next</button></div>}</>; }
function StudentReportTable({ rows, onDetail }: { rows: StudentReportRow[]; onDetail: (id: string) => void }) { return <div className="report-table-wrap">{rows.length ? <table className="report-table"><thead><tr>{["Student Name", "Email", "Semester", "Section", "Assigned Reviews", "Completed Reviews", "Progress", "Status", "Submitted At", ""].map((head) => <th key={head}>{head}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.studentId}><td>{row.name}</td><td>{row.email}</td><td>{row.semester}</td><td>{row.section}</td><td>{row.assignedReviews}</td><td>{row.completedReviews}</td><td><div className="progress-cell"><span>{row.progress.toFixed(2)}%</span><div className="progress-track"><div className="progress-fill" style={{ width: `${row.progress}%` }} /></div></div></td><td><span className={`report-status ${row.status.toLowerCase().replace(" ", "-")}`}>{row.status}</span></td><td>{row.submittedAt ? new Date(row.submittedAt).toLocaleString() : "Not submitted"}</td><td><button className="text-button" onClick={() => onDetail(row.studentId)}>View</button></td></tr>)}</tbody></table> : <div className="empty-state"><p>No students found for the selected filters.</p></div>}</div>; }
function ReportDetail({ detail, onClose }: { detail: TeacherDetail; onClose: () => void }) { return <div className="modal-backdrop"><section className="review-modal report-detail"><div className="modal-kicker">TEACHER REVIEW</div><h2>{detail.teacher}</h2><p>{detail.module} · {detail.semester} · {detail.section} · {detail.teachingTypes.join(" ")}</p><div className="review-summary"><span>Eligible students</span><b>{detail.eligibleStudents}</b><span>Responses</span><b>{detail.responses}</b><span>Response rate</span><b>{detail.responseRate.toFixed(2)}%</b><span>Average marks</span><b>{detail.averageMarks.toFixed(2)} / {detail.maxMarks}</b><span>Percentage</span><b>{detail.percentage.toFixed(2)}%</b><span>Remarks</span><b>{detail.remarks}</b></div><div className="question-analysis">{detail.questions.map((item) => <div key={item.number}><b>Question {item.number}</b><p>{item.question}</p><QuestionResultSummary item={item} /></div>)}</div><div className="modal-actions"><button className="primary-button" onClick={onClose}>Close</button></div></section></div>; }
function QuestionResultSummary({ item }: { item: QuestionResult }) {
  if (item.type === "text") return item.comments.length ? <ul className="question-comments">{item.comments.map((comment, index) => <li key={index}>{comment}</li>)}</ul> : <small>No comments</small>;
  if (item.type === "yesno") return <small>{`Yes: ${item.yes} · No: ${item.no} · Responses: ${item.responses} · Positive rate: ${(item.positiveRate || 0).toFixed(2)}%`}</small>;
  const average = `Average rating: ${(item.averageRating || 0).toFixed(2)} / ${item.maxMarks} · Responses: ${item.responses}`;
  if (item.type === "rating") return <small>{average}</small>;
  return <><small>{average} · Agree: {(item.positiveRate || 0).toFixed(2)}%</small><small className="rating-counts">{item.ratingCounts.map((count, index) => <span key={index}>{LIKERT_LABELS[index]}: <b>{count}</b></span>)}</small></>;
}
function StudentReportDetail({ detail, onClose }: { detail: { name: string; email: string; semester: string; section: string; assignedReviews: number; completedReviews: number; progress: number; reviews: { teacher: string; module: string; teachingTypes: string[]; status: string; submittedAt: string | null }[] }; onClose: () => void }) { return <div className="modal-backdrop"><section className="review-modal report-detail"><div className="modal-kicker">STUDENT RESPONSE</div><h2>{detail.name}</h2><p>{detail.email}<br />{detail.semester} · {detail.section}</p><div className="review-summary"><span>Assigned reviews</span><b>{detail.assignedReviews}</b><span>Completed reviews</span><b>{detail.completedReviews}</b><span>Progress</span><b>{detail.progress.toFixed(2)}%</b></div><div className="question-analysis">{detail.reviews.map((review) => <div key={`${review.teacher}-${review.module}`}><b>{review.teacher}</b><p>{review.module} · {review.teachingTypes.join(" ")}</p><small>{review.status}{review.submittedAt ? ` · ${new Date(review.submittedAt).toLocaleString()}` : ""}</small></div>)}</div><div className="modal-actions"><button className="primary-button" onClick={onClose}>Close</button></div></section></div>; }
function downloadReport(key: string, roundId: string) { if (key && roundId) window.location.href = `/api/admin/export?${new URLSearchParams({ key, roundId, type: "semester" })}`; }
