# EduPilot — Coaching Management System (frontend)

The frontend for the "Coaching Management System" Figma Make design. Built with React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts and Lucide icons.

## Run it

```powershell
cd edupilot
npm install
npm run dev        # http://localhost:5730
npm run build      # type-check + production build into dist/
npm test           # unit tests for fees, attendance, SMS credits and undo
```

## Screens (sidebar order)

| Route | Screen |
|---|---|
| `/` | Dashboard: KPIs, income vs expense chart, students by class, recent admissions, quick actions |
| `/admission` | **New Admission** (copied from the Figma design): 4-step stepper with scroll-spy, validation, draft autosave, photo upload, BD phone formatting |
| `/students` | Student Management: filters, search, bulk select, pagination, profile and delete dialogs |
| `/fee` | Fee collection: status filters and a Collect-payment dialog (bKash, Nagad, cash, bank) |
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
  components/         MultiSelect, Ledger
  layouts/            AppLayout (sidebar + topbar), navigation config
  pages/              one file per screen; admission/ has its own schema + validation
  data/mock.ts        demo data. Replace with API calls
  lib/                i18n (EN/বাংলা), toast, formatting helpers
```

## Connecting the backend

All data comes from `src/data/mock.ts`, and every "save" is simulated with a short delay. Each one has a comment marking where the real API call goes. For example, `AdmissionPage.tsx` has a comment where `POST /api/admissions` should go.
