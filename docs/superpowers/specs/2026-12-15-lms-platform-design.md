# Academy LMS — Design

Date: 2026-12-15
Status: Approved by owner in conversation (approach A for video protection)

## Intent and why

The owner teaches AI usage and other core technologies and wants to sell those
courses directly from their own website. Students register, pay, watch protected
video lessons, pass quizzes, and finish with live call(s) with the trainer for
final assessment and Q&A. The owner has no budget for paid video/DRM services,
holds a one-year Microsoft Azure subscription, and does not have deployment
skills, so the build must deploy to Azure from GitHub with minimal manual steps.

## Goals

- Public site: course list, course detail, registration/login.
- Student portal: enrolled courses, progress, quizzes, booking live sessions, certificates.
- Trainer/admin portal (`/admin`): create/manage courses, modules, lessons, upload
  videos, build quizzes, set availability, manage students/enrollments/coupons, see stats.
- Protected video delivery built in-house (zero extra monthly cost beyond Azure).
- Live-session scheduling: trainer-defined slots, group (batch) or 1-on-1.
- Payment through SSLCommerz, added after the core is working, behind a gateway interface.
- Auto-deploy to Azure App Service via GitHub Actions on push.

## Non-goals

- Paid DRM (Widevine/FairPlay). Screen-recording cannot be fully blocked.
- Hosting the live video call itself (we store/send a Meet/Zoom/Jitsi link).
- Mobile apps, multi-tenant/multiple-trainer marketplace (single owner/trainer
  org for v1; data model keeps an `instructor` role so it can grow).

## Anti-goals (failure even if it "works")

- Anyone who has a video URL can download or share it indefinitely.
- A student can skip ahead to later lessons or the live session without finishing prerequisites.
- Owner cannot deploy or operate it without developer skills.

## Constraints

- Azure subscription (1 year), GitHub repo `suhanr/academy`, branch work on `claude/*`.
- Budget near zero: use the cheapest Azure tiers; no paid third-party media services.
- Owner and Bangladeshi students: BDT currency, SSLCommerz, Bangla + English UI text.
- Security-sensitive (passwords, payments, content): follow standard hardening.

## Approaches considered

Video protection (owner chose A):

- **A. In-house encrypted HLS on Azure Blob (chosen).** Videos transcoded with
  ffmpeg to HLS with AES-128 encryption. Key served only through an authenticated
  endpoint that checks enrollment; playlist/segment URLs are short-lived signed
  URLs; player overlays the student's email/ID as a moving watermark; limit
  concurrent sessions per account; no download button. Stops IDM/link sharing and
  makes leaks traceable. Does not stop screen recording.
- B. Paid DRM service (VdoCipher/Bunny etc.): stronger, recurring cost. Rejected for budget.
  The video layer sits behind a `VideoProvider` interface so B can replace A later.

Application architecture: single Next.js (TypeScript) full-stack app (chosen) versus
separate API + SPA front ends. Single app is cheaper to host, simpler to deploy for a
non-developer owner, and one codebase for public/student/admin surfaces.

## Design

**Stack (builder's calls):** Next.js (App Router, TypeScript), PostgreSQL via Prisma,
Auth.js-style credentials auth with email verification + password reset, Tailwind UI.
Azure: App Service (Linux), Azure Database for PostgreSQL Flexible Server (burstable),
Blob Storage for video/assets, Azure Container Apps job or App Service WebJob for ffmpeg
transcoding, Azure Communication Services/SMTP for email. CI/CD: GitHub Actions.

**Domain model:** User(role: student|admin), Course, Module, Lesson(video, order),
Quiz/Question/Option/Attempt, Enrollment, LessonProgress(watched seconds, completed),
Coupon, Order/Payment, AvailabilitySlot, Booking, Certificate, QnAThread/Message, Review,
Announcement.

**Learning rules:** lesson completes at ≥90% watched; next lesson unlocks when previous
is complete and its quiz passed (pass mark configurable per quiz); resume from last position.
Live-session booking unlocks when all lessons and quizzes are complete.

**Live sessions:** trainer creates slots (date/time, capacity, meeting link). Capacity 1 =
individual; >1 = group batch. Student books/cancels (until a cut-off); email confirmation and reminder.

**Payments:** `PaymentGateway` interface. Phase 1 uses a manual/test gateway (admin can
enroll a student or mark paid). Phase 5 adds SSLCommerz with server-side validation of every
IPN/callback before granting access. Idempotent order handling.

**Certificates:** generated PDF with unique verification code and public verify page.

**Extras included:** coupons, Q&A per lesson, reviews, announcements, trainer dashboard
(sales, enrollments, progress).

**Security:** hashed passwords, rate-limited auth, CSRF-safe session cookies, role checks on
every admin route/API, signed URLs, private blob container (no public access), server-side
enrollment check on key/segment endpoints, audit of admin actions, secrets only in Azure
configuration / GitHub secrets.

## Phases

1. Foundation: repo scaffold, DB schema, auth, roles, base UI.
2. Course management (admin) and public catalog + student enrollment (manual gateway).
3. Video pipeline: upload, transcode to encrypted HLS, protected player, watermark, session limit.
4. Quizzes, progress tracking, lesson unlocking, student dashboard.
5. Live-session availability and booking, emails.
6. SSLCommerz payment, coupons, certificates, Q&A, reviews, admin dashboard.
7. Azure infrastructure + GitHub Actions deployment, with a step-by-step guide for the owner.

## Left to the builder / assumed defaults

- Expected scale is small (hundreds of students, tens of hours of video); sizing chosen
  accordingly and revisited if the owner shares real numbers.
- Exact UI visual design, Bangla/English copy, and email provider.
- Transcoding runtime on Azure (WebJob vs Container Apps job) decided in the plan based on cost.
