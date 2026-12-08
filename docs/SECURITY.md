# Security checklist

Where EduPilot stands on each point, and what proves it. ✅ done · ⏳ comes with a later step.

| # | Check | Status | How |
|---|---|---|---|
| 1 | Row-level security | ✅ | On for every table. A test fails if any table in `public` lacks it. |
| 2 | Auth on every API route | ✅ | Signed-out visitors can reach no table or function. Supabase opens *new* tables to everyone by default; the migration turns that off, and a test creates a table to prove it starts closed. |
| 3 | Never trust the frontend | ✅ | SMS credits, "received by", dates, TrxID rules and plan limits are decided by the database. |
| 4 | Rate limiting | ✅ / ⏳ | Invitations: 20 a day per center. Center sign-ups: one trial at a time. Sign-in and sign-up limits: Supabase Auth settings, set with step 4 (sign-in screens). |
| 5 | Sanitize user input | ✅ | Every free-text field has a length limit and phone/TrxID formats are checked, all in the database. Printed documents escape every value. CSV export neutralizes Excel formulas (`=`, `+`, `-`, `@`). |
| 6 | Parameterized queries | ✅ | No SQL is ever built from text; the app uses Supabase's client, which sends values separately. |
| 7 | Lock down CORS | ✅ n/a | EduPilot has no server of its own. Supabase's API accepts any website by design; the login token plus row-level security is the protection. |
| 8 | HTTPS everywhere | ✅ / ⏳ | Supabase is HTTPS-only. HSTS header is ready in the hosting config and takes effect at deploy (step 7). |
| 9 | Stop IDOR bugs | ✅ | Tests ask for other centers' records by ID, including through retries and file paths, and get nothing. |
| 10 | Debug mode off in prod | ✅ | Test hooks exist only in dev and e2e builds; no source maps, no console logging. Never put Supabase's `service_role` key in the app. |
| 11 | CAPTCHA on public forms | ⏳ | Turn on Supabase Auth CAPTCHA (Cloudflare Turnstile, free) with the sign-up screen (step 4), and allow `challenges.cloudflare.com` in the security policy then. |
| 12 | Log admin actions | ✅ | Audit log (owner-only) for students, fees and guardian phones, payments, staff, invitations (without their token), exam marks, and center settings and billing. |
| 13 | Private storage buckets | ✅ | Both buckets private, one folder per center, role rules, tested. |
| 14 | Hide admin pages properly | ⏳ / ✅ | The server already refuses what a role can't do. Hiding those pages in the app comes with sign-in (step 4). |
| 15 | Update vulnerable packages | ✅ | `npm audit`: 0 known issues. Dependabot opens weekly update pull requests, each tested by CI. |
| 16 | Check file upload types | ✅ | The app accepts JPG/PNG up to 2 MB and re-saves photos as fresh JPEGs. The storage server refuses other types and sizes too (photos 2 MB; videos MP4/WebM/MOV up to 1 GB). |
| 17 | Security review | ✅ | This review. Run `/security-review` on each change before merging. |
| 18 | Security headers | ✅ | `security-headers.ts` → `vercel.json` and `public/_headers` (a test keeps them identical). Every browser test runs under the same headers and fails if the policy blocks anything. |
| 19 | Verify webhook signatures | ⏳ | Phase 3: bKash/SSLCommerz payment callbacks and SMS delivery reports must verify the signature **and** re-check the payment with the gateway before adding credits or extending a plan. |

## Rules for future changes

- A new table needs, in its migration: `enable row level security`, policies, and explicit
  grants. Without them it stays closed (and the tests fail if RLS is missing).
- Money, credits and anything billing-related change only inside database functions.
- New outside services (fonts, CAPTCHA, analytics) must be added to the security policy in
  `security-headers.ts`, or the browser tests fail.
