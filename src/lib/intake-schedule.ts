const globalForIntake = globalThis as typeof globalThis & {
  __ajoiaIntakeTimer?: boolean;
};

export function startIntakeSchedule() {
  if (globalForIntake.__ajoiaIntakeTimer) return;
  globalForIntake.__ajoiaIntakeTimer = true;

  const tick = () => {
    void import("@/lib/intake")
      .then(({ runDueIntakes }) => runDueIntakes())
      .catch((error) => {
        console.error("coleta", error instanceof Error ? error.message : "falha");
      });
  };

  setTimeout(tick, 20_000);
  setInterval(tick, 30 * 60 * 1000);
}
