# EduPilot — Coaching Management System (frontend)

The frontend for the "Coaching Management System" Figma Make design. Built with React 19, TypeScript, Vite, Tailwind CSS v4, React Router and Lucide icons. Charts are hand-written SVG. The whole interface is available in English and বাংলা.

## Run it

```powershell
cd edupilot
npm install
npm run dev        # http://localhost:5730
npm run build      # type-check + production build into dist/
npm test           # unit tests for fees, attendance, SMS credits and undo
npm run test:e2e   # browser tests on a production build: admission, fees (partial, advance), SMS, attendance, exams, notices, undo, Bangla, phone
npm run dev:phone  # open it on a phone on the same Wi-Fi (see docs/PHONE-TESTING.md)
```

The first `npm run test:e2e` on a new machine needs a browser: locally it uses the installed Microsoft Edge. On CI, GitHub Actions installs Chromium itself (`.github/workflows/ci.yml` runs type-check, unit tests, build and the browser tests on every push).

## Bangla (বাংলা)

- Every visible string goes through `tr('English text', { placeholders })` from `src/lib/locale.ts`. The Bangla text lives in `src/lib/bn.ts`, keyed by the English.
- Numbers, money and dates switch to Bangla digits and month names automatically. Amount and phone fields accept Bangla digits typed on a Bangla keyboard.
- Data people type (student names, exam titles, notices) stays as they typed it. Built-in demo values (branch, role, SMS templates) and saved SMS history show in the reader's language (`trData`, `src/lib/campaigns.ts`).
- Printed receipts, due lists, result sheets and invoices print in the language the admin is using. CSV exports stay English so spreadsheets keep stable column names.
- In development and the e2e build, any text shown that has no Bangla is listed in `window.__i18nMissing`, in either language. Every browser test fails if it saw such text, so new popups and messages can't ship untranslated.

## If a screen crashes

Each page is wrapped in an error boundary (`src/components/ErrorBoundary.tsx`). A crash shows a friendly message, keeps the sidebar working and says the data is safe. After a new deploy, a stale open tab gets a "new version, reload" message instead. Visit `/__crash` in development to see it.

## Screens (sidebar order)

| Route | Screen |
|---|---|
| `/` | Dashboard: KPIs, income vs expense chart, students by class, recent admissions, quick actions |
| `/admission` | **New Admission** (copied from the Figma design): 4-step stepper with scroll-spy, validation, draft autosave, photo upload, BD phone formatting |
| `/students` | Student Management: filters, search, bulk select, pagination, profile and delete dialogs |
| `/fee` | Fee collection: status filters and a Collect-payment dialog (bKash, Nagad, cash, bank). Paying more than is due carries the extra into the next months as an advance |
| `/exams` | Create Exam form and exam schedule |
| `/attendance` | Daily roll call (Present, Late, Absent), plus SMS to guardians of absent students |
| `/income`, `/expense` | Shared ledger: chart, category breakdown, transactions, add entry |
| `/sms` | Bulk SMS composer with GSM and Unicode (Bangla) part counting and a cost estimate |
| `/sms-buy` | SMS credit packages and checkout |
| `/notice` | Notice board: priority, pin, publish (with optional SMS) |
| `/live-class` | Live class controller: live session, schedule, start and end |
| `/live-record` | Recording library: storage usage, publish and hide |
| `/subscription` | Plan usage, plans (monthly or annual) and billing history |

## Structure

```
src/
  components/ui/      design-system primitives (Button, Field, Select, Card, Modal, Badge…)
  components/         MultiSelect, Ledger, charts, ErrorBoundary
  layouts/            AppLayout (sidebar + topbar), navigation config
  pages/              one file per screen; admission/ has its own schema + validation
  data/constants.ts   classes, subjects, plans, SMS packages
  store/              localStorage store, actions, selectors and demo seed. Swap for API calls
  lib/                i18n (locale.ts + bn.ts), toast, dates, formatting helpers
e2e/                  Playwright browser tests
docs/                 phone-testing guide
```

## Connecting the backend

All data lives in one store (`src/store/store.ts`) saved to the browser's localStorage, starting from demo data in `src/store/seed.ts`. Pages only call the functions in `src/store/actions.ts`, so connecting the backend means changing those functions to call the API; the screens stay as they are.
