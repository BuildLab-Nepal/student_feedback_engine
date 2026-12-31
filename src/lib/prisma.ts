import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

// Reuse one client for the lifetime of a warm serverless instance and during
// development hot reloads. Database pooling is still configured by DATABASE_URL.
globalForPrisma.prisma = prisma;
