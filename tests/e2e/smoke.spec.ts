import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/tokens";
import { createAdminUser } from "@/server/auth/admin-user";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

// One serial journey against `next start` on the *_test database (see playwright.config.ts).
// UI text is English: the config sets the academy_lang=en cookie for every browser context.
test.describe.configure({ mode: "serial" });

const PASSWORD = "e2e-password-123";
const STUDENT = { name: "Sara Student", email: "sara.student@example.com" };
const ADMIN = { name: "Trainer Admin", email: "trainer.admin@example.com" };
const FREE_TITLE = "Free Starter Course";
const PAID_TITLE = "Paid Masterclass";
const CREATED_TITLE = "Created In The Admin UI";

// Every browser context reports Content-Security-Policy violations here; afterEach fails the flow on any.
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
  context.on("console", (message) => {
    if (message.type() === "error" && /content security policy/i.test(message.text())) {
      cspViolations.push(message.text());
    }
  });
}

test.beforeEach(({ context }) => {
  cspViolations.length = 0;
  watchCsp(context);
});

test.afterEach(() => {
  expect(cspViolations, "Content-Security-Policy violations").toEqual([]);
});

/** Next hydrates after the HTML arrives; clicking before that would submit a plain GET form. */
async function ready(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
}

async function logIn(page: Page, email: string, redirectsTo: RegExp): Promise<void> {
  await page.goto("/login");
  await ready(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(redirectsTo);
}

/** A fresh browser context (own cookies) so the student and the admin can be signed in at once. */
async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext(); // inherits baseURL and the language cookie from the config
  watchCsp(context);
  return context.newPage();
}

test.beforeAll(async () => {
  await resetDb();
  await createAdminUser({ ...ADMIN, password: PASSWORD });
  await makeCourse({ title: FREE_TITLE, priceBdt: 0, status: "PUBLISHED" });
  await makeCourse({ title: PAID_TITLE, priceBdt: 1500, status: "PUBLISHED" });
});

test.afterAll(async () => {
  await db.$disconnect();
});

test("student registers, is verified, logs in, enrolls in a free course and sees it in the dashboard", async ({
  page,
}) => {
  await page.goto("/register");
  await ready(page);
  await page.getByLabel("Full name").fill(STUDENT.name);
  await page.getByLabel("Email").fill(STUDENT.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText("Check your email");

  // The emailed link only exists in the server's console mail log, so mark the account verified directly.
  const created = await db.user.findUniqueOrThrow({ where: { email: STUDENT.email } });
  expect(created.emailVerifiedAt).toBeNull();
  await db.user.update({ where: { id: created.id }, data: { emailVerifiedAt: new Date() } });

  await logIn(page, STUDENT.email, /\/(dashboard)?$/);
  await page.goto("/courses");
  await page.getByRole("link", { name: new RegExp(FREE_TITLE) }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: FREE_TITLE })).toBeVisible();
  await ready(page);
  await page.getByRole("button", { name: "Enroll now" }).click();
  // A free course opens at once, on its first lesson.
  await expect(page).toHaveURL(/\/learn\/[^/]+\/[^/]+$/);

  await page.goto("/dashboard/classroom");
  await expect(page.getByRole("heading", { level: 1, name: "Classroom & videos" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: FREE_TITLE })).toBeVisible();
});

test("the admin area is closed to anonymous visitors and to students", async ({ page, browser }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);

  const student = await newPage(browser);
  await logIn(student, STUDENT.email, /\/(dashboard)?$/);
  const response = await student.goto("/admin");
  expect(response?.status()).toBe(404);
  await expect(student.getByRole("heading", { name: "Admin overview" })).toHaveCount(0);
  await student.context().close();
});

test("admin creates a course with a module and a lesson, publishes it, and it appears in the catalog", async ({
  page,
}) => {
  await logIn(page, ADMIN.email, /\/(admin)?$/);
  await page.goto("/admin/courses/new");
  await ready(page);
  await page.getByLabel("Name of the course").fill(CREATED_TITLE);
  await page.getByRole("button", { name: "Start building" }).click();
  await expect(page).toHaveURL(/\/admin\/courses\/c[^/]+$/);
  const courseId = page.url().split("/").at(-1)!;

  // Everything is on one page and saves itself.
  await page.getByRole("button", { name: "Add a module" }).first().click();
  await page.getByLabel("Name of the module").fill("Module One");
  await page.getByRole("button", { name: "Add a lesson" }).click();
  await page.getByLabel("Name of the lesson").fill("Lesson One");

  // An empty lesson cannot go online.
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("button", { name: "Yes, publish" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: 'Add something to "Lesson One"' }).click();
  await page.getByRole("menuitem", { name: "Quiz" }).click();
  const lesson = page.getByRole("dialog").first();
  await lesson.getByText("Paste many questions at once").click();
  await lesson.getByLabel("Paste many questions at once").fill("What is 2 + 2?\n- 3\n* 4");
  await lesson.getByRole("button", { name: "Add these questions" }).click();
  await expect.poll(() => db.quizQuestion.count({ where: { quiz: { lesson: { module: { courseId } } } } })).toBe(1);
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "About the course" }).click();
  await page.getByLabel("In one or two sentences").fill("A course made in the admin portal.");
  await expect.poll(async () => (await db.course.findUniqueOrThrow({ where: { id: courseId } })).summary).toBe("A course made in the admin portal.");
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();

  // Publishing asks for confirmation first.
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("button", { name: "Yes, publish" }).click();
  await expect(page.getByRole("button", { name: "Hide", exact: true })).toBeVisible();
  await expect(page.getByText("Published", { exact: true })).toBeVisible();

  await page.goto("/courses");
  await expect(page.getByRole("link", { name: new RegExp(CREATED_TITLE) }).first()).toBeVisible();
});

test("paid course: the order stays pending until the admin marks it paid, then the course is enrolled", async ({
  page,
  browser,
}) => {
  await logIn(page, STUDENT.email, /\/(dashboard)?$/);
  await page.goto("/courses");
  await page.getByRole("link", { name: new RegExp(PAID_TITLE) }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: PAID_TITLE })).toBeVisible();
  await ready(page);
  await page.getByRole("button", { name: "Enroll now" }).click();
  // The page refreshes after the request and swaps the button for the pending notice.
  await expect(page.getByRole("status")).toContainText("Payment confirmation pending");

  await page.goto("/dashboard/classroom");
  const pending = page.getByRole("region", { name: "Awaiting confirmation" });
  await expect(pending.getByRole("link", { name: PAID_TITLE })).toBeVisible();

  const admin = await newPage(browser);
  await logIn(admin, ADMIN.email, /\/(admin)?$/);
  await admin.goto("/admin/orders");
  await ready(admin);
  const row = admin.getByRole("row").filter({ hasText: PAID_TITLE });
  // Columns: date, student, course, amount, status, gateway, actions. Match the status cell
  // exactly so the course title ("Paid Masterclass") can never satisfy a status assertion.
  const statusCell = row.getByRole("cell").nth(4);
  await expect(statusCell).toHaveText("Pending");
  await row.getByRole("button", { name: /^Mark paid/ }).click();
  await expect(statusCell).toHaveText("Paid");
  await expect(statusCell).not.toHaveText("Pending");
  // Do not close the admin context (which could abort the request) until the server has stored it.
  const student = await db.user.findUniqueOrThrow({ where: { email: STUDENT.email } });
  await expect
    .poll(async () => (await db.order.findFirst({ where: { userId: student.id, course: { title: PAID_TITLE } } }))?.status, {
      timeout: 10_000,
    })
    .toBe("PAID");
  await admin.context().close();

  await page.goto("/dashboard/classroom");
  await expect(page.getByRole("heading", { level: 2, name: "Awaiting confirmation" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: PAID_TITLE })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: FREE_TITLE })).toBeVisible();
});

test("verify-email: opening the link changes nothing, the button confirms the address", async ({ page }) => {
  const user = await makeUser({ email: "verify.me@example.com", verified: false, password: PASSWORD });
  const raw = randomToken();
  const tokenHash = sha256(raw);
  await db.emailToken.create({
    data: { userId: user.id, type: "VERIFY", tokenHash, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
  });

  await page.goto(`/verify-email?token=${encodeURIComponent(raw)}`);
  await ready(page);
  const confirm = page.getByRole("button", { name: "Confirm email" });
  await expect(confirm).toBeVisible();
  // A plain GET (what a mail scanner does) must not burn the single-use token.
  expect((await db.emailToken.findUniqueOrThrow({ where: { tokenHash } })).usedAt).toBeNull();
  expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).toBeNull();

  await confirm.click();
  await expect(page).toHaveURL(/\/login\?verified=1$/);
  await expect(page.getByRole("status")).toContainText("Your email is verified");
  expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).not.toBeNull();
  expect((await db.emailToken.findUniqueOrThrow({ where: { tokenHash } })).usedAt).not.toBeNull();
});

test("responses carry the security headers", async ({ request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toBe("camera=(), microphone=(), geolocation=()");
  // `next start` runs in production, so HSTS is on and the framework banner is off.
  expect(headers["strict-transport-security"]).toBe("max-age=31536000; includeSubDomains");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("every page response carries a fresh nonce CSP, and the nonce is stamped on Next's scripts", async ({ request }) => {
  const first = await request.get("/");
  const second = await request.get("/");
  const csp = first.headers()["content-security-policy"];
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
  const nonce = /'nonce-([^']+)'/.exec(csp)![1];
  expect(second.headers()["content-security-policy"]).not.toContain(nonce);
  expect(await first.text()).toContain(`nonce="${nonce}"`);
});

test("the malformed-escape 404 carries the CSP and the other security headers", async ({ request }) => {
  const response = await request.get("/courses/%E0%A4%A");
  expect(response.status()).toBe(404);
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["strict-transport-security"]).toBe("max-age=31536000; includeSubDomains");
});

test("public information pages, catalog filters and the 404 page work for visitors", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1, name: "About Shikhi.AI" })).toBeVisible();
  await page.goto("/faq");
  await expect(page.getByRole("heading", { level: 1, name: "Frequently asked questions" })).toBeVisible();
  await page.getByText("How do I get started?").click();
  await expect(page.getByText("Create a free account, pick a course")).toBeVisible();
  for (const path of ["/terms", "/privacy", "/refund"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }

  // Catalog: the free course is found by free-text search and the paid one is filtered out.
  await page.goto("/courses?q=" + encodeURIComponent(FREE_TITLE));
  await expect(page.getByRole("heading", { level: 3, name: FREE_TITLE })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: PAID_TITLE })).toHaveCount(0);
  await page.goto("/courses?price=paid");
  await expect(page.getByRole("heading", { level: 3, name: PAID_TITLE })).toBeVisible();
  await page.goto("/courses?q=zzzzzz-no-match");
  await expect(page.getByText("No course matches your search")).toBeVisible();

  // Certificates: an unknown code is rejected without leaking anything.
  await page.goto("/verify/ACD-NOPE0-NOPE0");
  await expect(page.getByText("No certificate was found for this code.")).toBeVisible();
  await page.goto("/certificate/anything");
  await expect(page).toHaveURL(/\/login/);

  const missing = await page.goto("/this-page-does-not-exist");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
