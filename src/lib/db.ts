import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

if (
  process.env.NODE_ENV === "production" &&
  process.env.NEXT_PHASE !== "phase-production-build" &&
  process.env.NEXT_RUNTIME !== "edge"
) {
  void import("@/lib/intake-schedule").then(({ startIntakeSchedule }) => {
    startIntakeSchedule();
  });
  void import("@/lib/search-schedule").then(({ startSearchSchedule }) => {
    startSearchSchedule();
  });
}
