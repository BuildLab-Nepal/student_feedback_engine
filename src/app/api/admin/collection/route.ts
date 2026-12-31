import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { currentAssignments } from "@/lib/roster";

import { changeRound, collectionStatus, refreshRoundSchedules, RoundScheduleError, withRoundLifecycle, type RoundAction } from "@/lib/round-lifecycle";

export async function GET(request: Request) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  await refreshRoundSchedules();
  const key = new URL(request.url).searchParams.get("key") || "";
  const semester = await prisma.semester.findUnique({
    where: { key }, include: {
      rounds: { orderBy: { number: "asc" }, include: {
        assignments: { include: { assignment: { include: { section: true } } } },
        submissions: { orderBy: { submittedAt: "asc" }, include: { section: true } }
      } },
      students: { where: { status: "ACTIVE" }, include: { section: true } },
      assignments: { where: currentAssignments, select: { sectionId: true } }
    }
  });
  if (!semester) return NextResponse.json({ error: "Survey not found." }, { status: 404 });
  const studentIds = new Set([
    ...semester.students.map(({ id }) => id),
    ...semester.rounds.flatMap((round) => [
      ...round.submissions.map(({ studentId }) => studentId),
      ...round.assignments.flatMap(({ studentIds }) => studentIds)
    ])
  ]);
  const people = await prisma.student.findMany({ where: { id: { in: [...studentIds] } }, select: { id: true, name: true, email: true } });
  const sectionsWithAssignments = new Set(semester.assignments.map(({ sectionId }) => sectionId));
  return NextResponse.json({ rounds: semester.rounds.map((round) => {
    const roster = new Map<string, { section: string; submittedAt: Date | null; eligible: boolean }>();
    if (round.status === "CLOSED") {
      for (const item of round.assignments) {
        for (const id of item.studentIds) roster.set(id, { section: item.assignment.section.name, submittedAt: null, eligible: true });
      }
    } else {
      for (const student of semester.students) {
        roster.set(student.id, { section: student.section.name, submittedAt: null, eligible: sectionsWithAssignments.has(student.sectionId) });
      }
    }
    for (const item of round.submissions) roster.set(item.studentId, { section: item.section.name, submittedAt: item.submittedAt, eligible: true });
    return {
      id: round.id, number: round.number, status: collectionStatus(round), scheduledStartAt: round.scheduledStartAt, scheduledEndAt: round.scheduledEndAt, openedAt: round.openedAt, closedAt: round.closedAt,
      eligibilityReconstructed: round.eligibilityReconstructed,
      students: people.flatMap((person) => {
        const placement = roster.get(person.id);
        return placement ? [{ ...person, ...placement }] : [];
      }).sort((a, b) => a.name.localeCompare(b.name))
    };
  }) });
}

export async function POST(request: Request) {
  if (readSession()?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  try {
    const body = await request.json() as {
      key: string; roundId: string; action: RoundAction; startAt?: string; endAt?: string; durationHours?: number;
    };
    if (!body.key || !body.roundId || !["open", "schedule", "deadline", "cancel", "close", "reopen"].includes(body.action)) {
      return NextResponse.json({ error: "Choose a round and a valid action." }, { status: 400 });
    }
    return await withRoundLifecycle(async (tx, now) => {
      const round = await tx.feedbackRound.findFirst({ where: { id: body.roundId, semester: { key: body.key } } });
      if (!round) return NextResponse.json({ error: "Round not found." }, { status: 404 });
      try {
        await changeRound(tx, round, now, body);
        return NextResponse.json({ ok: true });
      } catch (error) {
        if (error instanceof RoundScheduleError) return NextResponse.json({ error: error.message }, { status: 409 });
        throw error;
      }
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not change the round. Refresh and try again." }, { status: 409 });
  }
}
