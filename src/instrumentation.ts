export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { refreshRoundSchedules } = await import("./lib/round-lifecycle");
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      await refreshRoundSchedules();
    } catch (error) {
      console.error("Feedback round scheduler failed", error);
    } finally {
      running = false;
    }
  }
  void tick();
  setInterval(() => { void tick(); }, 60_000).unref();
}
