import type { FeedbackRound, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { freezeRoster } from "@/lib/roster";
import { MAX_ROUND_HOURS } from "@/lib/round-schedule";

export async function databaseTime(tx: Prisma.TransactionClient) {
  const [clock] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  return clock.now;
}

async function openRound(tx: Prisma.TransactionClient, round: FeedbackRound, now: Date) {
  await tx.feedbackRound.update({ where: { id: round.id }, data: { status: "OPEN", openedAt: now } });
  await tx.semester.update({ where: { id: round.semesterId }, data: { isOpen: true } });
}

async function closeRound(tx: Prisma.TransactionClient, round: FeedbackRound, cutoff: Date) {
  await freezeRoster(tx, round);
  await tx.feedbackRound.update({ where: { id: round.id }, data: { status: "CLOSED", closedAt: cutoff } });
  if (round.status === "OPEN") {
    await tx.semester.update({ where: { id: round.semesterId }, data: { isOpen: false } });
  }
}

/** All feedback transitions and eligibility writes share the transaction lock. */
export function withRoundLifecycle<T>(work: (tx: Prisma.TransactionClient, now: Date) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(21638, 271)`;
    const now = await databaseTime(tx);
    await reconcileRounds(tx, now);
    return work(tx, now);
  }, { isolationLevel: "ReadCommitted", timeout: 30_000 });
}

export async function reconcileRounds(tx: Prisma.TransactionClient, now: Date) {
  const due = await tx.feedbackRound.findMany({
    where: { OR: [
      { status: "OPEN", scheduledEndAt: { lte: now } },
      { status: "DRAFT", scheduledStartAt: { lte: now } }
    ] },
    orderBy: [{ semesterId: "asc" }, { number: "asc" }]
  });
  for (const round of due) {
    if (round.scheduledEndAt && round.scheduledEndAt <= now) {
      await closeRound(tx, round, round.scheduledEndAt);
      continue;
    }
    const other = await tx.feedbackRound.findFirst({
      where: { semesterId: round.semesterId, id: { not: round.id } }
    });
    if (other?.status === "OPEN" || (round.number === 2 && other?.status !== "CLOSED")) continue;
    await openRound(tx, round, now);
  }
}

export async function refreshRoundSchedules() {
  // Avoid acquiring the write lock when there is nothing due.
  const now = new Date();
  const due = await prisma.feedbackRound.findFirst({ where: { OR: [
    { status: "OPEN", scheduledEndAt: { lte: now } },
    { status: "DRAFT", scheduledStartAt: { lte: now } }
  ] }, select: { id: true } });
  if (due) await withRoundLifecycle(async () => undefined);
}

export type RoundAction = "open" | "schedule" | "deadline" | "cancel" | "close" | "reopen";
export class RoundScheduleError extends Error {}

export async function changeRound(tx: Prisma.TransactionClient, round: FeedbackRound, now: Date, change: {
  action: RoundAction; startAt?: string; endAt?: string; durationHours?: number;
}) {
  const other = await tx.feedbackRound.findFirst({ where: { semesterId: round.semesterId, id: { not: round.id } } });
  const { action } = change;
  if (action === "close") {
    if (round.status !== "OPEN") throw new RoundScheduleError("Only an open round can be closed.");
    await closeRound(tx, round, now);
    return;
  }
  if (action === "reopen") {
    // Lets pending students submit; existing submissions stay and cannot be resubmitted.
    if (round.status !== "CLOSED") throw new RoundScheduleError("Only a closed round can be reopened.");
    if (other?.status === "OPEN") throw new RoundScheduleError(`Close Round ${other.number} before reopening Round ${round.number}.`);
    if (round.number === 1 && other?.openedAt) throw new RoundScheduleError("Round 1 cannot be reopened after Round 2 has opened.");
    const hours = change.durationHours ?? 24;
    if (!Number.isInteger(hours) || hours < 1 || hours > MAX_ROUND_HOURS) {
      throw new RoundScheduleError("Choose a duration from 1 to 168 hours.");
    }
    const end = new Date(now.getTime() + hours * 3_600_000);
    if (round.number === 1 && other?.status === "DRAFT" && other.scheduledStartAt && end > other.scheduledStartAt) {
      throw new RoundScheduleError("The reopened Round 1 must close at or before Round 2 starts.");
    }
    // The roster is frozen again from current assignments when the round closes.
    await tx.feedbackRoundAssignment.deleteMany({ where: { roundId: round.id } });
    await tx.feedbackRound.update({ where: { id: round.id }, data: {
      status: "OPEN", scheduledStartAt: now, scheduledEndAt: end, closedAt: null, eligibilityReconstructed: false
    } });
    await tx.semester.update({ where: { id: round.semesterId }, data: { isOpen: true } });
    return;
  }
  if (action === "cancel") {
    if (round.status !== "DRAFT" || !round.scheduledStartAt) throw new RoundScheduleError("Only a scheduled round can be canceled.");
    if (round.number === 1 && other?.scheduledStartAt) throw new RoundScheduleError("Cancel the Round 2 schedule first.");
    await tx.feedbackRound.update({ where: { id: round.id }, data: { scheduledStartAt: null, scheduledEndAt: null } });
    return;
  }

  const maxWindow = MAX_ROUND_HOURS * 3_600_000;
  if (action === "deadline") {
    if (round.status !== "OPEN") throw new RoundScheduleError("Only an open round can be given a deadline.");
    const end = new Date(change.endAt || "");
    const anchor = round.scheduledStartAt || now;
    if (!Number.isFinite(end.getTime()) || end <= now || end.getTime() - anchor.getTime() > maxWindow ||
      (!round.scheduledStartAt && round.scheduledEndAt && end > round.scheduledEndAt)) {
      throw new RoundScheduleError("Choose a future deadline within the permitted seven-day window.");
    }
    if (other?.scheduledStartAt && other.status === "DRAFT" && end > other.scheduledStartAt) {
      throw new RoundScheduleError("The deadline must be at or before Round 2 starts.");
    }
    await tx.feedbackRound.update({ where: { id: round.id }, data: { scheduledEndAt: end } });
    return;
  }

  if (round.status !== "DRAFT") throw new RoundScheduleError("Only a draft or scheduled round can be opened or scheduled.");
  const start = action === "open" ? now : new Date(change.startAt || "");
  const hours = change.durationHours ?? MAX_ROUND_HOURS;
  if (!Number.isFinite(start.getTime()) || start < now || !Number.isInteger(hours) || hours < 1 || hours > MAX_ROUND_HOURS) {
    throw new RoundScheduleError("Choose a current or future start and a duration from 1 to 168 hours.");
  }
  const end = new Date(start.getTime() + hours * 3_600_000);
  if (round.number === 2 && other?.status !== "CLOSED" &&
    (action === "open" || !other?.scheduledEndAt || other.scheduledEndAt > start)) {
    throw new RoundScheduleError("Round 1 must close by the time Round 2 opens. Set a Round 1 deadline first.");
  }
  if (round.number === 1 && other?.status === "DRAFT" && other.scheduledStartAt && end > other.scheduledStartAt) {
    throw new RoundScheduleError("Round 1 must end at or before Round 2 starts.");
  }
  const saved = await tx.feedbackRound.update({
    where: { id: round.id }, data: { scheduledStartAt: start, scheduledEndAt: end }
  });
  if (action === "open") await openRound(tx, saved, now);
}

export function collectionStatus(round: FeedbackRound) {
  return round.status === "DRAFT" && round.scheduledStartAt ? "SCHEDULED" : round.status;
}
