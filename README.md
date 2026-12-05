# Patch Check

Patch Check turns a UI bug recording into a proposed fix, verifies it in Chromium, and exports a Playwright regression test a developer can rerun.

**Excalidraw case · 0/9 → 9/9 reachable points.** At 1280 × 720, the hex picker intercepts clicks on Toolbar hints. After applying the patch in a reduced local reproduction, all nine points reach the toggle, the toggle changes state, and the picker still accepts a hex color.

[Run the live demo on Cloud Run](https://patch-check-ghpejlegrq-as.a.run.app/) · [Watch the 2:38 submission demo](https://drive.google.com/file/d/1YuPUOwzQzeK_xr2mkJ0QwLCtoCDlzFbZ/view) · [Original Excalidraw issue #10863](https://github.com/excalidraw/excalidraw/issues/10863)

## Gavel review guide

Follow the working flow from **0:38 to 1:25** in the submission video, or [run it in your browser](#reproduce-the-result). The bundled recording is ready to use on the public deployment.

| Judging criterion | Video cue | Evidence to inspect |
| --- | --- | --- |
| Gemini and Google services | **0:50** for Neon, **1:57** for Cloud Run | [Gemini request and schema](src/gemini.ts) identify what to check from media and a note. Cloud Run hosts the app and browser runner. |
| Technical merit | **1:03** | [Chromium verifier](src/verifier.ts) measures 0/9 → 9/9 at the same viewport and confirms that the toggle and color input both work. |
| Execution | **0:38–1:25** | [Run the recorded workflow](#reproduce-the-result) from input to proposed fix, measured result, and test export. |
| Wow factor | **1:20** | The bug report becomes a [downloadable Playwright regression test](#run-an-exported-spec). The same spec passes the patched fixture and catches the obstruction in the broken baseline. |

## Reproduce the result

1. In **Excalidraw #10863**, switch to **Recording** and click **Propose a fix with Gemini**. Neon reads the clip and the bug note and returns the target control, obstruction, viewport, and proposed fix.
2. Review and confirm the proposal, then click **Test before and after**. Compare which of the nine points reach Toolbar hints, and check the toggle and hex input results.
3. Choose **Include missing state** to see an absent target return **Unable to verify**. Choose **Export Playwright test** to inspect the fixture patch and download the regression spec.

**Replay without a model call.** The deployed site includes a labelled sample check under **More demo options**. It runs the same Chromium verification on the supplied proposal.

| Case | Controlled conditions | Broken | Patched | Target missing |
| --- | --- | --- | --- | --- |
| Excalidraw #10863 | 1280 × 720, scrollY 0 | 0/9 clear, picker intercepts center | 9/9 clear, toggle flips, hex input updates canvas | Unable to verify |
| Mobile checkout | 390 × 844, scrollY 236 | 3/9 clear, footer intercepts center | 9/9 clear at the same scroll offset | Unable to verify |

## How the check works

```mermaid
flowchart LR
    A["Recording or screenshot + bug note"] --> B["Gemini 4 Neon<br/>Structured proposal"]
    B --> C["Zod validation<br/>Developer reviews and confirms"]
    C --> D["Playwright + Chromium<br/>Controlled fixture variants"]
    D --> E["Per-point hits, interaction proof,<br/>annotated screenshots and verdict"]
    E --> F["Download Playwright spec<br/>from a fixed template"]
```

| Layer | Technical responsibility | Source |
| --- | --- | --- |
| Gemini Developer API | Sends the media and note to `gemini-4-neon` with a case-specific response schema. Returns known control IDs, viewport and scroll state, an optional evidence timestamp, and a supported fix policy. Unclear evidence can return `unknown`. | [Model request and normalization](src/gemini.ts) |
| Proposal contract | Zod validates the fields, numeric bounds, case IDs and allowed policy tokens. The developer confirms the check before the browser runs. Fixture paths and selectors come from the case registry. | [Schemas and case registry](src/schema.ts) |
| Browser verification | Starts an isolated Chromium context for each variant, sets the viewport and scroll state, and measures the target with real hit-testing. Excalidraw also requires two successful interactions. | [Verifier](src/verifier.ts) |
| Patch and export | The Excalidraw policy offsets the picker beside Preferences by 12 px and clamps it inside the viewport. The exporter fills a fixed Playwright template with validated values and includes a baseline test for the broken state. | [Fixture](src/fixtures/excalidraw.ts) · [Exporter](src/playwrightExport.ts) |
| Google Cloud | The public Cloud Run service hosts the app and the Chromium runner. Artifact Registry stores the container image. Secret Manager supplies the server-side Gemini API key. The image installs the Chromium version matched to the lockfile. | [Dockerfile](Dockerfile) · [Server entry point](src/server.ts) |

### What makes a verdict credible

The verifier clips the target bounds to the viewport and samples a 3 × 3 grid at 20%, 50%, and 80% of each visible dimension. At each point, `document.elementFromPoint` identifies the top hit. A hit on the target or a child of the target counts as reachable. The response includes the visible target geometry, center hit, blocker, and annotated screenshot.

The Excalidraw pass also requires a click that changes the toggle's `aria-checked` to `true`, and a hex input that updates the canvas readout while the picker stays inside the viewport. A missing or unmeasurable target gets `unable_to_verify`. Chromium determines the verdict from these checks.

### Live model spot checks

On 5 December 2026, a signed-out Cloud Run replay used the bundled Excalidraw recording and the note “In Preferences at 1280 × 720, a popover covers a setting and stops clicks.” Gemini 4 Neon returned `toolbar_hints`, `hex_picker`, and `reposition_hex_picker`. The independent Chromium run returned `fail` (0/9), `pass` (9/9), and `unable_to_verify` (target absent). It also measured the toggle changing from `false` to `true` and the hex input updating the canvas to `#edf2ff`. The export endpoint produced `patch-check-excalidraw-10863.spec.ts`.

In separate submission-day spot checks, the exported spec's two tests passed against the Cloud Run deployment, and a checkout screenshot sent to the Excalidraw case returned `unknown`.

## Run from a clean checkout

Use Node.js 22 or later. Install Chromium with Playwright, then run the verification suite and start the app.

```bash
npm ci
npx playwright install chromium
npm run build
npm run verify
npm start
```

Open `http://127.0.0.1:8080`. The verification suite uses labelled sample proposals and runs both cases in real Chromium. It checks broken, patched, missing, and unknown outcomes, the Excalidraw toggle and color field, and the exported spec metadata. [Verification suite](src/scripts/verifyAll.ts)

For local live proposals, copy `.env.example` to the git-ignored `.env` and set `GEMINI_API_KEY`. Requests are server-side, with an 8 MiB media limit and a 25-second model timeout. Use the bundled media or material you have permission to share with Gemini. Recreate the bundled inputs with `npm run record-demo` after building.

### Run an exported spec

Download the spec from the deployed or local app. With the local app running, save it in the checkout and run the matching Playwright test runner.

```bash
npm install --no-save --package-lock=false "@playwright/test@$(node -p "require('playwright/package.json').version")"
npx playwright test patch-check-excalidraw-10863.spec.ts
```

The generated spec defaults to `http://127.0.0.1:8080`. Set `PATCH_CHECK_BASE_URL` to point it at a different Patch Check deployment. To use the assertion in your own project, adapt the fixture URLs, test IDs, and interaction assertions to your reproduction.

## API entry points

| Endpoint | Purpose |
| --- | --- |
| `GET /api/status` | View the configured model and available fixtures. |
| `GET /api/sample-proposal?caseId=excalidraw_10863` | Get labelled sample data for a deterministic replay. |
| `POST /api/propose` | Request a live structured proposal from Gemini. |
| `POST /api/verify` | Run explicitly confirmed checks over broken, fixed, or missing fixtures. |
| `POST /api/export-playwright` | Export a regression spec for a supported proposal. |

The hackathon build supports two same-origin reproductions and one class of failure, click interception by an overlapping UI element. The Excalidraw patch is applied to this reproduction. The nine points measure click reachability at the selected viewport and scroll state.

## Licence

Patch Check is distributed under the [MIT licence](LICENSE).
