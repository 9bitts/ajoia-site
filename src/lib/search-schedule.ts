const globalForSearch = globalThis as typeof globalThis & {
  __ajoiaSearchTimer?: boolean;
};

/** Confere de hora em hora. A coleta em si acontece uma vez por dia. */
export function startSearchSchedule() {
  if (globalForSearch.__ajoiaSearchTimer) return;
  if (!process.env.GOOGLE_SEARCH_CONSOLE_CREDENTIALS?.trim()) return;
  globalForSearch.__ajoiaSearchTimer = true;

  const tick = () => {
    void import("@/lib/search-console")
      .then(({ syncSearchConsoleIfDue }) => syncSearchConsoleIfDue())
      .catch((error) => {
        console.error("search-console", error instanceof Error ? error.message : "falha");
      });
  };

  setTimeout(tick, 40_000);
  setInterval(tick, 60 * 60 * 1000);
}
