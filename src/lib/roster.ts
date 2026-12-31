import type { FeedbackRound, Prisma } from "@prisma/client";

export const currentAssignments = { retired: false, teacher: { active: true } };
export const initialRounds = [{ number: 1 }, { number: 2 }];

export async function freezeRoster(tx: Prisma.TransactionClient, round: FeedbackRound) {
  const { id: roundId, semesterId } = round;
  const assignments = await tx.teachingAssignment.findMany({
    where: { semesterId, OR: [currentAssignments, { submissions: { some: { roundId } } }] },
    include: {
      submissions: { where: { roundId }, select: { studentId: true } },
      teacher: { select: { active: true } },
      section: { include: {
        students: { where: { semesterId, status: "ACTIVE", submissions: { none: { roundId } } }, select: { id: true } }
      } }
    }
  });
  await tx.feedbackRoundAssignment.createMany({
    data: assignments.map((assignment) => {
      const studentIds = assignment.submissions.map(({ studentId }) => studentId);
      if (!assignment.retired && assignment.teacher.active) studentIds.push(...assignment.section.students.map(({ id }) => id));
      return { roundId, assignmentId: assignment.id, studentIds: [...new Set(studentIds)] };
    })
  });
}

export const surveyLabel = (semester: { name: string; batch?: { name: string } | null }) =>
  semester.batch ? `${semester.name} · ${semester.batch.name}` : semester.name;

export const roundLabel = (number: number) => `Round ${number}`;
