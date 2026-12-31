"use client";

import { useEffect, useState } from "react";
import { MAX_ROUND_HOURS, nepalDateTimeInput, roundTime } from "@/lib/round-schedule";
import type { RoundSummary, SurveyView } from "@/components/FeedbackForm";

type Participation = { id: string; name: string; email: string; section: string; eligible: boolean; submittedAt: string | null };
type CollectionRound = RoundSummary & { openedAt: string | null; closedAt: string | null; eligibilityReconstructed: boolean; students: Participation[] };
const statusLabel = { DRAFT: "Draft", SCHEDULED: "Scheduled", OPEN: "Open", CLOSED: "Closed" };
const date = roundTime;
const participation = (student: Participation) => student.submittedAt ? "Submitted" : student.eligible ? "Pending" : "No teaching assignments";

export default function FeedbackCollection({ surveys, onChanged }: { surveys: SurveyView[]; onChanged: () => void }) {
  const [key, setKey] = useState(surveys[0]?.key || "");
  const [selected, setSelected] = useState("");
  const [rounds, setRounds] = useState<CollectionRound[]>([]);
  const [section, setSection] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!key);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const round = rounds.find((item) => item.id === selected);
  const roundOne = rounds.find((item) => item.number === 1);
  const roundOneClosed = roundOne?.status === "CLOSED";
  const maySchedule = round?.number === 1 || roundOneClosed || !!roundOne?.scheduledEndAt;
  const [mode, setMode] = useState<"open" | "schedule" | "deadline" | "reopen">();
  const [when, setWhen] = useState("");
  const [hours, setHours] = useState(MAX_ROUND_HOURS);
  const startAt = when ? new Date(`${when}+05:45`).getTime() : NaN;
  const endAt = mode === "deadline" ? startAt : startAt + hours * 3_600_000;
  const otherRound = rounds.find((item) => item.id !== round?.id);
  const reopenBlock = otherRound?.status === "OPEN" ? `Close Round ${otherRound.number} before reopening this round.` :
    round?.number === 1 && otherRound?.openedAt ? "Round 1 cannot be reopened after Round 2 has opened." : "";
  const mayReopen = round?.status === "CLOSED" && !reopenBlock;
  const remainingMinutes = round?.scheduledEndAt ? Math.max(0, Math.ceil((Date.parse(round.scheduledEndAt) - clock) / 60_000)) : null;
  const previewEnd = Number.isFinite(endAt) ? new Date(endAt).toISOString() : null;

  function edit(action: "open" | "schedule" | "deadline" | "reopen") {
    if (!round) return;
    setMode(action);
    setError("");
    if (action === "reopen") { setHours(24); return; }
    const start = round.scheduledStartAt;
    const end = round.scheduledEndAt;
    setHours(start && end ? (Date.parse(end) - Date.parse(start)) / 3_600_000 : MAX_ROUND_HOURS);
    const defaultTime = action === "deadline" ? end || new Date(Date.now() + MAX_ROUND_HOURS * 3_600_000).toISOString() :
      start || new Date(Math.ceil(Math.max(Date.now() + 5 * 60_000, round.number === 2 ? Date.parse(roundOne?.scheduledEndAt || "") || 0 : 0) / 60_000) * 60_000).toISOString();
    setWhen(nepalDateTimeInput(defaultTime));
  }

  useEffect(() => {
    if (!key) return;
    const timer = setInterval(() => { setRefresh((value) => value + 1); setClock(Date.now()); }, 30_000);
    return () => clearInterval(timer);
  }, [key]);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    fetch(`/api/admin/collection?key=${encodeURIComponent(key)}`, { signal: controller.signal }).then(async (response) => {
      const result = await response.json() as { rounds: CollectionRound[]; error?: string };
      if (!response.ok) throw new Error(result.error || "Could not load feedback collection.");
      if (controller.signal.aborted) return;
      setRounds(result.rounds);
      setSelected((current) => result.rounds.some((item) => item.id === current)
        ? current : (result.rounds.find((item) => item.status === "OPEN") || result.rounds[0])?.id || "");
    }).catch((caught) => {
      if (!controller.signal.aborted) setError(caught.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [key, refresh]);

  async function change(action: "open" | "schedule" | "deadline" | "cancel" | "close" | "reopen") {
    if (!round || (action === "close" && !window.confirm(`Close Round ${round.number} and freeze its reporting totals?`))) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/collection", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, roundId: round.id, action, durationHours: hours,
          startAt: action === "schedule" && Number.isFinite(startAt) ? new Date(startAt).toISOString() : undefined,
          endAt: action === "deadline" ? previewEnd : undefined })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMode(undefined);
      setRefresh((value) => value + 1);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change round.");
    } finally { setBusy(false); }
  }

  return <section className="panel library-panel feedback-collection">
    <div className="panel-heading"><h2>Feedback Collection</h2></div>
    {error && <p role="alert" className="form-error">{error}</p>}
    {!surveys.length ? <p>Create a survey in Survey setup first.</p> : <>
      <label className="survey-picker">Batch and semester<select value={key} disabled={busy} onChange={(event) => {
        setKey(event.target.value); setLoading(true); setMode(undefined); setRounds([]); setSelected(""); setSection(""); setStatus(""); setError("");
      }}>{surveys.map((item) => <option key={item.key} value={item.key}>{item.batchName?.startsWith(`${item.semester} · `) || item.batchName === item.semester ? item.batchName : [item.semester, item.batchName].filter(Boolean).join(" · ")}</option>)}</select></label>
      <div className="collection-rounds">{rounds.map((item) => <button key={item.id} type="button" disabled={busy}
        aria-pressed={item.id === selected} className="collection-round" onClick={() => {
          setSelected(item.id); setSection(""); setStatus(""); setMode(undefined); setError("");
        }}>
        <strong>Round {item.number}</strong>
        <span className={`collection-status collection-status-${item.status.toLowerCase()}`}>{statusLabel[item.status]}</span>
        {item.status === "SCHEDULED" && <small>Opens {date(item.scheduledStartAt)} NPT</small>}
        {item.status === "OPEN" && <small>{item.scheduledEndAt ? `Closes ${date(item.scheduledEndAt)} NPT` : "No closing deadline"}</small>}
        {item.status === "CLOSED" && <small>Closed {date(item.closedAt)} · {item.students.filter((student) => student.submittedAt).length} submitted</small>}
      </button>)}</div>
      {loading ? <p role="status">Loading collection…</p> : round && <>
        <div className="panel-heading"><div><h3>Round {round.number}</h3>
          {round.status === "SCHEDULED" ? <p>{date(round.scheduledStartAt)} to {date(round.scheduledEndAt)} NPT</p> :
            <p>Opened {date(round.openedAt)} · Closed {date(round.closedAt)} (Nepal time)</p>}
          {round.status === "OPEN" && round.scheduledEndAt && <p>Closes {date(round.scheduledEndAt)} Nepal time{remainingMinutes !== null && remainingMinutes > 0 ? ` · ${Math.floor(remainingMinutes / 60)}h ${remainingMinutes % 60}m remaining` : ""}</p>}
        </div></div>
        <div className="assignment-actions">
          {round.status === "OPEN" && <>
            <button type="button" className="ghost-button" disabled={busy} onClick={() => edit("deadline")}>{round.scheduledEndAt ? "Edit deadline" : "Set deadline"}</button>
            <button type="button" className="danger-button" disabled={busy} onClick={() => change("close")}>Close early</button>
          </>}
          {(round.status === "DRAFT" || round.status === "SCHEDULED") && <>
            <button type="button" className="primary-button" disabled={busy || (round.number === 2 && !roundOneClosed)} onClick={() => edit("open")}>Open now</button>
            <button type="button" className="ghost-button" disabled={busy || !maySchedule} onClick={() => edit("schedule")}>{round.status === "SCHEDULED" ? "Edit schedule" : "Schedule round"}</button>
            {round.status === "SCHEDULED" && <button type="button" className="danger-button" disabled={busy} onClick={() => change("cancel")}>Cancel schedule</button>}
          </>}
          {round.status === "CLOSED" && !mode && <button type="button" className="primary-button" disabled={busy || !mayReopen} onClick={() => edit("reopen")}>Reopen for pending students</button>}
        </div>
        {round.status === "CLOSED" && reopenBlock && <p>{reopenBlock}</p>}
        {round.number === 2 && !roundOneClosed && !maySchedule && <p>Set a deadline for Round 1 or close it before scheduling Round 2.</p>}
        {mode && (mode === "reopen") === (round.status === "CLOSED") && <form className="collection-schedule" onSubmit={(event) => { event.preventDefault(); void change(mode); }}>
          <div className="form-grid">
            {mode !== "open" && mode !== "reopen" && <label>{mode === "deadline" ? "Closing time" : "Opening time"} (Nepal time)<input required type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} /></label>}
            {mode !== "deadline" && <label>Duration in hours<input required type="number" min="1" max={MAX_ROUND_HOURS} step="1" value={hours || ""} onChange={(event) => setHours(Number(event.target.value))} /><small>Up to 168 hours (7 days)</small></label>}
          </div>
          {mode === "reopen" ? <p>Reopens immediately for the {round.students.filter((student) => student.eligible && !student.submittedAt).length} pending students. Existing submissions are kept and cannot be resubmitted. Closes {date(new Date(clock + hours * 3_600_000).toISOString())} Nepal time.</p> :
            mode === "open" ? <p>Opens immediately. Estimated closing time {date(new Date(clock + hours * 3_600_000).toISOString())} Nepal time.</p> :
            previewEnd && <p>{mode === "schedule" && <>Opens {date(new Date(startAt).toISOString())} · </>}Closes {date(previewEnd)} NPT</p>}
          <div className="assignment-actions"><button className="primary-button" disabled={busy}>{mode === "open" ? "Confirm opening" : mode === "reopen" ? "Confirm reopening" : "Save " + mode}</button>
            <button type="button" className="ghost-button" disabled={busy} onClick={() => setMode(undefined)}>Cancel</button></div>
        </form>}
        {round.eligibilityReconstructed && <p>Eligibility totals were reconstructed from available roster and submission records.</p>}
        <p>{round.students.filter((student) => student.submittedAt).length} submitted · {round.students.filter((student) => student.eligible && !student.submittedAt).length} pending</p>
        <div className="form-grid">
          <label>Section<select value={section} onChange={(event) => setSection(event.target.value)}><option value="">All sections</option>{[...new Set(round.students.map((student) => student.section))].sort().map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Participation<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option>Submitted</option><option>Pending</option><option>No teaching assignments</option></select></label>
        </div>
        <div className="assignment-table-wrap"><table><thead><tr><th>Student</th><th>Section</th><th>Participation</th><th>Submitted at</th></tr></thead><tbody>
          {round.students.filter((student) => (!section || student.section === section) && (!status || participation(student) === status)).map((student) => <tr key={student.id}><td><b>{student.name}</b><br />{student.email}</td><td>{student.section}</td><td>{participation(student)}</td><td>{date(student.submittedAt)}</td></tr>)}
        </tbody></table></div>
      </>}
    </>}
  </section>;
}
