# Live classes Implementation Plan

**Goal:** the site of এআই একাডেমি: one live course, weekly slots, admission, payment by hand, student portal, admin; Shikhi.AI kept behind a switch.

**Architecture:** one code base, `getSite()` decides per request which site is shown. New server code sits in `src/server/classes/` and `src/server/site/`; pages in `/admission`, `/portal`, `/admin/{slots,admissions,learners,syllabus}`. Payments, homework, notices, coupons, media and security keep their services and gain a slot.

**Tech Stack:** Next.js 16, React 19, Prisma 7, PostgreSQL, Tailwind 4, Vitest, Playwright.

**Spec:** docs/superpowers/specs/2027-01-01-live-classes-design.md. Executed natively, in this session.

## Global Constraints
- Nothing changes for visitors until `site.mode` is `live`. All old tests stay green.
- Bangla and English keys together; times in Asia/Dhaka (UTC+6); digits may be typed in Bangla.
- Seat held 24 h without TrxID; class opens 15 min before, closes 30 min after its end; notices ≤ 90 mails a day.
- Meet links never reach the browser except as a redirect of an allowed join.

## Review Focus
1. Two people take the last seat at once: one gets it, the other is told to pick another slot.
2. TrxID typed in Bangla digits, with spaces, or already used by someone else.
3. Payment sent after the 24 h hold, when the slot has filled up.
4. The outline or weekly times change after some classes have been held: past classes stay as they were.
5. A person who already has a Shikhi.AI account applies.

## Tasks
- [ ] 1. Migration and schema: `Course.kind`, `Batch`, `ClassMeeting`, `Attendance`, `OutboxMail`; `Order.{batchId,payMethod,payFrom,submittedAt,rejectedAt,heldUntil}`; `Enrollment.batchId`; `User.{phone,occupation,district}`; `Notice.batchId`; `Assignment.{batchId,lessonId}`. Test: `tests/schema.test.ts` and all old tests.
- [ ] 2. `src/server/site/mode.ts`: `getPublicSite()`, `getSite()`, `brandOf(site, lang)`, `onlyOn(site, to)`; switch and preview actions; brand in header, footer, titles, mail. Test: `tests/site/mode.test.ts` (default full; preview cookie only for admins).
- [ ] 3. `src/lib/schedule.ts`: `classTimes(weekly, from, count, after?)`, `describeWeekly`. Test: `tests/lib/schedule.test.ts`.
- [ ] 4. `src/server/classes/course.ts` (course, outline) and `slots.ts` (`createSlot`, `updateSlot`, `relay`, `moveMeeting`, `postponeFrom`, `setCancelled`, `addMeeting`, `listSlots`). Test: `tests/classes/slots.test.ts` (Review Focus 4).
- [ ] 5. `admission.ts`: `placeOrder(userId, slotId, coupon?)`, `submitPayment`, `rejectPayment`, `moveLearner`, `removeLearner`; `markOrderPaid` passes the slot on; `registerUser({instant, profile})`. Test: `tests/classes/admission.test.ts` (Review Focus 1, 2, 3, 5).
- [ ] 6. `student.ts`: `getPortal(userId)`, `getMeeting(userId, id)`, `joinMeeting(user, id, now)`, attendance; slot rules in notices and homework. Test: `tests/classes/student.test.ts`.
- [ ] 7. `src/server/mail/outbox.ts`: `queueNoticeMails`, `queueMail`, `drainOutbox(mailer, now)`, worker. Test: `tests/mail/outbox.test.ts`.
- [ ] 8. Admin pages. 9. Admission and portal pages. 10. Public pages and texts.
- [ ] 11. Screens on phone and desktop, whole flow in a browser, docs (email guide in Bangla), pull request.
