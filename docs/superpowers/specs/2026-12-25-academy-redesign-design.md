# Shikhi.AI: same design, better academy

Approved by the owner on 2026-12-25 as a clickable prototype. This file records the decisions.

## Idea
Teach the core of AI in easy Bangla to people of any field: not one tool, but how to think and how to
instruct any AI tool. The eight boxes of the home page's graph are the eight modules of the course
"কমনসেন্স দিয়ে এআই" (24 lessons, 3 each), and the same graph shows a student's progress.
Headline stays "আগে কমন সেন্স, তারপর এআই".

## Look: what is there stays
Animated hero, header, off-canvas menu, colours, fonts, graph, video card and footer stay. Buttons are
square everywhere, never round. No green gradient cards. The home style moves to every other page.
Portals and the classroom get a one-line footer.

## Home (four improvements)
Two buttons on the first screen; the scroll story reaches the video in about 2.5 screens instead of
4.5 (left-over sentences move to the belief section); "নিজে করে দেখুন" lab: add four parts to a request
and watch the answer change; the graph's boxes are the course's modules.

## Course page, login
Course page: home style, before/after comparison, free lessons, price, one clear button.
Login: the hero's animation behind a two-field form; login and new account are two tabs.

## Classroom
Lesson = blocks: video, text, quiz, practice, file, live. Tabs under it: practice, my notes, ask a question
(with the place in the video). A lesson is done when its video was really watched (80%), its quiz
passed and its practice passed. In a sequential course the next lesson opens only then (free-preview
lessons are always open; admins always pass).

## Student portal
Opens on one big job: continue the lesson where they stopped. Then the graph as learning map, live
class, feedback on assignments.

## Admin
Course builder on one page: drag modules and lessons, drag blocks onto lessons, rename in place, undo,
autosave, live phone preview, publish checklist; course facts edited in place on a preview of the page.
All of it also works with keyboard and touch.

## Security (all self-built, no third-party security service)
- Video: AES-128 HLS as today, plus a playback grant: minutes long, tied to one signed-in browser, one
  playing video per account, segments paced to viewing speed; far too fast = cut off and reported.
  The key is masked per grant. Moving name and email over the picture; playback stops if it is removed.
- Content: nothing of a locked lesson leaves the server; copying is blocked on lesson text; the
  student's name is printed faintly behind it.
- Site: two-step login for admins (TOTP, recovery codes), an email on sign-in from a new device, daily
  encrypted backups, a list of who changed what.
- Known limit, told to the owner: nobody can fully stop screen recording; the name in the picture makes a leak traceable.

## Accounts while email is off
Production runs with MAIL_TRANSPORT=disabled, so today nobody can register. While mail is off,
registration opens the account at once and signs the person in; when mail is switched on, unverified
accounts must verify (the "forgot password" link does that too).

## Later (owner's decision)
Payment method, the shikhi.ai domain, more courses, AI feedback in practice.

## Open with the owner
Course name (default "কমনসেন্স দিয়ে এআই"), price (sample ৳১,৫০০), his name, photo and two lines.
All three are editable in the builder and do not block the work.
