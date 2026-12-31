import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

try {
  const counts = await Promise.all([
    prisma.semester.count(),
    prisma.section.count(),
    prisma.teacher.count(),
    prisma.module.count(),
    prisma.teachingAssignment.count(),
    prisma.student.count(),
    prisma.feedbackQuestion.count(),
    prisma.feedbackSubmission.count(),
    prisma.feedbackAnswer.count()
  ]);
  process.stdout.write(counts.some((count) => count > 0) ? "EXISTING\n" : "EMPTY\n");
} catch (error) {
  console.error("Could not inspect database before initial data import.", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
