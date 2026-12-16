// Runs once when the Node.js server starts. The video transcoder loop lives in the web process
// (one small queue, one video at a time), so no extra container is needed.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startVideoWorker } = await import("@/server/video/worker");
  startVideoWorker();
}
