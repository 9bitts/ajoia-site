import { reportError } from "@/lib/report-error";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { startIntakeSchedule } = await import("@/lib/intake-schedule");
  startIntakeSchedule();
}

export async function onRequestError(
  error: unknown,
  _request: unknown,
  context: { routerKind: string; routePath: string }
) {
  reportError(error, context.routePath || context.routerKind || "request");
}
