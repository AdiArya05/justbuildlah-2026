# Patch Check

Patch Check turns a short mobile UI bug recording (or screenshot + short bug note) into a confirmed, repeatable real-browser regression check.

## What Is Included
- **Same-origin mobile checkout fixtures** (`/fixtures/checkout/broken`, `/fixtures/checkout/fixed`, `/fixtures/checkout/missing`):
  - `broken`: sticky bottom footer covers ~74% of the `Book` button (including center) at `390×844`, `scrollY=236`.
  - `fixed`: `Book` button stays completely unobstructed (`9/9` clear points, accounting for descendants) at the exact same `390×844` viewport and `scrollY=236`.
  - `missing`: missing `Book` CTA state returns `unable_to_verify`.
- **Purpose-made bug recording & fallback screenshot**:
  - `public/demo/broken-checkout-bug.webm` (holds the broken obstruction visibly for >2.5s)
  - `public/demo/broken-checkout-bug.png` (same state fallback)
- **Server-side Gemini Developer API route** (`POST /api/propose`):
  - Reads `GEMINI_API_KEY` strictly server-side (never exposed to browser or logged), defaults model to `gemini-4-neon` (override via `GEMINI_MODEL`).
  - Enforces 8 MB media limit, 25s timeout, strict allowlisted JSON schema, zero raw payload logging, and explicit `unknown` when evidence is missing.
  - Sample proposals are strictly separated and prominently labelled `SAMPLE DATA`.
- **Independent real-browser hit-testing verifier** (`POST /api/verify`):
  - Runs headless Chromium `document.elementFromPoint` across a 3×3 grid of visible target points, accounting for target descendants (`target.contains(topEl)`), completely independent of Gemini's proposal text.
- **Fixed-template Playwright test export** (`POST /api/export-playwright`):
  - Deterministic template interpolating only validated allowlist constants (no model-generated executable code).
- **Cloud Run `Dockerfile`**:
  - Listens on `0.0.0.0:${PORT:-8080}` with Chromium preinstalled and secrets excluded via `.dockerignore`.

## Local Setup & Commands

```bash
npm install
npm run build
npm run verify      # Runs real Chromium checks on broken (fail), fixed (pass), missing (unable_to_verify)
npm start           # Starts web UI at http://127.0.0.1:8080
```

To regenerate the purpose-made demo recording and screenshot:
```bash
npm run record-demo
```

## Secure Local Gemini Configuration (Optional for Live Proposal)

Never commit `.env` or API keys. Configure locally in the git-ignored `.env` file:
```bash
printf 'GEMINI_API_KEY=<your-assigned-event-key>\nGEMINI_MODEL=gemini-4-neon\n' > .env
chmod 600 .env
```

## Licence
TBD pending the approved hackathon licence list.
