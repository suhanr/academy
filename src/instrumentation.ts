// Runs once when the Node.js server starts. The video transcoder and the nightly backup are loops in
// the web process (one video, one backup at a time), so no extra container is needed.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startVideoWorker } = await import("@/server/video/worker");
  startVideoWorker();
  // The nightly encrypted backup (does nothing until the owner has set a backup password).
  const { startBackupWorker } = await import("@/server/backup/worker");
  startBackupWorker();
  // Notices and confirmations by email, a limited number a day.
  const { startOutboxWorker } = await import("@/server/mail/outbox");
  startOutboxWorker();

  // The academy's flagship course, added once per database. On by default in production;
  // DEMO_SEED=0 turns it off (tests do), and `npm run db:seed-demo` runs it by hand in development.
  if (process.env.NODE_ENV === "production" && process.env.DEMO_SEED !== "0") {
    try {
      const { seedDemoContent } = await import("@/server/demo/seed");
      const result = await seedDemoContent();
      if (result === "seeded") console.log("[demo] flagship course added");
    } catch (e) {
      console.error("[demo] could not add the flagship course", e instanceof Error ? e.message : e);
    }
  }
}
