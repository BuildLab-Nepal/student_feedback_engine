"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { roundTime } from "@/lib/round-schedule";
import AppHeader from "@/components/AppHeader";
import FeedbackForm, { type RoundSummary, type StudentView, type SurveyView } from "@/components/FeedbackForm";

export default function StudentPage() {
  const router = useRouter();
  const [data, setData] = useState<{ student: StudentView; survey: SurveyView; rounds: (RoundSummary & { submitted: boolean })[]; submitted: boolean; submittedAt?: string | null; submittedFormVersion?: number | null; submittedAnswers?: Record<string, string> } | null>(null);
  const [error, setError] = useState("");
  const [roundId, setRoundId] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const query = roundId ? `?roundId=${encodeURIComponent(roundId)}` : "";
    setError("");
    fetch(`/api/student/dashboard${query}`, { signal: controller.signal }).then(async (response) => {
      const result = await response.json();
      if (response.status === 401) return router.replace("/login");
      if (response.status === 404 && roundId) { setRoundId(""); return; }
      if (!response.ok) throw new Error(result.error);
      setData(result);
    }).catch((caught) => {
      if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "Unable to load dashboard.");
    });
    return () => controller.abort();
  }, [router, roundId, refresh]);
  const openRound = data?.rounds.find((round) => round.status === "OPEN");
  const nextRound = data?.rounds.find((round) => round.status === "SCHEDULED");
  const boundary = openRound?.scheduledEndAt || nextRound?.scheduledStartAt;
  useEffect(() => {
    if (!boundary) return;
    const delay = Math.max(1000, Date.parse(boundary) - Date.now() + 200);
    const timer = setTimeout(() => setRefresh((value) => value + 1), Math.min(delay, 2_147_000_000));
    return () => clearTimeout(timer);
  }, [boundary, refresh]);
  if (error) return <main className="app-shell"><AppHeader /><div className="center-error"><h2>Could not load feedback</h2><p>{error}</p></div></main>;
  if (!data) return <div className="page-loader"><div className="spinner" />Loading feedback...</div>;
  return <main className="app-shell"><AppHeader /><div className="page-wrap student-wrap"><div className="page-intro"><div><div className="eyebrow">{data.survey.semester} · {data.survey.academicYear}</div><h1>Student Feedback</h1><p>Rate each faculty member based on your experience this semester.</p></div><div className="intro-badge"><b>{data.survey.faculty.length}</b><span>faculty<br />evaluations</span></div></div><div className="admin-tabs">{data.rounds.filter((round) => round.status === "OPEN" || round.submitted).map((round) =>
    <button key={round.id} aria-pressed={data.survey.roundId === round.id} className={data.survey.roundId === round.id ? "active" : ""} onClick={() => setRoundId(round.id)}>Round {round.number}{round.submitted ? " · Submitted" : " · Open"}</button>)}</div>
    {openRound?.scheduledEndAt && <p role="status">Round {openRound.number} closes {roundTime(openRound.scheduledEndAt)} Nepal time.</p>}
    {nextRound?.scheduledStartAt && <p>Round {nextRound.number} opens {roundTime(nextRound.scheduledStartAt)} Nepal time.</p>}
    {!openRound && !nextRound && <p role="status">{data.rounds.some((round) => round.status === "CLOSED") ? "Feedback collection is currently closed." : "Feedback collection has not started."}</p>}
    {data.survey.roundId && <FeedbackForm key={data.survey.roundId} survey={data.survey} student={data.student} submitted={data.submitted} submittedAt={data.submittedAt} submittedFormVersion={data.submittedFormVersion} submittedAnswers={data.submittedAnswers} />}</div></main>;
}
