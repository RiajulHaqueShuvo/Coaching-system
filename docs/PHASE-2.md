# Phase 2: real accounts and a shared database

**Goal:** many coaching centers use EduPilot from any device. Each center's data is private,
staff sign in with their own accounts, and what they can see depends on their role.

**Platform:** Supabase (Postgres + sign-in), Singapore region. Free tier while testing,
then the Pro plan (about $25/month) once real centers use it.

## Status

| Step | State |
|---|---|
| 1. Database design: tables, security rules, money functions | ✅ Done: `supabase/migrations/` |
| 2. Tests proving the rules | ✅ Done: 50 tests in `supabase/tests/`, run with `npm test` |
| 3. Supabase project (needs you, see below) | ⏳ Waiting |
| 4. Sign-up, sign-in and staff invite screens | ✅ Done: `src/pages/auth/`, staff in Settings; tested against a simulated Supabase (`e2e/cloud.spec.ts`) |
| 5. Switch the app from browser storage to the database | Next |
| 6. Import a center's existing backup file | Next |
| 7. Put the app online (Vercel or Netlify) | Next |

## Who can do what

| | Owner | Admin | Accountant | Teacher |
|---|:-:|:-:|:-:|:-:|
| See students | ✅ | ✅ | ✅ | ✅ |
| Admit and edit students | ✅ | ✅ | ✅ | — |
| Collect fees, income and expenses | ✅ | ✅ | ✅ | — |
| **See any money** | ✅ | ✅ | ✅ | **—** |
| **See student fees and guardian phone numbers** | ✅ | ✅ | ✅ | **—** |
| Send SMS | ✅ | ✅ | ✅ | —¹ |
| Attendance, exams, marks, notices, live classes | ✅ | ✅ | — | ✅ |
| Edit center profile | ✅ | ✅ | — | — |
| Invite and remove staff, see billing and the audit trail | ✅ | — | — | — |

¹ The database allows teachers to send SMS (for example "class cancelled today"), but the app's SMS page
also shows fee dues and SMS credit history, so for now it stays closed to teachers. A teacher-only
SMS screen can be added later without a database change.

Teachers can send SMS (for example the absent alert). They can't see the SMS history or the
balance, because those are money, and the guardian's number never reaches them: the database
looks it up itself when sending.

Fees and guardian phone numbers are kept in a separate table (`student_private`) that only
owner, admin and accountant can read. The rest of the student profile is visible to teachers,
for attendance and marks. The admission fee can't be changed after admission, because it was
already charged.

## How the data is protected

- **Every row belongs to a center.** The database itself checks that you belong to that
  center before showing or changing anything. This holds even if someone skips the app and
  calls the server directly. The tests try exactly that.
- **Money can't be faked from the app.**
  - Fee collection, admission, SMS sending and voiding go through database functions. Each
    one checks the role, validates the input and saves everything in one step.
  - SMS credits are counted by the database, using the same rules as the app, and taken only
    if the balance covers them.
  - Plan, billing and SMS balance can't be edited from the app at all.
- **Payments are never deleted.**
  - "Delete" in the app becomes *void*: the payment stays on record with who voided it and
    why, and it can be restored.
  - Every change to students, payments and staff is written to an audit log the owner can read.
- **bKash/Nagad payments need their TrxID**, and the same TrxID can't be recorded twice in one center.
- **Plan limits are enforced:** Basic allows 200 active students and Pro 1,500. Premium has no limit.
- **Plans expire.**
  - A new center gets a 14-day free trial, and one person can have only one center on trial at a time.
  - When the paid period ends, there are 7 days of grace. After that the center can still see
    and export everything, but can't add or change anything until it pays.
- **Dates are Bangladesh dates.** The server runs on UTC, so "today" is worked out in Dhaka
  time. A fee collected at 1 AM is dated that day, not the day before.
- **"Received by" can't be faked.** The name on a payment comes from the signed-in account, as
  that person is named at that center.
- **Files follow the same rules.** Student photos and class recordings are private, stored in
  each center's own folder. Only the right roles can upload, and nothing can be uploaded after the plan expires.

## Working with bad internet

The Phase 1 app worked offline because everything lived on the device. Once data lives on a
server, a dropped connection must never lose a payment or record it twice. The design:

1. **The device keeps a copy.** The app reads from its local copy, so screens open instantly and
   still work offline. It refreshes from the server whenever it's online.
2. **Changes go into an outbox first.** Collecting a fee, admitting a student or marking
   attendance is saved on the device straight away, with an ID the app creates. Then it's sent
   to the server, and retried until the server confirms.
3. **Retries are safe.** The server recognises the ID. A fee, admission or SMS sent twice
   because of a retry is saved (and charged) only once. ✅ Built and tested in the database.
4. **Unsent work is visible.** Anything not yet confirmed shows a "waiting to sync" mark. A
   receipt printed offline says so too.
5. **If the server refuses a change**, for example a TrxID that someone else already recorded,
   the outbox stops and shows that item to the user, rather than silently dropping it.

Steps 1, 2, 4 and 5 are built in the app during step 5 of this phase.

## What I need from you (step 3)

1. Create a free account at supabase.com.
2. Create a project named `edupilot` in the **Singapore** region, and save the database password
   in a password manager.
3. Send me the project's **URL** and its **anon public key** (Settings → API).

   These two are safe to share: they're built into the app anyway, and the security rules
   above are what protect the data. **Never send the `service_role` key or the database password.**
4. In **Authentication → URL Configuration**, set the Site URL to the address the app will live at,
   and add `http://localhost:5730/**` and `https://<that address>/**` to the Redirect URLs.
   Confirmation and password-reset emails only link back to addresses on this list.
5. Leave **Confirm email** on (Authentication → Sign In / Providers → Email). The sign-up screen
   is built for it: it asks people to check their email before signing in.

With the URL and key, the app switches to accounts by itself: put them in a file named `.env.local`
(see `.env.example`). Without them it stays the single-device app from Phase 1.

## Decisions to revisit

- Two people spending SMS credits at the very same moment is handled by a single database
  update that only succeeds if the balance covers it. That's the standard safe pattern, but the
  in-memory test database can't run two people at once, so it's checked on real Supabase only.
- Trial length (14 days), grace period (7 days) and plan limits are easy to change. They're
  starting guesses.
- SMS messages are queued in the database. Actually delivering them through an SMS gateway,
  and taking payment for plans and SMS packs (bKash/SSLCommerz), is Phase 3.
- Guardian logins are deferred, as agreed.
