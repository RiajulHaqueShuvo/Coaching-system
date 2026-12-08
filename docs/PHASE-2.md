# Phase 2: real accounts and a shared database

**Goal:** many coaching centers use EduPilot from any device. Each center's data is private,
staff sign in with their own accounts, and what they can see depends on their role.

**Platform:** Supabase (Postgres + sign-in), Singapore region. Free tier while testing,
then the Pro plan (about $25/month) once real centers use it.

## Status

| Step | State |
|---|---|
| 1. Database design: tables, security rules, money functions | ✅ Done: `supabase/migrations/` |
| 2. Tests proving the rules | ✅ Done: 22 tests in `supabase/tests/`, run with `npm test` |
| 3. Supabase project (needs you, see below) | ⏳ Waiting |
| 4. Sign-up, sign-in and staff invite screens | Next |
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
| Send SMS | ✅ | ✅ | ✅ | ✅ |
| Attendance, exams, marks, notices, live classes | ✅ | ✅ | — | ✅ |
| Edit center profile | ✅ | ✅ | — | — |
| Invite and remove staff, see billing and the audit trail | ✅ | — | — | — |

Teachers can send SMS (for example the absent alert). They can't see the SMS history or the
balance, because those are money.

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

## What I need from you (step 3)

1. Create a free account at supabase.com.
2. Create a project named `edupilot` in the **Singapore** region, and save the database password
   in a password manager.
3. Send me the project's **URL** and its **anon public key** (Settings → API).

   These two are safe to share: they're built into the app anyway, and the security rules
   above are what protect the data. **Never send the `service_role` key or the database password.**

## Decisions to revisit

- Teachers can see each student's monthly fee on the student profile. If that should be hidden
  too, the profile needs a teacher view without fee fields.
- SMS messages are queued in the database. Actually delivering them through an SMS gateway,
  and taking payment for plans and SMS packs (bKash/SSLCommerz), is Phase 3.
- Guardian logins are deferred, as agreed.
