// Runs once when the Node.js server starts. The video transcoder loop lives in the web process
// (one small queue, one video at a time), so no extra container is needed.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startVideoWorker } = await import("@/server/video/worker");
  startVideoWorker();

  // Demo courses for a brand-new site. On by default in production; DEMO_SEED=0 turns it off
  // (tests do), and `npm run db:seed-demo` runs it by hand in development.
  if (process.env.NODE_ENV === "production" && process.env.DEMO_SEED !== "0") {
    try {
      const { seedDemoContent } = await import("@/server/demo/seed");
      const result = await seedDemoContent();
      if (result === "seeded") console.log("[demo] demo courses added");
    } catch (e) {
      console.error("[demo] could not add demo courses", e instanceof Error ? e.message : e);
    }
  }
}
