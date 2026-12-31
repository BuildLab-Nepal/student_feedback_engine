"use client";

import { useEffect, useMemo, useState } from "react";
import { CURRENT_FORM, LIKERT_LABELS, feedbackForm, type FeedbackQuestion } from "@/lib/questions";
import type { TeachingAssignment } from "@/lib/models";
import TeachingTypeBadges from "@/components/TeachingTypeBadges";

export type RoundSummary = { id: string; number: number; status: "DRAFT" | "SCHEDULED" | "OPEN" | "CLOSED"; scheduledStartAt?: string | null; scheduledEndAt?: string | null };
export type SurveyView = { key?: string; rounds?: RoundSummary[]; roundId?: string; roundNumber?: number; batchName?: string; sections?: string[]; eligibilityReconstructed?: boolean; semester: string; academicYear: string; moduleName: string; moduleCode: string; faculty: string[]; assignments?: TeachingAssignment[]; isOpen?: boolean };
export type StudentView = { name: string; studentId: string; email: string; program?: string; level?: string; semester?: string; section?: string };

const ALL_QUESTIONS = CURRENT_FORM.questions;
const REQUIRED_QUESTION_COUNT = ALL_QUESTIONS.filter((question) => question.required).length;

function answerKey(question: FeedbackQuestion, assignment: TeachingAssignment, index: number) { return `${question.number}_${assignment.id || index}`; }
function displayAnswer(question: FeedbackQuestion, answer?: string) {
  if (!answer) return question.type === "text" ? "No comment" : "No response";
  if (question.type === "yesno") return answer.toLowerCase() === "yes" ? "Yes" : "No";
  if (question.type === "likert") return `${answer} – ${LIKERT_LABELS[Number(answer) - 1] || ""}`;
  if (question.type === "rating") return `${answer} / 10`;
  return answer;
}

export default function FeedbackForm({ survey, student, readOnly = false, submitted = false, submittedAt, submittedFormVersion, submittedAnswers = {} }: { survey: SurveyView; student: StudentView; readOnly?: boolean; submitted?: boolean; submittedAt?: string | null; submittedFormVersion?: number | null; submittedAnswers?: Record<string, string> }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"form" | "review" | "submitted" | "submittedSummary">(submitted ? "submittedSummary" : "form");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const assignments = survey.assignments ?? survey.faculty.map((facultyName, index) => ({ id: `legacy-${survey.key || "survey"}-${index}`, facultyKey: facultyName, facultyName, moduleName: survey.moduleName, moduleCode: survey.moduleCode, classType: "Lecture" as const, sections: [] }));
  const completed = useMemo(() => ALL_QUESTIONS.filter((question) => question.required).reduce((count, question) => count + assignments.filter((assignment, index) => Boolean(answers[answerKey(question, assignment, index)]?.trim())).length, 0), [answers, assignments]);
  const required = REQUIRED_QUESTION_COUNT * assignments.length;

  useEffect(() => { if (submitted) setMode("submittedSummary"); }, [submitted]);

  function update(key: string, value: string) { setAnswers((current) => ({ ...current, [key]: value })); setError(""); }
  function firstIncomplete() { return ALL_QUESTIONS.find((question) => question.required && assignments.some((assignment, index) => !answers[answerKey(question, assignment, index)]?.trim())); }
  function openReview() {
    const missing = firstIncomplete();
    if (missing) {
      setError(`${required - completed} responses are still required.`);
      document.getElementById(`question-${missing.number}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    setMode("review");
  }
  function changeResponse(question: FeedbackQuestion) {
    setMode("form");
    window.setTimeout(() => document.getElementById(`question-${question.number}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }
  async function submit() {
    if (readOnly) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    setSaving(true); setError("");
    try {
      const response = await fetch("/api/student/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers, formVersion: CURRENT_FORM.version, roundId: survey.roundId, assignmentIds: assignments.map(({ id }) => id) }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 403 && /already been submitted/i.test(String(data.error || ""))) { window.location.reload(); return; }
        setError(data.error || "Unable to submit feedback. Your responses have been kept. Please try again."); setMode("form"); setSaving(false); setConfirming(false); return;
      }
      window.location.reload();
    } catch {
      setError("Unable to submit feedback. Your responses have been kept. Please try again.");
      setSaving(false); setConfirming(false);
    }
  }

  if (mode === "submittedSummary") return <section className="success-panel submitted-summary"><div className="success-icon">✓</div><div><div className="eyebrow green">SUBMITTED</div><h2>Feedback Submitted</h2><p>Your responses have been recorded.</p>{!readOnly && <button className="primary-button" onClick={() => setMode("submitted")}>Review My Responses</button>}</div></section>;
  if (mode === "submitted") return <SubmittedFeedback formVersion={submittedFormVersion ?? CURRENT_FORM.version} survey={survey} student={student} assignments={assignments} answers={submittedAnswers} submittedAt={submittedAt} />;
  if (mode === "review") return <><ReviewResponses survey={survey} student={student} assignments={assignments} answers={answers} completed={completed} required={required} onBack={() => setMode("form")} onChange={changeResponse} onSubmit={readOnly ? undefined : () => setConfirming(true)} />{confirming && <SubmitConfirmation saving={saving} onCancel={() => setConfirming(false)} onSubmit={submit} />}</>;

  return <>
    <section className="student-context"><div><span className="meta-label">Student</span><strong>{student.name}</strong><small>{student.email || student.studentId}</small></div><div><span className="meta-label">Semester</span><strong>{survey.semester} · {survey.academicYear}{survey.roundNumber ? ` · Round ${survey.roundNumber}` : ""}</strong></div><div><span className="meta-label">Section</span><strong>{student.section || "Not assigned"}</strong></div><div className="context-lock"><span className="lock-icon" aria-hidden="true">⌁</span><small>Your identity is used only for login and to prevent duplicate submissions. Individual feedback responses are anonymous.</small></div></section>
    <div className="notice-banner"><span className="notice-icon">i</span><div><span>For each statement, select one rating from 1 to 5 for every faculty member.</span><ul className="scale-legend">{LIKERT_LABELS.map((label, index) => <li key={label}><b>{index + 1}</b> {label}</li>)}</ul></div></div>
    <section className="progress-card"><div className="progress-row"><div><b>Feedback Progress</b><span>{completed} of {required} completed</span></div><strong>{required ? Math.round((completed / required) * 100) : 0}%</strong></div><div className="progress-track"><div className="progress-fill" style={{ width: `${required ? (completed / required) * 100 : 0}%` }} /></div></section>
    {CURRENT_FORM.sections.map((section) => <section key={section.title}><div className="section-heading"><span>{section.title}</span><i /></div>{section.questions.map((question) => <QuestionCard key={question.number} question={question} assignments={assignments} answers={answers} update={update} />)}</section>)}
    <div className="submit-bar"><div><b>{completed === required ? "All responses completed." : `${required - completed} responses remaining`}</b><span>Comments are optional.</span></div><button className="primary-button" disabled={survey.isOpen === false || !assignments.length} onClick={openReview}>{survey.isOpen === false ? "Survey closed" : "Review Responses"}</button></div>
    {error && <div className="toast error-toast" role="alert">{error}</div>}
  </>;
}

function SubmitConfirmation({ saving, onCancel, onSubmit }: { saving: boolean; onCancel: () => void; onSubmit: () => void }) {
  return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="submit-feedback-title"><div className="review-modal"><div className="modal-kicker">FINAL SUBMISSION</div><h2 id="submit-feedback-title">Submit Feedback?</h2><p>You will be able to review your responses after submission, but you will not be able to change them.</p><div className="modal-actions"><button className="ghost-button" onClick={onCancel} disabled={saving}>Cancel</button><button className="primary-button" onClick={onSubmit} disabled={saving}>{saving ? "Submitting..." : "Submit Feedback"}</button></div></div></div>;
}

function QuestionCard({ question, assignments, answers, update }: { question: FeedbackQuestion; assignments: TeachingAssignment[]; answers: Record<string, string>; update: (key: string, value: string) => void }) {
  if (question.type === "text") return <article className="question-card comment-question" id={`question-${question.number}`}><div className="question-title"><span className="question-number">{question.number}</span><div><b>{question.prompt}</b><em>Optional</em></div></div><CommentCards question={question} assignments={assignments} answers={answers} update={update} /></article>;
  return <article className="question-card" id={`question-${question.number}`}><div className="question-title"><span className="question-number">{question.number}</span><div><b>{question.prompt}</b>{question.required && <em>Required</em>}</div></div><div className={`faculty-grid ${question.type === "rating" ? "rating-grid" : question.type === "likert" ? "likert-grid" : ""}`}>{assignments.map((assignment, index) => { const key = answerKey(question, assignment, index); const initials = assignment.facultyName.split(" ").filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase(); return <div className="faculty-card" key={key}><FacultyLabel assignment={assignment} initials={initials} />{question.type === "likert" && <div className="likert-scale" role="group" aria-label={`Rating for ${assignment.facultyName}`}><div className="likert-choices">{LIKERT_LABELS.map((label, rating) => { const value = String(rating + 1); return <button type="button" key={value} title={label} aria-label={`${value} – ${label}`} aria-pressed={answers[key] === value} className={answers[key] === value ? "choice selected" : "choice"} onClick={() => update(key, value)}>{value}</button>; })}</div><div className="likert-caption" aria-hidden="true">{answers[key] ? <b>{LIKERT_LABELS[Number(answers[key]) - 1]}</b> : <><span>Strongly Disagree</span><span>Strongly Agree</span></>}</div></div>}{question.type === "rating" && <select aria-label={`Rating for ${assignment.facultyName}`} value={answers[key] || ""} onChange={(event) => update(key, event.target.value)}><option value="">Choose 1–10</option>{Array.from({ length: 10 }, (_, rating) => <option value={rating + 1} key={rating + 1}>{rating + 1}</option>)}</select>}</div>; })}</div></article>;
}

function CommentCards({ question, assignments, answers, update }: { question: FeedbackQuestion; assignments: TeachingAssignment[]; answers: Record<string, string>; update: (key: string, value: string) => void }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  return <div className="comment-grid">{assignments.map((assignment, index) => { const key = answerKey(question, assignment, index); const value = answers[key] || ""; const open = expanded[key] || Boolean(value); const initials = assignment.facultyName.split(" ").filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase(); const clear = () => { if (value && !window.confirm("Remove this comment?")) return; update(key, ""); setExpanded((current) => ({ ...current, [key]: false })); }; return <div className={`comment-card ${open ? "expanded" : ""}`} key={key}><FacultyLabel assignment={assignment} initials={initials} />{open ? <><textarea aria-label={`Optional comment for ${assignment.facultyName}`} value={value} onChange={(event) => { update(key, event.target.value); event.currentTarget.style.height = "auto"; event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 250)}px`; }} placeholder="Write an optional comment..." maxLength={2000} /><div className="comment-footer"><span>{value.length} / 2000</span><button type="button" className="text-button" onClick={clear}>{value ? "Remove" : "Close"}</button></div></> : <button type="button" className="comment-toggle" onClick={() => setExpanded((current) => ({ ...current, [key]: true }))}>＋ Add comment</button>}</div>; })}</div>;
}

function FacultyLabel({ assignment, initials }: { assignment: TeachingAssignment; initials?: string }) {
  return <><div className="faculty-name"><span className={assignment.photoUrl ? "faculty-avatar has-photo" : "faculty-avatar"}>{assignment.photoUrl && <img className="faculty-photo" src={assignment.photoUrl} alt={assignment.facultyName} onError={(event) => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("image-failed"); }} />}<span className="avatar-initials">{initials}</span></span><span className="faculty-name-text">{assignment.facultyName}</span></div><small className="assignment-meta">{assignment.moduleName}</small><TeachingTypeBadges classType={assignment.classType} /></>;
}

function ReviewResponses({ survey, student, assignments, answers, completed, required, onBack, onChange, onSubmit }: { survey: SurveyView; student: StudentView; assignments: TeachingAssignment[]; answers: Record<string, string>; completed: number; required: number; onBack: () => void; onChange: (question: FeedbackQuestion) => void; onSubmit?: () => void }) {
  return <section className="response-review"><div className="review-header"><div><div className="eyebrow">REVIEW RESPONSES</div><h2>Review Your Feedback</h2><p>Check your responses before submitting.</p></div><div className="review-meta"><b>{survey.semester}</b><span>Section {student.section || "—"}</span><span>{completed} of {required} completed</span></div></div><div className="review-summary"><span>Faculty evaluations</span><b>{assignments.length}</b><span>Questions</span><b>{ALL_QUESTIONS.length}</b><span>Responses</span><b>{completed}</b><span>Completion</span><b>{required ? Math.round(completed / required * 100) : 0}%</b></div>{CURRENT_FORM.sections.map((section) => <section key={section.title}><div className="section-heading"><span>{section.title}</span><i /></div>{section.questions.map((question) => <article className="review-question" key={question.number}><div className="question-title"><span className="question-number">{question.number}</span><div><b>{question.prompt}</b></div></div><div className="review-response-list">{assignments.map((assignment, index) => { const key = answerKey(question, assignment, index); return <div className="review-response" key={key}><FacultyLabel assignment={assignment} initials={assignment.facultyName.split(" ").map((item) => item[0]).join("").slice(0, 2)} /><div className="response-value"><span>Your response</span><b className={answers[key]?.toLowerCase() === "yes" ? "yes" : answers[key]?.toLowerCase() === "no" ? "no" : ""}>{displayAnswer(question, answers[key])}</b></div><button className="text-button" onClick={() => onChange(question)}>Change</button></div>; })}</div></article>)}</section>)}<div className="review-actions"><button className="ghost-button" onClick={onBack}>Back to Feedback</button>{onSubmit && <button className="primary-button" onClick={onSubmit}>Submit Feedback</button>}</div></section>;
}

function SubmittedFeedback({ survey, student, assignments, formVersion, answers, submittedAt }: { formVersion: number; survey: SurveyView; student: StudentView; assignments: TeachingAssignment[]; answers: Record<string, string>; submittedAt?: string | null }) {
  return <section className="response-review submitted-review"><div className="review-header"><div><div className="eyebrow green">SUBMITTED</div><h2>Submitted Feedback</h2><p>You have already completed this feedback survey.</p></div><div className="review-meta"><b>{survey.semester}</b><span>Section {student.section || "—"}</span><span>Submitted: {submittedAt ? new Date(submittedAt).toLocaleString() : "—"}</span></div></div>{feedbackForm(formVersion).sections.map((section) => <section key={section.title}><div className="section-heading"><span>{section.title}</span><i /></div>{section.questions.map((question) => <article className="review-question" key={question.number}><div className="question-title"><span className="question-number">{question.number}</span><div><b>{question.prompt}</b></div></div><div className="review-response-list">{assignments.map((assignment, index) => { const key = answerKey(question, assignment, index); return <div className="review-response" key={key}><FacultyLabel assignment={assignment} initials={assignment.facultyName.split(" ").map((item) => item[0]).join("").slice(0, 2)} /><div className="response-value"><span>Your response</span><b className={answers[key]?.toLowerCase() === "yes" ? "yes" : answers[key]?.toLowerCase() === "no" ? "no" : ""}>{displayAnswer(question, answers[key])}</b></div></div>; })}</div></article>)}</section>)}</section>;
}
