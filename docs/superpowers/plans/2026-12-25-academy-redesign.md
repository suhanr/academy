# Academy redesign: implementation plan

**Goal:** build docs/superpowers/specs/2026-12-25-academy-redesign-design.md on the existing code.

**Architecture:** one additive migration and shared modules first (done in the foundation commit), then
six independent areas in parallel, each with its own files, translations file and tests; then merge,
whole-suite check, browser walk-through, review.

## Global constraints
- Existing look stays; square corners; no new npm runtime dependency; no third-party security service.
- Every text in Bangla and English, in `src/lib/i18n/areas/<area>.{en,bn}.ts`. Easy Bangla, "আপনি".
- Server actions: only async exports, guard first, acting user from the session.
- The schema and the foundation modules are frozen; a needed change goes through the lead.
- Works at 340, 390, 820 and 1440 px, with keyboard and touch, and with reduced motion.

## Shared (foundation)
`prisma` models; `src/lib/lesson-blocks.ts`, `practice.ts`, `lesson-text.ts`; `components/ui/dnd.tsx`,
`components/art/CourseGraph.tsx`, `components/learn/LessonText.tsx`, `FooterSwitch`, `SlimFooter`;
`src/server/security/events.ts`.

## Areas
1. **auth**: registration while mail is off, TOTP two-step login, recovery codes, new-device email,
   /admin/security (two-step, events, audit list, backups), encrypted daily backup and restore script.
2. **video**: playback grants, pacing, masked key, player, watermark guard, free preview.
3. **learn**: sequential unlocking, watch gating, practice, files, questions, classroom pages, copy protection.
4. **build**: course builder, lesson editors, course facts, admin course list.
5. **public**: home improvements, course page, login and account pages, other public pages, SEO.
6. **portal + course**: student dashboard and its pages, the 24-lesson course content and its seed.

## Review focus
- Two tabs of one student playing at once; laptop sleeping past the grant's end; seeking back and forth.
- A lesson moved, deleted or emptied while a student is on it; a course whose lessons have no video.
- Mail off, mail on, mail failing: register, login, reset, new-device notice.
- Dropping outside a list, dropping a lesson into an empty module, two admin tabs editing one course.
- Bangla digits in every number field; very long names; a course with one module or with twelve.
