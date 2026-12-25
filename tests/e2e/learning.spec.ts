import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { db } from "@/lib/db";
import { createAdminUser } from "@/server/auth/admin-user";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

// The learning journey on a production build: the trainer uploads a lesson video (chunked), adds a
// quiz and a live session; an enrolled student watches the encrypted stream, passes the quiz,
// sees progress and books the session; a student who is not enrolled gets nothing.
test.describe.configure({ mode: "serial" });

const PASSWORD = "e2e-password-123";
const ADMIN = { name: "Trainer Admin", email: "learning.admin@example.com" };
const STUDENT = { email: "learning.student@example.com" };
const OUTSIDER = { email: "learning.outsider@example.com" };
const SHOTS = process.env.E2E_SHOTS_DIR;

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
test.skip(!hasFfmpeg, "ffmpeg is needed to make the test clip");

const cspViolations: string[] = [];
function watchCsp(context: BrowserContext): void {
  void context.exposeBinding("__reportCsp", (_source, detail: string) => {
    cspViolations.push(detail);
  });
  void context.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      void (window as unknown as { __reportCsp: (d: string) => Promise<void> }).__reportCsp(
        `${event.violatedDirective} blocked ${event.blockedURI}`,
      );
    });
  });
}
test.beforeEach(({ context }) => {
  cspViolations.length = 0;
  watchCsp(context);
});
test.afterEach(() => {
  expect(cspViolations, "Content-Security-Policy violations").toEqual([]);
});

async function ready(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
}
async function logIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await ready(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

let courseId: string;
let slug: string;
let lessonIds: string[];
const clip = path.join(os.tmpdir(), "academy-e2e-clip.mp4");

test.beforeAll(async () => {
  await resetDb();
  await createAdminUser({ ...ADMIN, password: PASSWORD });
  const student = await makeUser({ email: STUDENT.email, name: "Learning Student", password: PASSWORD });
  await makeUser({ email: OUTSIDER.email, name: "Outsider", password: PASSWORD });
  const course = await makeCourse({ title: "Video Course", priceBdt: 500, status: "PUBLISHED", lessons: 2 });
  courseId = course.id;
  slug = course.slug;
  await db.enrollment.create({ data: { userId: student.id, courseId, source: "ADMIN" } });
  lessonIds = (await db.lesson.findMany({ where: { module: { courseId } }, orderBy: { position: "asc" }, select: { id: true } })).map((l) => l.id);
  execFileSync("ffmpeg", [
    "-loglevel", "error", "-y",
    "-f", "lavfi", "-i", "testsrc=size=640x360:rate=25:duration=15",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=15",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", clip,
  ]);
});
test.afterAll(async () => {
  await db.$disconnect();
});

test("trainer uploads a video, adds a quiz and schedules a live session", async ({ page }) => {
  test.setTimeout(180_000);
  await logIn(page, ADMIN.email);
  await page.goto(`/admin/courses/${courseId}/lessons/${lessonIds[0]}`);
  await ready(page);
  await page.locator('input[type="file"]').setInputFiles(clip);
  await page.getByRole("button", { name: "Upload video" }).click();
  await expect(page.getByText("The video is ready and protected.")).toBeVisible({ timeout: 120_000 });
  await shot(page, "admin-lesson-ready");

  await page.getByLabel("Questions").fill("What is 2 + 2?\n- 3\n* 4\n- 5\n# Two plus two is four.\n\nPick the fruit\n* Mango\n- Chair");
  await page.getByRole("button", { name: "Save quiz" }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();

  await page.goto(`/admin/courses/${courseId}/live`);
  await ready(page);
  const start = new Date(Date.now() + 3 * 24 * 3600 * 1000);
  const local = new Date(start.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 16); // Bangladesh clock
  await page.getByLabel("Title").fill("Weekly Q&A");
  await page.getByLabel("Start time (Bangladesh time)").fill(local);
  await page.getByLabel("Meeting link (https)").fill("https://meet.example.com/weekly");
  await page.getByRole("button", { name: "Schedule session" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "Weekly Q&A" })).toBeVisible();
  await shot(page, "admin-live");

  await page.goto(`/admin/courses/${courseId}`);
  await expect(page.getByRole("link", { name: /Video and quiz · has video · has quiz/ })).toBeVisible();
});

test("an enrolled student streams the encrypted video, passes the quiz and sees progress", async ({ page }) => {
  await logIn(page, STUDENT.email);
  const keyResponse = page.waitForResponse((r) => /\/enc\.key\?g=/.test(r.url()) && r.status() === 200);
  const segmentResponse = page.waitForResponse((r) => /\/seg\d+\.ts\?g=/.test(r.url()) && r.status() === 200);
  await page.goto(`/learn/${slug}`);
  await expect(page).toHaveURL(new RegExp(`/learn/${slug}/${lessonIds[0]}`));
  await ready(page);
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.muted = true;
    void v.play().catch(() => undefined);
  });
  await keyResponse;
  await segmentResponse;
  await shot(page, "student-lesson");

  // The quiz must be passed before the lesson counts as done.
  await expect(page.getByRole("button", { name: "Mark as complete" })).toHaveCount(0);
  await page.getByLabel("4", { exact: true }).check();
  await page.getByLabel("Mango").check();
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByRole("status")).toContainText("You passed");
  await shot(page, "student-quiz-passed");

  await page.goto("/dashboard/classroom");
  await expect(page.getByText("1 / 2 lessons completed (50%)").first()).toBeVisible();
  await expect(page.getByText("Continue learning").first()).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Continue class" })).toBeVisible();
  await shot(page, "student-dashboard");

  await page.goto("/live");
  await ready(page);
  await page.getByRole("button", { name: "Book a seat" }).click();
  await expect(page.getByText("Seat booked")).toBeVisible();
  // The meeting link stays hidden until shortly before the start.
  await expect(page.getByText("The join link appears shortly before the start")).toBeVisible();
  await expect(page.locator('a[href*="meet.example.com"]')).toHaveCount(0);
  await shot(page, "student-live");
});

test("a student who is not enrolled cannot reach the lesson, the stream or the key", async ({ page }) => {
  await logIn(page, OUTSIDER.email);
  const video = await db.video.findFirstOrThrow({ where: { status: "READY" } });
  expect((await page.goto(`/learn/${slug}/${lessonIds[0]}`))?.status()).toBe(404);
  for (const file of ["index.m3u8", "enc.key", "seg00000.ts"]) {
    expect((await page.request.get(`/api/stream/${video.id}/${file}`)).status()).toBe(404);
  }
  await page.goto("/live");
  await expect(page.getByText("No live sessions are scheduled right now.")).toBeVisible();
});
