# Foundation, Auth, Courses & Enrollment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployable-ready Next.js app where students register/log in, browse published courses and get enrolled, and the trainer (admin) creates and manages courses, modules, lessons, orders and enrollments.

**Architecture:** One Next.js App Router app. Business logic lives in `src/server/**` service functions (plain async functions over a Prisma client, tested directly against a real PostgreSQL test database); pages and server actions are thin wrappers. Sessions are DB-backed (hashed token in an httpOnly cookie) so they are revocable and a later plan can enforce concurrent-session limits.

**Tech Stack:** Next.js (App Router, TypeScript), PostgreSQL via Prisma, Tailwind CSS, Zod, bcryptjs, nodemailer, Vitest (service tests), Playwright (one e2e smoke test), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-15-lms-platform-design.md` (this plan covers its Phases 1–2). Later plans, one each: video pipeline; quizzes/progress/student dashboard; live-session booking; SSLCommerz + coupons/certificates/Q&A/reviews/stats; Azure infrastructure + deployment guide.

## Global Constraints

- Stack: Next.js (App Router, TypeScript), PostgreSQL via Prisma, Tailwind UI.
- Roles: `STUDENT` | `ADMIN` (single trainer/owner for v1; role column keeps room to grow).
- Currency is BDT; prices are whole-taka integers (`priceBdt`).
- UI text is Bangla + English (`bn` / `en` dictionaries, language cookie `academy_lang`, default `bn`).
- Role check on every admin route and every admin server action/API.
- Passwords hashed (bcrypt); auth endpoints rate-limited; session cookie httpOnly, SameSite=Lax, Secure in production.
- Secrets only from environment variables (Azure configuration / GitHub secrets); `.env*` never committed except `.env.example`.
- Near-zero budget: no paid third-party services; SMTP and console mail transports only.
- Work happens on branch `claude/loving-fermat-8d5ffl`; commit after every task.

## Review Focus

Inputs the spec implies but never states; each has its pinning test in the named task.

1. Email typed with different case/whitespace (`" Alice@Example.COM "`) is the same account at register and login — Task 5, Task 6.
2. Course title written only in Bangla (or only emoji) still gets a non-empty, unique, URL-safe slug — Task 9.
3. "Mark paid" clicked twice or two requests at once creates exactly one enrollment and one paid transition — Task 11.
4. Typing the URL of a draft/unpublished course shows a student "not found", never the course — Task 10.
5. A logged-in student calling an admin server action directly (not through the UI) is refused — Task 12.

---

### Task 1: Project scaffold, tooling, CI, health endpoint

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind`/`postcss` config, `vitest.config.ts`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`, `src/app/layout.tsx`, `src/app/page.tsx` (placeholder), `src/app/api/health/route.ts`, `src/lib/env.ts`
- Test: `tests/health.test.ts`

**Interfaces:**
- Produces: `env` from `src/lib/env.ts` — Zod-validated object `{ DATABASE_URL: string; APP_URL: string; MAIL_TRANSPORT: 'console'|'smtp'; SMTP_URL?: string; MAIL_FROM: string; NODE_ENV: string }`. Throws on startup if invalid.
- Produces: `GET /api/health` → `200 {"status":"ok"}`.
- Produces npm scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test` (vitest run), `test:e2e` (playwright), `db:migrate` (prisma migrate deploy), `db:dev` (prisma migrate dev).

- [ ] **Step 1: Write failing test** `tests/health.test.ts`: import `GET` from `src/app/api/health/route`, assert response status 200 and JSON `{ status: "ok" }`.
- [ ] **Step 2: Run** `npx vitest run tests/health.test.ts` → FAIL (module missing).
- [ ] **Step 3: Scaffold** the Next.js TypeScript + Tailwind app in the repo root (npm, `src/` dir, `@/` alias to `src/`), add Prisma, Zod, bcryptjs, nodemailer, Vitest, Playwright dev deps. Implement `src/lib/env.ts` and the health route. Add a PostgreSQL 16 service container to `ci.yml` and steps: install, `prisma migrate deploy`, lint, typecheck, test, build. `.env.example` lists every key in `env` with safe placeholder values; a `.env.test` (gitignored, created by the executor) points `DATABASE_URL` at database `academy_test`.
- [ ] **Step 4: Run** `npm run typecheck && npx vitest run tests/health.test.ts && npm run build` → all pass. (If no PostgreSQL is available locally, install it with apt and create database `academy_test`; later tasks need it.)
- [ ] **Step 5: Commit** `scaffold next app, tooling and ci`.

---

### Task 2: Database schema, migrations, test helpers

**Files:**
- Create: `prisma/schema.prisma`, `prisma/migrations/*` (generated), `src/lib/db.ts`, `tests/global-setup.ts`, `tests/helpers/db.ts`, `tests/helpers/mailer.ts` (stub finished in Task 4)
- Modify: `vitest.config.ts` (globalSetup runs `prisma migrate deploy` on the test DB; `fileParallelism: false`; loads `.env.test`)
- Test: `tests/schema.test.ts`

**Interfaces:**
- Produces: `db: PrismaClient` singleton from `src/lib/db.ts`.
- Produces models (all ids `String @id @default(cuid())`, `createdAt`/`updatedAt` where sensible):
  - `User` {email unique (stored lowercase), name, passwordHash, role `Role` default STUDENT, emailVerifiedAt?}
  - `Session` {userId, tokenHash unique, expiresAt, ip?, userAgent?}
  - `EmailToken` {userId, type `EmailTokenType` (VERIFY|RESET), tokenHash unique, expiresAt, usedAt?}
  - `Course` {slug unique, title, summary, description, priceBdt Int, thumbnailUrl?, status `CourseStatus` (DRAFT|PUBLISHED) default DRAFT}
  - `Module` {courseId, title, position Int; unique(courseId, position) deferred-safe via reorder logic}
  - `Lesson` {moduleId, title, description?, durationSec Int?, position Int}
  - `Order` {userId, courseId, amountBdt Int, status `OrderStatus` (PENDING|PAID|CANCELLED), gateway String, gatewayRef String?, paidAt?}
  - `Enrollment` {userId, courseId, source `EnrollmentSource` (FREE|PAID|ADMIN), orderId? ; unique(userId, courseId)}
  - `AuditLog` {actorId?, action, entityType, entityId, meta Json?}
- Produces test helpers: `resetDb(): Promise<void>` (truncate all tables, cascade), `makeUser(over?: Partial<{email:string; name:string; role:'STUDENT'|'ADMIN'; verified:boolean; password:string}>): Promise<User>` (verified by default), `makeCourse(over?: Partial<{title:string; priceBdt:number; status:'DRAFT'|'PUBLISHED'; lessons:number}>): Promise<Course>` (creates one module with N lessons).

- [ ] **Step 1: Write failing tests** in `tests/schema.test.ts` (each calls `resetDb()` in `beforeEach`): duplicate `User.email` rejects; duplicate `Course.slug` rejects; second `Enrollment` for same (userId, courseId) rejects; deleting a `Course` cascades its modules and lessons.
- [ ] **Step 2: Run** `npx vitest run tests/schema.test.ts` → FAIL.
- [ ] **Step 3: Write** `schema.prisma`, run `npx prisma migrate dev --name init`, implement `db.ts` and helpers; `makeUser` hashes via `hashPassword` once Task 3 exists — until then store a fixed placeholder hash and revise in Task 3.
- [ ] **Step 4: Run** `npx vitest run tests/schema.test.ts` → PASS.
- [ ] **Step 5: Commit** `add database schema and test helpers`.

---

### Task 3: Utility libraries (password, tokens, slug, rate limit, i18n)

**Files:**
- Create: `src/lib/password.ts`, `src/lib/tokens.ts`, `src/lib/slug.ts`, `src/lib/rate-limit.ts`, `src/lib/i18n/index.ts`, `src/lib/i18n/bn.ts`, `src/lib/i18n/en.ts`
- Modify: `tests/helpers/db.ts` (use `hashPassword`)
- Test: `tests/lib/*.test.ts` (one file per module)

**Interfaces:**
- Produces: `hashPassword(plain: string): Promise<string>`; `verifyPassword(plain: string, hash: string): Promise<boolean>` (bcrypt cost 12; cost 4 when `NODE_ENV==='test'`).
- Produces: `randomToken(bytes?: number): string` (base64url, default 32 bytes); `sha256(input: string): string` (hex).
- Produces: `slugify(title: string): string` — lowercase, trims, keeps Unicode letters/numbers/marks (Bangla survives), other runs become a single `-`, no leading/trailing `-`; returns `""` if nothing remains.
- Produces: `createRateLimiter(opts: { max: number; windowMs: number; now?: () => number }): { hit(key: string): { allowed: boolean; retryAfterMs: number } }` (in-memory sliding window; single App Service instance is assumed and documented in the file header).
- Produces: `type Lang = 'bn' | 'en'`; `getT(lang: Lang): (key: MessageKey) => string`; `MessageKey` derived from the `en` dictionary; `getLang(): Promise<Lang>` reads cookie `academy_lang`, default `bn`.

- [ ] **Step 1: Write failing tests:**
  - password: hash ≠ plain; `verifyPassword` true for correct, false for wrong.
  - tokens: `randomToken()` is URL-safe and two calls differ; `sha256('a')` equals the known hex `ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb`.
  - slug: `slugify("Learn AI — Basics!")==="learn-ai-basics"`; `slugify("এআই কোর্স")==="এআই-কোর্স"`; `slugify("🚀🚀")===""`.
  - rate-limit: with `max:2`, third `hit('k')` in window has `allowed:false` and `retryAfterMs>0`; after advancing `now` past `windowMs` it is allowed; different keys are independent.
  - i18n: `Object.keys(bn)` equals `Object.keys(en)` (same key set); `getT('en')('nav.courses')` returns the English string.
- [ ] **Step 2: Run** `npx vitest run tests/lib` → FAIL.
- [ ] **Step 3: Implement** the signatures above (bcryptjs; Node `crypto`; sliding window with a `Map<string, number[]>`). Seed dictionaries with every UI string used by Tasks 8, 12, 13 as they are written (add keys to both files together).
- [ ] **Step 4: Run** `npx vitest run tests/lib` → PASS.
- [ ] **Step 5: Commit** `add password, token, slug, rate limit and i18n utilities`.

---

### Task 4: Mailer

**Files:**
- Create: `src/server/mail/mailer.ts`, `tests/helpers/mailer.ts`
- Test: `tests/mail/mailer.test.ts`

**Interfaces:**
- Produces: `type MailMessage = { to: string; subject: string; text: string }`; `interface Mailer { send(msg: MailMessage): Promise<void> }`; `class ConsoleMailer implements Mailer` (logs to stdout); `class SmtpMailer implements Mailer` (nodemailer, `env.SMTP_URL`, `env.MAIL_FROM`); `getMailer(): Mailer` (by `env.MAIL_TRANSPORT`).
- Produces (test helper): `class InMemoryMailer implements Mailer { sent: MailMessage[] }`.

- [ ] **Step 1: Write failing tests:** `getMailer()` returns a `ConsoleMailer` when `MAIL_TRANSPORT='console'`; `ConsoleMailer.send` resolves and writes the recipient and subject to `console.log` (spy); `InMemoryMailer` records messages in order.
- [ ] **Step 2: Run** `npx vitest run tests/mail` → FAIL.
- [ ] **Step 3: Implement** per Interfaces; `SmtpMailer` is not exercised in tests (needs a real server) — keep it a thin nodemailer wrapper.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `add mailer abstraction`.

---

### Task 5: Registration and email verification

**Files:**
- Create: `src/server/auth/service.ts`, `src/server/auth/errors.ts`
- Test: `tests/auth/register.test.ts`

**Interfaces:**
- Consumes: `db`, `hashPassword`, `randomToken`, `sha256`, `Mailer`/`InMemoryMailer`, `env.APP_URL`.
- Produces: `class AuthError extends Error { code: 'INVALID_INPUT'|'EMAIL_TAKEN'|'WEAK_PASSWORD'|'INVALID_TOKEN'|'INVALID_CREDENTIALS'|'EMAIL_NOT_VERIFIED'|'RATE_LIMITED' }`.
- Produces: `type AuthDeps = { mailer: Mailer; now: () => Date }`; `defaultAuthDeps(): AuthDeps`.
- Produces: `normalizeEmail(email: string): string` (trim + lowercase).
- Produces: `registerUser(input: { name: string; email: string; password: string }, deps?: AuthDeps): Promise<{ userId: string }>` — Zod-validates (name 1–100 chars, valid email, password ≥ 8 chars), stores normalized email, creates a VERIFY `EmailToken` (expires 24 h, only the sha256 stored), emails a link `${APP_URL}/verify-email?token=<raw>`.
- Produces: `verifyEmail(token: string, deps?: AuthDeps): Promise<void>` — sets `emailVerifiedAt`, marks token used; throws `AuthError('INVALID_TOKEN')` if unknown, expired or already used.

- [ ] **Step 1: Write failing tests** (`resetDb` per test, `InMemoryMailer` injected):
  - registering `" Alice@Example.COM "` stores `alice@example.com`; registering `alice@example.com` afterwards throws `EMAIL_TAKEN` (Review Focus 1).
  - password of 7 chars throws `WEAK_PASSWORD`; empty name throws `INVALID_INPUT`.
  - exactly one email is sent to the user, containing `/verify-email?token=`; the DB holds only the hash (raw token not found in any column).
  - `verifyEmail` with the emailed token sets `emailVerifiedAt`; reusing it throws `INVALID_TOKEN`; an expired token (advance `deps.now` 25 h) throws `INVALID_TOKEN`; garbage throws `INVALID_TOKEN`.
- [ ] **Step 2: Run** `npx vitest run tests/auth/register.test.ts` → FAIL.
- [ ] **Step 3: Implement** `registerUser`, `verifyEmail`, `normalizeEmail`, `AuthError`, `defaultAuthDeps` in the files above.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `add registration and email verification`.

---

### Task 6: Login, sessions and guards

**Files:**
- Create: `src/server/auth/session.ts`, `src/server/auth/cookies.ts`, `src/server/auth/guards.ts`
- Modify: `src/server/auth/service.ts` (add `login`)
- Test: `tests/auth/login.test.ts`, `tests/auth/session.test.ts`

**Interfaces:**
- Consumes: Task 5 exports.
- Produces: `type SessionUser = { id: string; name: string; email: string; role: 'STUDENT'|'ADMIN' }`.
- Produces: `createSession(userId: string, meta?: { ip?: string; userAgent?: string }, now?: Date): Promise<string>` (raw token; DB stores sha256; TTL 30 days); `getSessionUser(rawToken: string | undefined, now?: Date): Promise<SessionUser | null>`; `destroySession(rawToken: string): Promise<void>`; `destroyAllSessions(userId: string): Promise<void>`.
- Produces: `login(input: { email: string; password: string; ip: string; userAgent?: string }, deps?: AuthDeps): Promise<{ sessionToken: string; user: SessionUser }>` — rate-limited to 5 failed attempts per 15 min per `email+ip` (`RATE_LIMITED`); unknown email and wrong password both throw `INVALID_CREDENTIALS` (same message, still run a bcrypt compare to equalise timing); unverified throws `EMAIL_NOT_VERIFIED`.
- Produces: cookie helpers `SESSION_COOKIE = 'academy_session'`, `setSessionCookie(token: string): Promise<void>`, `clearSessionCookie(): Promise<void>`, `readSessionToken(): Promise<string | undefined>`.
- Produces guards: `class ForbiddenError extends Error`; `getCurrentUser(): Promise<SessionUser | null>`; `requireUser(): Promise<SessionUser>` (redirect to `/login` when anonymous); `assertAdmin(user: SessionUser | null): SessionUser` (throws `ForbiddenError` unless role ADMIN); `requireAdmin(): Promise<SessionUser>` (= `getCurrentUser` + `assertAdmin`).

- [ ] **Step 1: Write failing tests:**
  - login with `"  ALICE@example.com"` and the right password succeeds for the account registered as `alice@example.com` (Review Focus 1); `getSessionUser(sessionToken)` returns that user.
  - wrong password and unknown email both throw `INVALID_CREDENTIALS`; unverified user throws `EMAIL_NOT_VERIFIED`; sixth attempt inside 15 min throws `RATE_LIMITED`.
  - `getSessionUser` returns `null` for `undefined`, garbage, an expired session (31 days later) and after `destroySession`; `destroyAllSessions` invalidates every session of that user; the raw token is not stored in the DB.
  - `assertAdmin(null)` and `assertAdmin({role:'STUDENT',...})` throw `ForbiddenError`; an ADMIN passes through.
- [ ] **Step 2: Run** `npx vitest run tests/auth` → FAIL for new tests.
- [ ] **Step 3: Implement** per Interfaces (cookie options: httpOnly, sameSite `lax`, secure when `NODE_ENV==='production'`, path `/`, maxAge 30 days).
- [ ] **Step 4: Run** `npx vitest run tests/auth` → PASS.
- [ ] **Step 5: Commit** `add login, sessions and role guards`.

---

### Task 7: Password reset

**Files:**
- Modify: `src/server/auth/service.ts`
- Test: `tests/auth/reset.test.ts`

**Interfaces:**
- Produces: `requestPasswordReset(email: string, deps?: AuthDeps): Promise<void>` — always resolves the same way (no account enumeration); if the account exists, creates a RESET token (1 h) and emails `${APP_URL}/reset-password?token=<raw>`; rate-limited to 3 requests per hour per normalized email (silently stops sending beyond that).
- Produces: `resetPassword(token: string, newPassword: string, deps?: AuthDeps): Promise<void>` — validates password ≥ 8, sets new hash, marks token used, calls `destroyAllSessions(userId)`; throws `INVALID_TOKEN` for unknown/expired/used token.

- [ ] **Step 1: Write failing tests:** unknown email resolves and sends no mail; known email sends exactly one mail; `resetPassword` changes the password (old one fails `login`, new one succeeds) and logs out existing sessions; reusing the token throws `INVALID_TOKEN`; token older than 1 h throws `INVALID_TOKEN`; weak new password throws `WEAK_PASSWORD` and leaves the token usable; a VERIFY token cannot be used as a RESET token.
- [ ] **Step 2: Run** `npx vitest run tests/auth/reset.test.ts` → FAIL.
- [ ] **Step 3: Implement** both functions.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `add password reset`.

---

### Task 8: Auth pages, logout and admin bootstrap

**Files:**
- Create: `src/app/(auth)/register/page.tsx`, `login/page.tsx`, `verify-email/page.tsx`, `forgot-password/page.tsx`, `reset-password/page.tsx`, `src/server/auth/actions.ts` (`"use server"`), `src/components/SiteHeader.tsx` (language toggle, login/logout), `scripts/create-admin.ts`, `src/server/auth/admin-user.ts`
- Test: `tests/auth/admin-user.test.ts`

**Interfaces:**
- Consumes: Tasks 5–7 services, cookie helpers, `getT`.
- Produces server actions (each Zod-validates `FormData`, returns `{ ok: true } | { ok: false; error: MessageKey }`, redirects on success): `registerAction`, `loginAction` (reads client IP from `x-forwarded-for` first value, falls back to `"unknown"`), `logoutAction`, `forgotPasswordAction`, `resetPasswordAction`; `setLanguageAction(lang: Lang)`.
- Produces: `createAdminUser(input: { name: string; email: string; password: string }): Promise<User>` — creates (or upgrades an existing user to) `ADMIN`, verified; CLI: `npm run create-admin -- "<name>" <email> <password>`.

- [ ] **Step 1: Write failing tests** in `tests/auth/admin-user.test.ts`: `createAdminUser` yields role `ADMIN` with `emailVerifiedAt` set and a working `login`; calling it again for the same email does not duplicate the user and keeps ADMIN.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `createAdminUser` and the script; build the pages as plain accessible forms using `getT` (no hard-coded strings); failed server-action results show the translated error under the form; `loginAction` redirects admins to `/admin`, students to `/dashboard`.
- [ ] **Step 4: Run** `npx vitest run tests/auth/admin-user.test.ts && npm run typecheck && npm run build` → pass.
- [ ] **Step 5: Commit** `add auth pages and admin bootstrap script`.

---

### Task 9: Course authoring service and audit log

**Files:**
- Create: `src/server/audit.ts`, `src/server/courses/service.ts`, `src/server/courses/errors.ts`
- Test: `tests/courses/service.test.ts`

**Interfaces:**
- Produces: `recordAudit(entry: { actorId: string | null; action: string; entityType: string; entityId: string; meta?: Record<string, unknown> }): Promise<void>`.
- Produces: `class CourseError extends Error { code: 'NOT_FOUND'|'NO_LESSONS'|'HAS_ENROLLMENTS'|'INVALID_INPUT'|'INVALID_ORDER' }`.
- Produces (all take `actorId: string` last and write an audit entry named `course.create`, `course.update`, `course.publish`, `course.unpublish`, `course.delete`, `module.add`, `lesson.add`, `module.reorder`, `lesson.reorder`):
  - `createCourse(input: { title: string; summary: string; description: string; priceBdt: number }, actorId: string): Promise<Course>` — slug from `slugify(title)`; if empty use `course-<6 random chars>`; if taken append `-2`, `-3`, …; `priceBdt` integer ≥ 0.
  - `updateCourse(courseId: string, patch: Partial<{ title: string; summary: string; description: string; priceBdt: number; thumbnailUrl: string | null }>, actorId: string): Promise<Course>` (slug never changes after creation).
  - `publishCourse(courseId: string, actorId: string): Promise<Course>` — throws `NO_LESSONS` unless the course has ≥ 1 lesson; `unpublishCourse(courseId: string, actorId: string): Promise<Course>`.
  - `addModule(courseId: string, title: string, actorId: string): Promise<Module>` (appended at the end); `addLesson(moduleId: string, input: { title: string; description?: string; durationSec?: number }, actorId: string): Promise<Lesson>` (appended at the end).
  - `reorderModules(courseId: string, orderedIds: string[], actorId: string): Promise<void>`; `reorderLessons(moduleId: string, orderedIds: string[], actorId: string): Promise<void>` — `orderedIds` must be exactly the current id set, else `INVALID_ORDER`; positions rewritten 0..n-1 in one transaction.
  - `deleteCourse(courseId: string, actorId: string): Promise<void>` — throws `HAS_ENROLLMENTS` if any enrollment exists.

- [ ] **Step 1: Write failing tests:** two courses titled "AI Basics" get slugs `ai-basics` and `ai-basics-2`; title `"এআই কোর্স"` gets slug `এআই-কোর্স`; title `"🚀"` gets a non-empty slug starting `course-` (Review Focus 2); negative or fractional price throws `INVALID_INPUT`; `publishCourse` on a course without lessons throws `NO_LESSONS`, succeeds after `addModule`+`addLesson`; `reorderLessons` with a missing/extra id throws `INVALID_ORDER`, with valid ids persists the new order; `deleteCourse` with an enrollment throws `HAS_ENROLLMENTS`, without one removes it; each mutating call writes exactly one `AuditLog` row with the expected `action` and `actorId`.
- [ ] **Step 2: Run** `npx vitest run tests/courses/service.test.ts` → FAIL.
- [ ] **Step 3: Implement** per Interfaces; each function runs in a transaction where it touches more than one row.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `add course authoring service and audit log`.

---

### Task 10: Public catalog service

**Files:**
- Create: `src/server/courses/catalog.ts`
- Test: `tests/courses/catalog.test.ts`

**Interfaces:**
- Produces: `type CourseCard = { id: string; slug: string; title: string; summary: string; priceBdt: number; thumbnailUrl: string | null; lessonCount: number }`.
- Produces: `type CourseDetail = CourseCard & { description: string; modules: Array<{ id: string; title: string; lessons: Array<{ id: string; title: string; durationSec: number | null }> }> }` (outline only — never any video or asset fields).
- Produces: `listPublishedCourses(): Promise<CourseCard[]>` (newest first); `getPublishedCourseBySlug(slug: string): Promise<CourseDetail | null>`.

- [ ] **Step 1: Write failing tests:** a DRAFT course is absent from `listPublishedCourses` and `getPublishedCourseBySlug(draft.slug)` returns `null` (Review Focus 4); a published course lists with the right `lessonCount`; detail returns modules and lessons in `position` order; unknown slug returns `null`; Bangla slug resolves (URL-decoded input).
- [ ] **Step 2: Run** `npx vitest run tests/courses/catalog.test.ts` → FAIL.
- [ ] **Step 3: Implement** with Prisma `select` limited to the fields above.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `add public catalog queries`.

---

### Task 11: Orders, manual gateway and enrollment

**Files:**
- Create: `src/server/payments/gateway.ts`, `src/server/payments/orders.ts`, `src/server/enrollment/service.ts`, `src/server/payments/errors.ts`
- Test: `tests/payments/orders.test.ts`, `tests/enrollment/service.test.ts`

**Interfaces:**
- Consumes: `recordAudit`, `db`.
- Produces: `class OrderError extends Error { code: 'NOT_FOUND'|'ALREADY_ENROLLED'|'COURSE_UNAVAILABLE'|'ORDER_CANCELLED' }`.
- Produces: `interface PaymentGateway { name: string; initiate(order: { id: string; amountBdt: number }): Promise<{ kind: 'manual' } | { kind: 'redirect'; url: string }> }`; `ManualGateway` (name `"manual"`, always `{ kind: 'manual' }`); `getGateway(name: string): PaymentGateway` (only `manual` registered now; SSLCommerz registers later).
- Produces: `createOrder(userId: string, courseId: string): Promise<Order>` — course must be PUBLISHED (`COURSE_UNAVAILABLE`); already enrolled → `ALREADY_ENROLLED`; price 0 → order created already `PAID` with a `FREE` enrollment; otherwise returns the user's existing `PENDING` order for that course if one exists, else creates one with gateway `"manual"` and `amountBdt = course.priceBdt` (snapshot).
- Produces: `markOrderPaid(orderId: string, actorId: string | null, gatewayRef?: string): Promise<Order>` — one transaction: lock the order row, if already `PAID` return it unchanged (idempotent), if `CANCELLED` throw `ORDER_CANCELLED`, else set `PAID`/`paidAt`/`gatewayRef`, create the `PAID` enrollment; audit `order.paid` when `actorId` is non-null.
- Produces: `cancelOrder(orderId: string, actorId: string): Promise<Order>` (PENDING only).
- Produces: `enrollManually(email: string, courseId: string, actorId: string): Promise<Enrollment>` (source `ADMIN`; unknown email → `OrderError('NOT_FOUND')`; already enrolled returns the existing enrollment); audit `enrollment.manual`.
- Produces: `isEnrolled(userId: string, courseId: string): Promise<boolean>`; `listEnrollments(userId: string): Promise<Array<{ course: CourseCard; enrolledAt: Date }>>`.

- [ ] **Step 1: Write failing tests:**
  - `markOrderPaid` called twice, and called twice concurrently via `Promise.all`, leaves exactly one `Enrollment` and one `PAID` transition, no error thrown on the repeat (Review Focus 3).
  - `createOrder` for a free course enrolls immediately; for a paid course returns `PENDING` and no enrollment; calling it twice returns the same order; enrolled user gets `ALREADY_ENROLLED`; DRAFT course gets `COURSE_UNAVAILABLE`.
  - order `amountBdt` stays at the old price after `updateCourse` changes the price.
  - `markOrderPaid` on a cancelled order throws `ORDER_CANCELLED`.
  - `enrollManually` normalizes the email, is idempotent, and rejects unknown users; `listEnrollments` returns only that user's courses.
- [ ] **Step 2: Run** `npx vitest run tests/payments tests/enrollment` → FAIL.
- [ ] **Step 3: Implement** per Interfaces (`SELECT ... FOR UPDATE` via `db.$queryRaw` inside `db.$transaction` for the order lock; unique `(userId, courseId)` on `Enrollment` is the last-line guard).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `add orders, manual gateway and enrollment`.

---

### Task 12: Admin portal (guarded actions and pages)

**Files:**
- Create: `src/server/admin/actions.ts` (`"use server"`), `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`, `src/app/admin/courses/page.tsx`, `src/app/admin/courses/new/page.tsx`, `src/app/admin/courses/[id]/page.tsx`, `src/app/admin/orders/page.tsx`, `src/app/admin/students/page.tsx`
- Test: `tests/admin/guards.test.ts`

**Interfaces:**
- Consumes: Tasks 6, 9, 11 services; `requireAdmin`.
- Produces server actions, each beginning with `await requireAdmin()` before touching anything: `createCourseAction`, `updateCourseAction`, `publishCourseAction`, `unpublishCourseAction`, `deleteCourseAction`, `addModuleAction`, `addLessonAction`, `reorderModulesAction`, `reorderLessonsAction`, `markOrderPaidAction`, `cancelOrderAction`, `enrollManuallyAction` — same `{ ok: true } | { ok: false; error: MessageKey }` result shape as Task 8; `CourseError`/`OrderError` codes map to message keys.
- Produces pages: `/admin` (counts: courses, students, pending orders), course list, create form, course editor (details, modules, lessons, publish toggle, reorder up/down buttons), orders list with Mark paid / Cancel, students list with manual-enroll form. `admin/layout.tsx` calls `requireAdmin()` so every nested page is covered.

- [ ] **Step 1: Write failing tests** in `tests/admin/guards.test.ts`: with `getCurrentUser` mocked (`vi.mock`) to a STUDENT, to `null`, and to an ADMIN — for **every** exported action in `src/server/admin/actions.ts` (iterate over the module's exports so new actions are covered automatically): student and anonymous calls reject with `ForbiddenError` and write nothing to the DB (row counts unchanged); admin call with valid data does not throw `ForbiddenError` (Review Focus 5).
- [ ] **Step 2: Run** `npx vitest run tests/admin` → FAIL.
- [ ] **Step 3: Implement** actions and pages; forms use `getT`; no inline business logic in pages.
- [ ] **Step 4: Run** `npx vitest run tests/admin && npm run typecheck && npm run build` → pass.
- [ ] **Step 5: Commit** `add admin portal`.

---

### Task 13: Public site and student dashboard

**Files:**
- Create: `src/app/page.tsx` (replace placeholder), `src/app/courses/page.tsx`, `src/app/courses/[slug]/page.tsx`, `src/app/dashboard/page.tsx`, `src/server/enrollment/actions.ts` (`"use server"`: `enrollAction(courseId: string)`)
- Test: `tests/enrollment/actions.test.ts`

**Interfaces:**
- Consumes: `listPublishedCourses`, `getPublishedCourseBySlug`, `createOrder`, `listEnrollments`, `requireUser`.
- Produces: `enrollAction(courseId: string): Promise<{ ok: true; status: 'ENROLLED' | 'PENDING_PAYMENT' } | { ok: false; error: MessageKey }>` — `requireUser()` first; free → `ENROLLED`; paid → `PENDING_PAYMENT` with page text telling the student the trainer will confirm payment (until SSLCommerz lands).
- Produces pages: home with featured courses; `/courses` card grid; `/courses/[slug]` (outline, price in BDT, enroll button reflecting state: enroll / pending / enrolled; `notFound()` when service returns `null`); `/dashboard` listing enrolled courses (lesson count; progress arrives in a later plan).

- [ ] **Step 1: Write failing tests:** `enrollAction` with anonymous user redirects/rejects (no order created); free course → `ENROLLED` and enrollment row; paid course → `PENDING_PAYMENT` and a `PENDING` order; second call for paid course creates no second order; draft course id → `{ ok:false }` with `COURSE_UNAVAILABLE`.
- [ ] **Step 2: Run** `npx vitest run tests/enrollment/actions.test.ts` → FAIL.
- [ ] **Step 3: Implement** actions and pages (responsive Tailwind layout, Bangla/English text via `getT`).
- [ ] **Step 4: Run** → PASS; then `npm run build`.
- [ ] **Step 5: Commit** `add public site and student dashboard`.

---

### Task 14: Security headers and end-to-end smoke test

**Files:**
- Modify: `next.config.ts` (add `headers()`)
- Create: `playwright.config.ts`, `tests/e2e/smoke.spec.ts`
- Test: `tests/security-headers.test.ts`

**Interfaces:**
- Produces: headers on all routes: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `Strict-Transport-Security: max-age=31536000; includeSubDomains` (production only).

- [ ] **Step 1: Write failing tests:** `tests/security-headers.test.ts` calls `nextConfig.headers()` and asserts the four always-on headers are present for source `/(.*)`. E2E smoke (`tests/e2e/smoke.spec.ts`, runs against `next start` on the test DB, mail transport `console`): register a student → read the verification link from server log/test hook → verify → login → open published free course → enroll → see it in `/dashboard`; separately, student visiting `/admin` is redirected away; admin (created via `createAdminUser`) creates a course with a module and lesson, publishes it, and it appears at `/courses`.
- [ ] **Step 2: Run** `npx vitest run tests/security-headers.test.ts` → FAIL.
- [ ] **Step 3: Implement** the headers; write the e2e test and `playwright.config.ts` (use the pre-installed Chromium at `/opt/pw-browsers/chromium`, `--trace off`); add the e2e job to `ci.yml`.
- [ ] **Step 4: Run** `npx vitest run && npm run test:e2e` → all pass.
- [ ] **Step 5: Commit** `add security headers and e2e smoke test`.

---

## Self-Review Notes

- Spec coverage (Phases 1–2): scaffold/DB/auth/roles/base UI (Tasks 1–8); admin course management, public catalog, enrollment with manual gateway, audit of admin actions, role checks, rate limit, hashed passwords, secure cookies, secrets via env, Bangla+English UI (Tasks 3, 9–13); security headers (Task 14). Deferred to later plans by design: video pipeline, quizzes/progress, live sessions, SSLCommerz/coupons/certificates/Q&A/reviews/stats, Azure deployment (only CI here).
- Type consistency checked across tasks: `AuthDeps`, `SessionUser`, `CourseCard`, `CourseError`/`OrderError` codes, action result shape `{ ok: true } | { ok: false; error: MessageKey }`.
- Assumption flagged in `rate-limit.ts`: in-memory limiter is correct for a single App Service instance; a scale-out would need a shared store.
