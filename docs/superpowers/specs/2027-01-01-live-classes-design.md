# এআই একাডেমি: live classes first

Approved by the owner in chat on 2027-01-01. This file records the decisions.

## Why
The video-course academy (Shikhi.AI) needs more time. Until then the owner wants to teach now: a
public site that explains one course, admission into a fixed weekly slot, and a portal in which the
student finds every class. Nothing of Shikhi.AI may be lost; it must be possible to go back.

## Goals
- Visitor sees the course, the whole outline, the slots with seats left, the fee, and is admitted.
- Student opens the portal and sees the next class, its time and one button that leads into it.
- The owner runs everything from the admin: slots, dates, links, payments, notices, homework.
- One switch goes back to Shikhi.AI with all accounts and content intact.

## Not now
Recorded video, automatic payment, instalments, teacher accounts, SMS, a Meet call inside the page
(Google offers no dependable way; Meet opens in a new tab).

## Approaches
1. **One code base, two sites, a switch in the admin** (chosen). Accounts, payments and content stay in
   one database; later the two can run side by side on two domains.
2. A copy in a backup folder: goes stale, hard to merge back.
3. A separate site and database: splits the students in two.
A permanent branch `backup/shikhi-ai-2027-01` keeps the code as it was.

## The switch
Setting `site.mode`: `full` (Shikhi.AI, also when nothing is set) or `live` (এআই একাডেমি). Deploying
changes nothing for visitors; the owner presses the switch. An admin can look at the other site first
(cookie, admins only). In live mode the video pages lead to the new ones.

## Names
Live site: "এআই একাডেমি" / "AI Academy". No Shikhi.AI anywhere in live mode: header, footer, titles,
share card, emails, information pages.

## Data
- `Course.kind` VIDEO | LIVE. A live course reuses modules and lessons: one lesson = the topic of one class.
- `Batch` = a slot: weekly days and times, first day, length, seats, Meet link, open/closed.
- `ClassMeeting` = one dated class of a slot, with the lesson it covers and a note from the trainer.
- `Attendance` = one student in one class (entered through the button, or set by the admin).
- `Order` and `Enrollment` get the slot; `Order` gets the payment method, sender number and TrxID.
- `User` gets phone, occupation and district. `Notice` and `Assignment` may belong to one slot.

## Admission
Pick a slot, give name, phone, email, password (and occupation, district if wanted). The account opens and
the person is signed in at once, with or without email switched on. The fee (৳3,500 at first, editable) is
paid in one go by bKash or Nagad; the student writes the sender number and TrxID. A seat is held
for 24 hours without a TrxID, and until the owner decides once there is one. One TrxID counts once.
The owner confirms by hand; the portal then opens.

## Student portal (/portal)
Next class first, with the time left and "ক্লাসে ঢুকুন" (opens 15 minutes before, closes 30 minutes after the end;
pressing it marks attendance; the link itself is never shown). Then routine, class page (topic, trainer's
note, files, homework), homework, notices, payment, profile.

## Admin
Today (classes, payments to confirm, homework to mark), course (texts, fee, outline, files), slots and
routine (dates are laid out from the weekly times; one class can be moved, cancelled, or pushed back with all
after it), admissions and payments, students, homework, notices, coupons, settings (payment numbers, switch).

## Notices
Shown in the portal and sent by email when email is on. Mails go out one by one in the background, never
more than 90 a day for notices (the free plan allows 100), and the notice says how many went out.

## Calls made here
- All times are Bangladesh time. One class per lesson, in order.
- Moving to another slot is done by the owner.
- Files are attached to the topic, so every slot shares them; 4 MB each, as today. Larger things go in as links.
