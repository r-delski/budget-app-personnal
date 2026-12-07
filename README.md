# Budget Ko

A simple budget app for salary per cutoff (15th and end of month), 13th month pay, and a debt payoff plan.

- Works on phone and desktop, and installs like an app (PWA).
- **Your data stays on your device** (localStorage). No server, no account.
- Works offline after the first visit.

## How to use

1. **Settings**: enter your salary per cutoff and recurring expenses.
2. **Debts**: add each debt (monthly payment, payments left, due day, cutoff to pay it on).
3. **13th**: enter your 13th month pay and its budget.
4. **Home / Cutoffs**: tick a debt once it is paid.
5. **Settings → Export**: back up now and then. Use **Import** to restore.

## Install on your phone

- **Android (Chrome):** open the link → ⋮ → *Install app* or *Add to Home screen*.
- **iPhone (Safari):** open the link → Share → *Add to Home Screen*.

## Run locally

```powershell
py -m http.server 8765
```

Then open http://127.0.0.1:8765/

## Shipping an update

Bump `VERSION` in `sw.js` (e.g. `budget-ko-v4`) **and** the `?v=` numbers in `index.html` and `sw.js` together, so browsers and installed apps never mix old and new files.
