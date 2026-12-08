# Testing on a real Android phone

Most coaching-center owners will use EduPilot from a phone, so every release is checked on one.

## 1. Open the app on your phone (same Wi-Fi)

1. Connect the laptop and the phone to the **same Wi-Fi**.
2. On the laptop, in the `edupilot` folder, run:

   ```powershell
   npm run dev:phone
   ```

3. Vite prints two addresses. Use the **Network** one, for example `http://192.168.0.105:5730/`.
4. Type that address into Chrome on the phone.
5. If the page won't open, Windows Firewall is blocking it. Allow **Node.js** on *Private networks* when Windows asks, or add the rule once (in an admin PowerShell):

   ```powershell
   New-NetFirewallRule -DisplayName "EduPilot dev (5730)" -Direction Inbound -Protocol TCP -LocalPort 5730 -Profile Private -Action Allow
   ```

Data typed on the phone is saved in the phone's browser, not on the laptop. Until the backend exists, each device has its own data.

## 2. Phones to cover

| Type | Example | Why |
|---|---|---|
| Low-end, small screen | Walton / Symphony / Itel, ~5.5", Android 10–12, 2–3 GB RAM | Many center owners use these |
| Mid-range | Samsung A-series or Xiaomi Redmi, ~6.5" | The most common phones |
| Bangla keyboard | Gboard or Ridmik with Bangla digits turned on | Amounts and phone numbers typed in Bangla |

## 3. Checklist (about 15 minutes per phone)

Switch to **বাংলা** first; switch back to EN at the end and spot-check again.

- [ ] Menu opens and closes; the back gesture doesn't leave the app by accident.
- [ ] No page scrolls sideways (Dashboard, Students, Fee, Attendance, Income, SMS).
- [ ] Bangla text is readable, nothing cut off or overlapping, digits are Bangla (৳১,২৫০).
- [ ] **Admission**: fill the whole form; type the phone number with the Bangla keyboard (০১৭…); save; the student appears in Students and the admission fee in Income.
- [ ] **Fee**: Collect → bKash → paste a TrxID → Record. Status turns Paid; Print receipt opens.
- [ ] **Fee with a Bangla keyboard**: type the amount in Bangla digits (৫০০); the saved amount is 500.
- [ ] **Attendance**: Mark all present, change two students, Save; the dashboard shows today's attendance.
- [ ] **SMS**: send a Fee reminder; the credit balance drops by the cost shown.
- [ ] **Undo**: delete a student, tap Undo in the message; the student is back.
- [ ] Buttons are easy to tap with a thumb; nothing needs zooming in.
- [ ] Rotate to landscape and back; the layout recovers.
- [ ] Turn Wi-Fi off and on mid-task; nothing already saved is lost.

Write down the phone model, Android version and anything odd, with a screenshot.

## 4. Automated phone check

`npm run test:e2e` also runs a **phone** test on a Pixel 7-sized screen with touch: it checks for sideways scrolling and collects a fee with taps. It catches layout breaks early; it does not replace a real phone with a Bangla keyboard.
