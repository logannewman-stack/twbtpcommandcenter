# The Owners' Lounge

The private members' space for **The Woman Behind the Practice, 2027**: twenty dental practice owners and Leah.
It lives at `thewomanbehindthepractice.com/lounge` and is built from the full build specification
("0 The Owners' Lounge Full Build Specification" in the shared Drive folder).

- **Next.js 16** (App Router, `basePath: "/lounge"`), React 19, TypeScript
- **Postgres** (Supabase in production), plain SQL migrations in `db/migrations`
- **Private file storage** (a Supabase bucket in production) served only through links that expire
- **Resend** for email, **Stripe** webhook for enrollment, **Vercel Cron** for the Friday summary and reminders
- Sign in with a username (her email) and a password she chooses from her invitation link. Passwords are never emailed.
- **Courses** for Lounge women and for **course clients**, who see only their courses

## Run it locally

You need Node 20 or newer and Postgres 16.

```bash
npm install
cp .env.example .env.local          # then set ADMIN_EMAIL=leah@example.com for local work
createuser -s lounge; createdb -O lounge owners_lounge   # or point DATABASE_URL at any Postgres
npm run db:migrate
npm run db:sample                   # the program plus twenty sample women, posts, Wall and Buddies
npm run dev
```

Open http://localhost:3000/lounge and sign in as `jenna.morales@example.com` (a member), `priya.shah@example.com`
(The Concierge Year, with a private line already started) or `leah@example.com` (Leah).
With `EMAIL_PROVIDER=console`, every email prints to the terminal, and the sign in page shows the link directly.

Set `LOUNGE_TODAY=2027-02-10` in `.env.local` to see the Lounge as it looks on any day of the year. It is ignored in production.
Try `2026-12-10` (before the first session), `2028-02-01` (the read only months) or `2028-04-15` (download only).

| Command | What it does |
| --- | --- |
| `npm run dev` | Local server at http://localhost:3000/lounge |
| `npm run db:migrate` | Apply any new files in `db/migrations` |
| `npm run db:seed` | Load the months, Library, launch copy and Leah's account. Safe to rerun; never overwrites Leah's edits |
| `npm run db:sample` | The above plus sample women (local only; on the live site, Leah's Desk adds and removes them) |
| `npm run db:reset` | Wipe the local database and load the sample again. Refuses to run on Supabase or in production |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests at 390px against a production build and its own `owners_lounge_test` database |
| `npm run typecheck` | TypeScript |

For `test:e2e`, create the test database once (`createdb -O lounge owners_lounge_test`). If Playwright's own browser
is not installed, point it at any Chromium with `CHROMIUM_PATH=/path/to/chrome`.

## Where things are

```
db/migrations/        the schema (one table per idea; see 001_init.sql)
scripts/              migrate, seed (program content, Library upload, sample women)
src/lib/program.ts    the 2027 year: dates, themes, books, Blueprint pages, capacities, rooms, levels
src/lib/ics.ts        calendar feeds (stable event ids, reminders, line folding)
src/lib/community.ts  who may see whose name: anonymous posts are masked here, on the server
src/lib/meet.ts       Meet the Twenty charts (hidden until three answers)
src/lib/buddies.ts    Becoming Buddy pairs without repeats
src/lib/jobs.ts       Friday summary, session reminders, reply alerts
src/lib/lifecycle.ts  the end of the year: open, read only, download only
src/lib/typeset.ts    curly quotes for anything a woman or Leah typed
src/lib/email/        email templates and sending (with a dedupe key per email)
src/app/(lounge)/(rooms)/  the rooms every woman visits: Welcome, Library, My Blueprint, My Year, the Table, the Wall,
                      Book Club, Meet the Twenty, Get to Know Me (they share a soft loading shimmer)
src/app/(lounge)/desk/     Leah's Desk, with Everyone's year (desk/women) and each woman's year (desk/women/[id])
src/lib/data/progress.ts   how each woman's year is going, and what Leah may see of it
src/app/(lounge)/private/  the Concierge Year's private line with Leah
src/app/(lounge)/room/     My Room: each woman's own room with Leah (rooms/ is Leah's list and her view of one room)
src/app/globals.css   the whole design system: colors, type, cards, motion
src/app/api/          Stripe webhook, assessment results, cron
```

Leah's Desk and the private line sit outside `(rooms)` on purpose: anyone who should not be there is turned away by the
server before a single byte of the page is sent.

## How it looks and feels

- **Palette**: deep navy `#14233C`, warm gold `#A8875A` with a lighter `#D9BD86`, ivory paper, and soft blush, sage and mist
  for accents. Every color is a variable at the top of `src/app/globals.css`.
- **Type**: Cormorant Garamond for headings, names and Leah's words; DM Sans for everything she reads and taps.
- **Motion**: pages rise in gently, the compass blooms, score bars grow. All of it stops for anyone who has asked her phone
  or computer for reduced motion.
- **Phones first**: every room is checked at 390px. On a phone the rooms sit in a bottom bar, and the Lounge can be added to
  the home screen, where it opens full screen with its own icon.
- **Kind feedback**: saving, posting and sharing answer with a small note at the bottom of the screen, never a page reload.
- **Keyboard and screen reader**: a skip link, a visible focus ring on every control, labelled charts, and switches that
  announce themselves as switches. The browser tests tab through Welcome to check.

## Everyone's year, and My Year

**Everyone's year** (in Leah's menu, and from the top of Leah's Desk) shows all twenty at a glance: how many have settled
in (calendar, Get to Know Me, Library), chosen a one thing this month, joined Book Club and stopped by this week; then a row
per woman with her first steps, her Blueprint, a dot for each month she chose a one thing, what she has shared at the Table
and on the Wall, and her last visit. Leah can narrow it by level, or to **Might love a note** (no visit in two weeks).

Each name opens **her year**: settling in, her Compass (with her first scores dashed in if she retook it), her Becoming
Statement and true north, then month by month her one thing, Book Club and one action, notes she shared with Leah, and her
posts and Wall items. Notes she keeps to herself never appear there.

Each woman has the same picture of herself in **My Year** (in her menu, and from Welcome), with her private notes marked
"Just for you". The privacy page tells her Leah sees how her year is going.

## Courses and course clients

Leah builds courses in **Courses** (her menu, and the top of Leah's Desk):

- **Lessons**, each with a video, words to read, and files to download. For video, paste a YouTube, Vimeo, Loom or Wistia link
  (unlisted is fine, and any length works), or upload a video file. Workbooks, worksheets, slides and audio upload too, several
  at once. Uploads go straight from her browser to the private file storage with a progress bar, so a big file never passes
  through the site's own server (which takes 4.5 MB at most on Vercel).
- **Who gets it:** whole Owners' Lounge levels (everyone at the level, including anyone who joins later), people one by one,
  or both. A course stays a draft, seen only by Leah's team, until she publishes it; publishing can email everyone who has it.
- **How everyone is doing:** each person's lessons done, and when.

**Course clients** take Leah's courses without being in the Owners' Lounge. They see only **My Courses** and **My Account**;
every Lounge room sends them back to their courses, and they never appear among the twenty, in Meet the Twenty, the Friday
summary or Buddies. A client who enrolls in the year can be moved into the Lounge from People and invitations, keeping her
courses and progress.

**People and invitations** (Leah's menu) adds many people at once: one per line, name then email, or pasted from a
spreadsheet. Leah chooses **Courses, coaching or a group** (outside the Lounge) or **The Owners' Lounge** (and the level),
which courses, one on one coaching, a group, and whether to email the invitations now. Each invitation carries the person's **username** (their email) and a button to **choose a password**; the
link works for 14 days, once. **Copy join link** makes a fresh link without sending anything, for Leah to text or email
herself; it is the way in until email is set up. "Forgot your password" on the sign in page emails a link that works for an
hour.

Passwords are kept as scrypt hashes in their own table (`member_passwords`), never with the member record, so no page can
send one to a browser. Ten wrong passwords for one email in 15 minutes, and that email waits. Choosing a new password signs
out every other device.

### Leah's member list

Rows copied straight from **The Owners' Lounge Member List** sheet (Name, Status, Level, Email, the Capacity Assessment day,
the five scores, True north, Word for 2027, and the rest) paste into the same box, header row and all. The form notices the
list and switches to The Owners' Lounge. Each woman comes in at the level on her row, with her scores saved as an assessment
Leah entered (once; pasting again adds nothing twice), and her true north and word for the year filled in where the Desk has
none yet, so an edit made in the Lounge is never undone. Anyone whose Status isn't in yet (Not yet, Pending, Waitlist and the
like) is held back and named. Rows without an email go back into the box to fix. Her **word for the year** shows on My
Blueprint, in Everyone's year, and can be set from the Blueprint upload on Leah's Desk.

**Without pasting:** set `MEMBER_LIST` in Vercel (Production, Sensitive) to the same rows, header row included, as they are
or as `base64:` and the rows encoded (so tabs and line breaks survive the settings page). The next production deploy with a
database brings them in exactly as the paste box would (`src/lib/setup/people-import.ts`), once for each version of the list,
so someone Leah later takes out isn't brought back by the next deploy. **Nobody is emailed:** Leah sends each invitation
from People and invitations when she's ready. Only counts are kept (the `member_list_import` setting) and shown on the
status page; the list itself stays in Vercel's settings.

## Coaching and groups

**One on one coaching.** Anyone can be coached by Leah: a client outside the Lounge, or a Lounge woman at any level. Tick
**One on one coaching** when inviting them, or open **Coaching and groups** under their name in People and invitations.
They get the same private line as The Concierge Year (below); Leah's Private lines list marks them **Coaching**. A coaching
client who has no course is invited with a note about her private space with Leah instead of a course email, and her home
shows her line and her groups.

**Groups.** A group is a small circle Leah runs, like a mastermind or a cohort, with its own table: posts and replies with
names, nothing anonymous. Leah starts one under **Your groups** in People and invitations, and puts people in it as she invites
them or from **Coaching and groups** under their name. A group can mix Lounge women and clients. Each person sees her groups in
her menu with a count of what's new. Only the people in a group, Leah and her team can open it; group posts live in their own
tables (`group_posts`, `group_replies`), so nothing written in a group can reach a Lounge page, a Lounge email or another
group. **Rename or close** a group from the same list; closing it takes it away from its people and keeps it for Leah.

## My Room

Every woman (Lounge women at every level, coaching and course clients too) has her own room with Leah, under **My Room** in
her menu, titled with her name. Leah opens **Rooms** in her menu, or **Her room** on a woman's year, and adds whatever she
likes: a note, a link (YouTube, Vimeo, Loom and Wistia links play right there), files (PDFs, Word, Excel, slides,
pictures, audio, video, several at once, picked or dropped, sent straight to storage), or **something for her to work on**,
which sits at the top of the room with a Done box. **Share with several women** at the top of Rooms puts the same thing in
every room Leah ticks (or everyone in the Lounge at once): the file is stored once under `rooms/shared/`, each woman gets her
own copy to answer on and tick done, and taking it out of one room leaves it in the others. The woman answers on anything, with
words or a file, adds her own work, and ticks things done. Leah's view of a room also shows her practice at a glance (name,
city, years in dentistry, level, when she last came in) and her work there (to work on, done, what she's added), with links
to her year and her Get to Know Me. Welcome shows a woman what's waiting for her in her room.

Only Leah and the woman can open a room: not Leah's team, not the other women, not the Supabase web API (row level
security, like every table). One email per burst: the first thing added in an hour sends an email with just the title, the
rest wait in the room. A woman who hasn't joined yet isn't emailed; her room is ready when she comes in. Tables:
`room_items`, `room_replies`, `room_files` (`db/migrations/008_rooms.sql`, `009_room_files.sql`); files live under
`rooms/<her id>/` (or `rooms/shared/`) in private storage, and a file is deleted only when no room points at it anymore.

## Leah's team

`TEAM_EMAIL` (Vercel, same format as `ADMIN_EMAIL`) lists the people who help Leah run the Lounge. They see Leah's Desk,
Everyone's year, Courses, People and invitations and every group, so they can help with uploads, invitations and the
Library. They never see a private line, a woman's room, the notes women share with Leah, or the name on a post shared without one; those stay
with the people in `ADMIN_EMAIL`. Someone in both lists is treated as team. Leah can also **Add someone to your team** and
**Take off the team** in People and invitations, and copy a teammate's join link there. The preview pass is for `ADMIN_EMAIL`
only; a teammate comes in with a join link and a password.

## The tour

Nobody is dropped into a tour. The first time anyone signs in, a card asks whether she'd like one: **Yes, show me around**
or **Not now**. Lounge women, course clients, coaching clients and Leah's Desk each get their own stops: one for each room,
in the order of the menu, each opening its room behind the card and listing what she can do there. The copy lives in
`src/lib/tour.ts`; every button it names is spelled as it is on the page, so change both together.

Reaching the last stop is what counts as having taken it (`members.tour_taken_at`). **Not now**, Escape, or closing it before
the end sets the offer aside (`tour_asked_at`, `tour_asks`): it comes back on a later visit, 3 days apart, and stops after 3
times (`TOUR_ASK_GAP_DAYS`, `TOUR_ASKS_MAX`). Anyone who was here before the offer existed and never took the tour to the end
is asked the next time she opens the site. **Take the tour** in Get to Know Me, My Account and the first visit guide on
Welcome opens it anytime. Sample and example accounts are marked as having taken it, so the preview never opens on it.

## This Week from Leah

A short note from Leah for every Monday of the year: a title, the note, one thing to try, a question for the Table, and a
line to carry. It is one row for each week in `weekly_questions`, the table that already held the week's question
(`db/migrations/013_weekly_notes.sql` adds the other columns).

- **Welcome** has the card, first on the page: a small gold label (month, season, theme), the title, the note, **One thing,
  if you'd like**, and the line in the quote style. Under it, links to the month's Blueprint pages, the month's book (only
  for a woman whose latest Book Club answer is yes) and **Past weeks**.
- **A session week** shows the gathering under the note with the same Join button as the calendar, in her own time zone,
  until the session is over. It comes from the `months` calendar, so it follows a date Leah moves. Any other gathering (the
  day at Pier Sixty-Six) shows as Leah wrote it, under **Also this week**, beside the session when a week has both.
- **The Table** pins that week's question as This week's question from Leah, above the posts on a phone and beside them on
  a wide screen. One row for each week means a question is never posted twice. Before the first week arrives there is no
  question yet: `questionForWeek` never reaches for a week still to come, at the Table or in Friday's email.
- **Friday's summary** closes with the week's line. A quiet week pauses the email as before; the card on Welcome still changes.
- **It changes on Monday at 6 a.m. in each woman's own time zone** (`weekOf` in `src/lib/time.ts`). No job runs: the week
  is worked out when the page is read, so nothing can fail to post. **Past weeks** (`/weeks`) keeps every earlier note,
  newest first. A week still to come is never read by a member's page.
- **Leah's Desk, This Week from Leah** (`/desk/weeks`): the whole year, a form for each week, and **Swap two weeks**, which
  trades the words and leaves each week its date, month and gathering. A week changed here is marked as hers.
- **See this week as she will** (`/desk/weeks/[week]`), on each week there: that week exactly as a woman will find it, for
  Leah and her team only. It is the same card Welcome draws (`src/components/ThisWeek.tsx`), then the question as it will
  stand at the Table and the line as it will close Friday's email. A member who tries the address is sent to Welcome.
- **Load the year's file**, on the same page, takes the sheet saved as CSV and follows the same rules as the deploy (below),
  so Leah can bring in a corrected file herself. A sheet Excel saved the older way (Windows 1252 or UTF-16) is read as what
  it is, so curly apostrophes arrive whole.
- **Tone:** nothing here is a task. No due dates, no boxes to tick, nothing counted.

**Loading the year.** Leah's notes are her own words and this repository is public, so they are never committed. Set
`WEEKLY_NOTES` in Vercel (Production, Sensitive) to her file, as it is or as `gzip:` and the gzipped file in base64
(`.env.example` has the one line command; the whole year is about 16 KB that way), or in pieces as `WEEKLY_NOTES_1`,
`WEEKLY_NOTES_2` and so on, each holding the sheet's first row and some of its weeks. The next production deploy brings it
in (`src/lib/setup/weekly-import.ts`), once for each version of the file, and logs counts and dates only. Loading never
undoes Leah's work: a week she changed in her Desk is left exactly as it is, and a question she posted or reworded on its
own always stays hers, while the rest of that week follows the file (the two have their own marks, `edited_at` and
`question_edited_at`). (The three launch questions came with the program and are the same in
her file, so each of those weeks keeps one row and one question.) A version is told by its weeks, not its bytes, so the
same sheet is the same file however it was saved or cut into pieces. What the deploy last loaded is remembered apart from
what Leah last loaded at her Desk: the settings in Vercel stay the same from one deploy to the next, and they never put an
older file back over a newer one of hers. The session column is only checked against the calendar; the deploy log
says how many session weeks match. The status page shows how many weeks have a note, never a word of one. The preview and
the sample women carry three stand in weeks that say plainly that they are samples; Remove sample women takes them out.

## The private line (The Concierge Year and coaching)

Women in The Concierge Year, and anyone Leah coaches one on one, see **My line to Leah** in the menu (Concierge women also
see **Write to Leah** on Welcome). It opens a private thread that only she and Leah can read. Leah has **Private lines** in her menu, with a count of unread notes (also shown on
Leah's Desk), and answers each woman there. Each side gets one email per burst of notes, never one per message, and the
email never includes what was written.

## Session replays

In Leah's Desk, each month has a **Replay link**. Once that month's session has ended, the link shows on that month's tile in
the year strip and as "Watch January again" on Welcome.

## When the year ends

Nothing needs to be switched by hand.

| When | What she sees |
| --- | --- |
| Through December 31, 2027 | Everything, as today |
| January 1 to March 30, 2028 (midnight Central) | Read only: she can read everything and download, but not post or edit |
| From March 31, 2028 | A single "Your year, to keep" page: her Blueprint, her notes and the Library, ready to download |

Leah can still set any woman to Alumna to make her read only sooner. Leah's own access never changes. The dates live in
`src/lib/lifecycle.ts`.

## Going live

The site already deploys itself: the Vercel project **twbtpcommandcenter** builds every push to
`claude/owners-lounge-build-spec-i5lopq` and puts it live at **https://twbtpcommandcenter.vercel.app/lounge**
(the bare address forwards there).

**Right now it is an open preview.** Until a database is connected in Vercel, the live site runs on a small database built into
the site itself, filled with the year's program and the twenty sample women. There is no sign in: anyone with the link comes
straight into the Lounge as Jenna, and the bar at the top switches to Maria (The Becoming Year), Priya (The Concierge Year),
Kelly (a course client, who sees only her courses) or Leah (with Leah's Desk, Courses and People and invitations). Two sample
courses are there: one published for The Leadership Legacy, The Concierge Year and Kelly, and one still a draft. The preview shows the Lounge as of February 10, 2027 (set `LOUNGE_TODAY` to show another day). Anything
added there is kept only until the server restarts, and no email goes out. Nothing real ever goes into it: `ADMIN_EMAIL` is
ignored in the preview.

Connecting a database (step 1 below) and redeploying turns the preview off by itself and sign in on. `LOUNGE_DEMO=off` turns it
off without a database; `LOUNGE_DEMO=on` turns it on anywhere, for example locally with `LOUNGE_DEMO=on npm run build && LOUNGE_DEMO=on npm start`.

**Where it stands at any moment:** open **https://twbtpcommandcenter.vercel.app/lounge/api/status**. It lists what is
`[ready]`, `[needed]` or for `[later]`, in two parts: what it takes to sign in and look around, and what is left before inviting
the women. It never shows a secret or an email address.

### Today: from preview to real invitations

The short path, in order. Each step is explained further down.

Already set in Vercel (December 16): `ADMIN_EMAIL`, `TEAM_EMAIL`, `EMAIL_REPLY_TO`, `RESEND_API_KEY`, `CRON_SECRET`,
`ASSESSMENT_WEBHOOK_SECRET`, `APP_URL` and `MEMBER_LIST`. What's left:

1. **Database and files:** in Vercel, **Storage**, connect **Supabase** to this project for **Production** (step 1 below).
2. **Redeploy** (Deployments, the newest one's menu, Redeploy), then check `/lounge/api/status`. The deploy sets up the
   tables, Leah's and her team's accounts, and brings in the member list.
3. **Sign in:** "Forgot your password" at `/lounge/login`, with your own email. Leah does the same.
4. **Checkout to invitation:** the Stripe webhook and `STRIPE_WEBHOOK_SECRET` (step 4 below).
5. **Invitations,** when Leah is ready: People and invitations, **Send invitation** next to each woman.

Before that was set, the path was:

1. **Database and files:** in Vercel, **Storage**, connect **Supabase** to this project for **Production** (step 1 below).
2. **Settings, Environment Variables** (Production): `ADMIN_EMAIL` (Leah's email first) and `PREVIEW_PASS` (step 1 below).
3. **Email:** set `RESEND_API_KEY` to the same key as the landing page (Vercel project `leahlanding1`, whose domain is
   already verified in Resend). The key alone turns email on (step 3 below). Without it, **Copy join link** works instead.
4. **Redeploy** (Deployments, the newest one's menu, Redeploy), then check `/lounge/api/status`.
5. **Leah comes in:** at `/lounge/auth/pass` with her email and the preview pass, then opens `/lounge/account` (also under
   her name at the bottom of the menu, "Change my password") to choose her password. From then on she signs in at
   `/lounge/login`. Once email works, "Forgot your password" on the sign in page does the same.
6. **A course:** Courses, Start a new course, add lessons (a video link or upload, words, files), choose Who gets it, Publish.
7. **Invitations:** People and invitations, paste the list (rows straight from the member list sheet work), choose The
   Owners' Lounge or Courses, coaching or a group, Add them.
   Without email yet, use **Copy join link** next to each name and send it yourself.
8. Once email works, delete `PREVIEW_PASS`.

**Video file sizes:** Supabase's free plan takes files up to 50 MB, a few minutes of video. Longer videos are best on Vimeo or
YouTube as unlisted, pasted as a link. On Supabase Pro the limit can be raised (Storage, Settings, upload file size limit).

### 1. Look around (about ten minutes)

1. **Connect a database.** In Vercel, open the project, **Storage**, **Create Database** (or **Connect Store**), choose
   **Supabase**, and connect it to this project for **Production**. That one step gives the Lounge its database and its
   private file storage; Vercel fills in the settings itself.
2. **Say who sees everything.** In **Settings, Environment Variables**, for **Production**, add:

   | Name | Value |
   | --- | --- |
   | `ADMIN_EMAIL` | Leah's sign in email first, then anyone else who should see everything, separated by commas. A name can go before an address in angle brackets: `leah@example.com, Logan Newman <logan@example.org>` |
   | `PREVIEW_PASS` | a long password, 24 characters or more, from any password generator. It lets the people in `ADMIN_EMAIL` sign in before email is set up |
   | `TEAM_EMAIL` | optional: the people who help Leah, same format. They see the Desk but not the private lines or notes shared with Leah (see Leah's team) |

   Real email addresses go only here in Vercel, never in this repository: it is public.
3. **Redeploy.** In **Deployments**, open the menu on the newest one and choose **Redeploy**. The deploy builds the tables, loads
   the year's program, creates the private file bucket and the admin accounts. Nothing needs to be run by hand.
4. **Check** the status page. When it says "Ready to look around", go to **https://twbtpcommandcenter.vercel.app/lounge/auth/pass**
   and sign in with your email and the preview pass.
5. **See it lived in.** In **Leah's Desk**, choose **Add sample women**: twenty sample women with posts, Wall photos, Book Club,
   Buddies and Blueprints, so every room looks the way it will. They have @example.com addresses, which never get email.
   **Remove the sample women** takes all of it out again, and the Desk offers it until you do.

Every production deploy repeats step 3 safely: it only adds what is new, never loads sample women by itself, and never
overwrites anything Leah has edited. If that step fails, the deploy stops and the live site stays as it was.

The Library's PDFs come in by themselves. Copies of Leah's PDFs from the Drive folder are kept in a private Vercel Blob
store, `lounge-library`, connected to this project (so `BLOB_READ_WRITE_TOKEN` is set), each at `library/<slug>.pdf`. On
the first production deploy with Supabase connected, the seed copies each one into the Lounge's file storage and attaches it
to its Library item. It only fills an item that has no file: a PDF Leah uploads herself is never replaced. If the copies
can't be read, the deploy goes on and the status page lists what is still missing. Leah can always add or replace a PDF in
**Leah's Desk, Add to the Library** (or attach a file to an item that is already there). To load them from a computer instead:
`DATABASE_URL=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run db:seed -- --library-dir=./library-files`
(`./library-files` holds the PDFs from the Drive folder, named as they are there; the folder is ignored by git).

The app talks to the database only from the server, over an encrypted connection. Row level security is not used, so the
browser must never get a Supabase key; none is sent.

**Everyone in `ADMIN_EMAIL` sees everything,** including the private lines, which the privacy page promises only Leah reads.
Before real women join, move anyone who helps but isn't Leah from `ADMIN_EMAIL` to `TEAM_EMAIL` and redeploy: the deploy
turns them into team. To take someone off entirely, use **Take off the team** in People and invitations.

### 2. Before inviting the women

1. **Email** (step 3 below). Then delete `PREVIEW_PASS` in Vercel; everyone signs in with their email and password from then on.
2. **Weekly emails:** add `CRON_SECRET` (any long random string). Vercel then runs `/lounge/api/cron/hourly` every hour
   (hourly crons need Vercel Pro). The job sends the Friday summary at 6 a.m. in each woman's own time zone, the session
   reminder from 9 a.m. the day before, and reply alerts at most once an hour. Each email has a dedupe key, so a rerun never
   sends twice. To run a job by hand:
   `curl -H "Authorization: Bearer $CRON_SECRET" https://twbtpcommandcenter.vercel.app/lounge/api/cron/friday-summary`
3. **Remove the sample women** in Leah's Desk.
4. **Her own address.** The landing page (repository `leahlanding1`) serves the Lounge at
   `www.thewomanbehindthepractice.com/lounge` with these two rewrites in its `vercel.json`. Set
   `APP_URL=https://www.thewomanbehindthepractice.com` here so links in emails use it, and redeploy. Forms sent from that
   address are accepted (`serverActions.allowedOrigins` in `next.config.ts`). The landing page's `vercel.json`:
   ```json
   "rewrites": [
     { "source": "/lounge", "destination": "https://twbtpcommandcenter.vercel.app/lounge" },
     { "source": "/lounge/:path*", "destination": "https://twbtpcommandcenter.vercel.app/lounge/:path*" }
   ]
   ```
   Links between the two sites are plain `<a>` links.

Prefer to set things up by hand instead of the Storage tab? Create a Supabase project, and set `DATABASE_URL` (Connect,
Transaction pooler, with your password filled in), `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (Project Settings, API).
Leave out `APP_SECRET` and `STORAGE_PROVIDER` and they follow from those. If a prefix was typed when connecting in the
Storage tab (`STORAGE_POSTGRES_URL`, `STORAGE_SUPABASE_URL` and so on), the Lounge finds those names too.

On the live site, email is never printed to the logs: until Resend is set up, emails are simply not sent.

### 3. Email (Resend)

`thewomanbehindthepractice.com` is already verified in Resend: the landing page sends the assessment emails from it.

1. Set `RESEND_API_KEY` to the landing page's key (or a new one from the same Resend account). That alone turns email on;
   `EMAIL_PROVIDER=resend` is optional, and `EMAIL_PROVIDER=console` keeps email off even with a key.
2. Optional: `EMAIL_FROM` (default `Leah Roling <leah@thewomanbehindthepractice.com>`) and `EMAIL_REPLY_TO`, Leah's inbox.

### 4. Enrollment (Stripe) to invitation

The landing page sells through Stripe Payment Links. Its Explore Enrollment button adds `client_reference_id` to the link
(`concierge_6`, `becoming_full`: the level, then the plan), Stripe copies it onto the checkout, and the webhook reads it.
`metadata.level` and `metadata.payment_plan` on a checkout work too, and win when both are there.

In Leah's Stripe account, **Developers, Webhooks, Add endpoint**: `https://twbtpcommandcenter.vercel.app/lounge/api/webhooks/stripe`,
events `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Put its signing secret in
`STRIPE_WEBHOOK_SECRET` and redeploy. While the Lounge is still the open preview, the webhook answers 503 and Stripe keeps
retrying for three days, so a checkout made before the database is connected still arrives.
A paid checkout creates her member record and sends her invitation once, even if Stripe sends the event again. If a checkout
has no level, she is added as The Becoming Year and the log says so; Leah can change it in Leah's Desk. Leah can also add
anyone by hand in Leah's Desk.

If the landing page uses another checkout, the same flow is a few lines: call `createMember` then `sendInvitation`
(`src/lib/data/members.ts`).

### 5. Capacity Assessment results

The landing page's `/api/assessment` already sends each new result here once `ASSESSMENT_WEBHOOK_SECRET` holds the same value
in both Vercel projects (`twbtpcommandcenter` and `leahlanding1`). Its `/api/status` shows `"lounge": true` when it's on.
While the Lounge is still the open preview, it refuses results (nothing real goes into the preview), and the landing page
carries on as before. The request:

```
POST https://thewomanbehindthepractice.com/lounge/api/assessment
Authorization: Bearer <ASSESSMENT_WEBHOOK_SECRET>
Content-Type: application/json

{ "email": "she@example.com", "taken_at": "2026-12-04T15:00:00Z",
  "scores": { "energy": 12, "emotional": 16, "decision": 20, "leadership": 9, "relationship": 14 },
  "answers": [ ... ], "reflection": "..." }
```

Scores attach to her by email, now or later when she enrolls. Sending the same result twice stores it once. This is also the
moment to fix the assessment's results email that failed to send earlier (that code lives with the landing page).

### 6. Before invitations go out

- [ ] Leah has chosen her password (My Account) and signs in at `/lounge/login`.
- [ ] Set the recurring Zoom link in Leah's Desk (Set session dates and links).
- [ ] Load the Library PDFs (step 1) and look through the Library as a Becoming Year member and as a Leadership Legacy member.
- [ ] Upload each woman's Blueprint from Leah's Desk as it is ready.
- [ ] Upload Leah's own Blueprint the same way (choose "Me" at the top of the list). It shows on her My Blueprint page
      and sends no email. To show it to the women too, use Rooms, Share with several women, Everyone in the Lounge.
- [ ] Subscribe to your own calendar feed in Google, Apple and Outlook and check all twelve sessions.
- [ ] Run one real test checkout end to end, then refund it.
- [ ] Leah reads and approves the privacy page (`/lounge/privacy`).

## Privacy rules built in

- Every response carries `X-Robots-Tag: noindex`, and every page except sign in and privacy asks her to sign in.
- Blueprints and photos are in private storage and open only through signed links that expire.
- Anonymous posts are masked on the server before anything reaches the browser, including the page data. The author sees
  "You, without your name"; others see "A friend at the Table", and her replies and reactions in her own thread show as "the author".
  `LEAH_SEES_ANONYMOUS_NAMES` in `src/lib/community.ts` lets Leah see the name (the spec's suggested answer).
- "Hardest part" answers appear only when marked anonymous, only once there are at least three, never beside a name.
- Her level, scores, Blueprint, private notes and email address are never shown to other women.
- Leah's view of a woman's year leaves out every note she has not shared, and counts posts without her name only where
  `LEAH_SEES_ANONYMOUS_NAMES` is on. The browser tests check a kept note never reaches Leah's page.
- Hold in My Heart never appears in email beyond "New post in Hold in My Heart".
- Leah's team (`TEAM_EMAIL`) never gets a private line, a shared note or an anonymous name: the server checks `isLeah` before
  each, and the browser tests check the team's Desk.
- Group posts are in their own tables and every group page checks she is in the group; the browser tests check a woman
  outside a group gets "not found" and that nothing from it reaches the Table or Welcome.
- Photo uploads are resized to 2000px, turned upright, and stripped of location and camera details. 10 MB limit.

## House copy rules

No dashes or hyphens in anything a woman reads (Pier Sixty-Six and The Go-Giver aside), no "AI", nothing that scolds
("overdue", "incomplete", "you missed"). The browser tests check every room for these.

## Open questions (spec section 16)

What is built today, and what each answer would change:

| Question | Built as | If decided otherwise |
| --- | --- | --- |
| Where the join link lives | One recurring link in Leah's Desk, with an optional link per month | Nothing to change |
| Recorded sessions | A replay link per month in Leah's Desk, shown on the year strip and Welcome once the session ends | Add a "Replays" group to the Library |
| Who sees the name on an anonymous post | Leah only | Set `LEAH_SEES_ANONYMOUS_NAMES = false` |
| Access after the year | Automatic: read only for 90 days from January 1, 2028, then download only. Leah can also set Alumna by hand | Change `READ_ONLY_DAYS` in `src/lib/lifecycle.ts` |
| Photo size | 10 MB, resized to 2000px | One constant in `src/lib/images.ts` |
| Concierge Access | A private line: a thread only she and Leah can read, with a gentle email to the other side | Nothing to change |
| Monthly cost | See below | |

Rough monthly cost at 21 members (check current prices before signing up): Vercel Pro about $20 (hourly crons need it),
Supabase Pro about $25 (daily backups; the free tier pauses idle projects), Resend free tier (3,000 emails a month is plenty),
Stripe per transaction only. About $45 a month.
