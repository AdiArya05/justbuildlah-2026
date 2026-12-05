import express from "express";
import fs from "fs";
import path from "path";
import { renderCheckoutFixtureHtml } from "./fixtures/checkout";
import { renderExcalidrawFixtureHtml } from "./fixtures/excalidraw";
import {
  getGeminiRuntimeStatus,
  MAX_MEDIA_BYTES,
  proposeCheckWithGemini,
} from "./gemini";
import { generatePlaywrightTest } from "./playwrightExport";
import {
  CASE_IDS,
  CASES,
  CaseId,
  FIXTURE_VARIANTS,
  FixtureVariant,
  ProposedCheckSchema,
  ProposeRequestSchema,
  resolveProposalCaseId,
  RunVerificationRequestSchema,
  SAMPLE_PROPOSAL_DEMO,
  SAMPLE_PROPOSAL_EXCALIDRAW,
  SAMPLE_PROPOSAL_UNKNOWN,
} from "./schema";
import { verifyFixtureVariant } from "./verifier";

const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

function resolveDemoPaths(caseId: CaseId) {
  const def = CASES[caseId];
  return {
    videoPath: path.join(PUBLIC_DIR, def.demoVideoPath.replace(/^\//, "")),
    screenshotPath: path.join(PUBLIC_DIR, def.demoScreenshotPath.replace(/^\//, "")),
  };
}

export function createApp(getLoopbackBaseUrl: () => string): express.Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "12mb" }));
  app.use(express.static(PUBLIC_DIR));

  app.get("/healthz", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/status", (_req, res) => {
    const gemini = getGeminiRuntimeStatus();
    const checkoutMedia = resolveDemoPaths("mobile_checkout");
    const excalidrawMedia = resolveDemoPaths("excalidraw_10863");

    res.json({
      ...gemini,
      primaryCaseId: "excalidraw_10863",
      cases: Object.values(CASES).map((c) => {
        const media = resolveDemoPaths(c.id);
        return {
          ...c,
          demoVideoAvailable: fs.existsSync(media.videoPath),
          demoScreenshotAvailable: fs.existsSync(media.screenshotPath),
        };
      }),
      // Backwards-compatible top-level flags for existing callers
      demoVideoAvailable: fs.existsSync(checkoutMedia.videoPath),
      demoScreenshotAvailable: fs.existsSync(checkoutMedia.screenshotPath),
      excalidrawVideoAvailable: fs.existsSync(excalidrawMedia.videoPath),
      excalidrawScreenshotAvailable: fs.existsSync(excalidrawMedia.screenshotPath),
      supportedChecks: ["target_not_obscured"],
      knownControls: ["toolbar_hints", "hex_picker", "book_button", "sticky_footer"],
      fixtures: [
        ...FIXTURE_VARIANTS.map((v) => `/fixtures/excalidraw/${v}`),
        ...FIXTURE_VARIANTS.map((v) => `/fixtures/checkout/${v}`),
      ],
    });
  });

  // Primary case: self-contained reduced reproduction of Excalidraw #10863.
  app.get("/fixtures/excalidraw/:variant", (req, res) => {
    const rawVariant = req.params.variant;
    if (!FIXTURE_VARIANTS.includes(rawVariant as FixtureVariant)) {
      res.status(404).type("text/plain").send("Unknown fixture variant.");
      return;
    }
    const html = renderExcalidrawFixtureHtml(rawVariant as FixtureVariant);
    res.setHeader("Cache-Control", "no-store");
    res.type("text/html; charset=utf-8").send(html);
  });

  // Secondary case (retained intact): same-origin purpose-made mobile checkout fixtures.
  app.get("/fixtures/checkout/:variant", (req, res) => {
    const rawVariant = req.params.variant;
    if (!FIXTURE_VARIANTS.includes(rawVariant as FixtureVariant)) {
      res.status(404).type("text/plain").send("Unknown fixture variant.");
      return;
    }
    const html = renderCheckoutFixtureHtml(rawVariant as FixtureVariant);
    res.setHeader("Cache-Control", "no-store");
    res.type("text/html; charset=utf-8").send(html);
  });

  // Explicitly labelled SAMPLE DATA endpoint — defaults to mobile_checkout when caseId is omitted for backwards compatibility.
  app.get("/api/sample-proposal", (req, res) => {
    const mode = req.query.mode === "unknown" ? "unknown" : "demo";
    const rawCase = typeof req.query.caseId === "string" ? req.query.caseId : "mobile_checkout";
    const caseId: CaseId = CASE_IDS.includes(rawCase as CaseId)
      ? (rawCase as CaseId)
      : "mobile_checkout";

    const proposal =
      mode === "unknown"
        ? { ...SAMPLE_PROPOSAL_UNKNOWN, caseId }
        : caseId === "mobile_checkout"
          ? SAMPLE_PROPOSAL_DEMO
          : SAMPLE_PROPOSAL_EXCALIDRAW;

    res.json({
      source: "sample_demo",
      isSampleData: true,
      sampleWarning:
        "SAMPLE DATA — Local demonstration check, NOT a live Gemini API response.",
      proposal,
    });
  });

  // Live server-side Gemini Developer API proposal endpoint.
  // Backwards compatibility: requests without caseId default to mobile_checkout (including empty bugNote).
  app.post("/api/propose", async (req, res) => {
    const parsed = ProposeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        apiStatus: "error",
        source: "none",
        error: "Invalid proposal request payload or unsupported media type.",
      });
      return;
    }

    const { caseId, mediaSource, mimeType, mediaBase64, bugNote } = parsed.data;
    const { videoPath, screenshotPath } = resolveDemoPaths(caseId);
    let mediaBuffer: Buffer;
    let resolvedMimeType: "video/webm" | "video/mp4" | "image/png" | "image/jpeg" | "image/webp";

    try {
      if (mediaSource === "demo_video") {
        if (!fs.existsSync(videoPath)) {
          res.status(404).json({
            ok: false,
            apiStatus: "error",
            source: "none",
            error: `Demo video file for "${caseId}" is not generated yet. Run npm run record-demo or use screenshot mode.`,
          });
          return;
        }
        mediaBuffer = fs.readFileSync(videoPath);
        resolvedMimeType = "video/webm";
      } else if (mediaSource === "demo_screenshot") {
        if (!fs.existsSync(screenshotPath)) {
          res.status(404).json({
            ok: false,
            apiStatus: "error",
            source: "none",
            error: `Demo screenshot file for "${caseId}" is not generated yet. Run npm run record-demo.`,
          });
          return;
        }
        mediaBuffer = fs.readFileSync(screenshotPath);
        resolvedMimeType = "image/png";
      } else {
        if (!mediaBase64 || !mimeType) {
          res.status(400).json({
            ok: false,
            apiStatus: "error",
            source: "none",
            error: "Uploaded media requires both mediaBase64 and a supported mimeType.",
          });
          return;
        }
        const cleaned = mediaBase64.replace(/^data:[^;]+;base64,/, "");
        mediaBuffer = Buffer.from(cleaned, "base64");
        resolvedMimeType = mimeType;
      }
    } catch {
      res.status(400).json({
        ok: false,
        apiStatus: "error",
        source: "none",
        error: "Could not read provided media input.",
      });
      return;
    }

    if (mediaBuffer.byteLength === 0 || mediaBuffer.byteLength > MAX_MEDIA_BYTES) {
      res.status(413).json({
        ok: false,
        apiStatus: "error",
        source: "none",
        error: `Media exceeds maximum allowed size (${Math.round(MAX_MEDIA_BYTES / (1024 * 1024))} MB).`,
      });
      return;
    }

    const result = await proposeCheckWithGemini({
      caseId,
      mimeType: resolvedMimeType,
      mediaBuffer,
      bugNote,
    });

    const httpStatus = result.ok ? 200 : result.apiStatus === "pending_credential" ? 503 : 502;
    res.status(httpStatus).json(result);
  });

  // Independent real-browser verification endpoint (strictly bounded same-origin fixtures).
  app.post("/api/verify", async (req, res) => {
    const parsed = RunVerificationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: "Verification requires an explicitly confirmed proposal matching the strict schema.",
      });
      return;
    }

    const { proposal, variants, caseId: explicitCaseId } = parsed.data;
    const caseId = resolveProposalCaseId(proposal, explicitCaseId);
    const baseUrl = getLoopbackBaseUrl();

    try {
      const results = [];
      for (const variant of variants) {
        const verdict = await verifyFixtureVariant({
          baseUrl,
          variant,
          proposal,
          caseId,
        });
        results.push(verdict);
      }
      res.json({
        ok: true,
        caseId,
        caseMeta: CASES[caseId],
        proposal,
        results,
      });
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "browser_verify_error",
          caseId,
          message: err instanceof Error ? err.message : "unknown_error",
        })
      );
      res.status(500).json({
        ok: false,
        error: "Real browser verification failed to execute.",
      });
    }
  });

  // Fixed-template Playwright test export.
  app.post("/api/export-playwright", (req, res) => {
    const parsed = ProposedCheckSchema.safeParse(req.body?.proposal);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: "Valid confirmed proposal required to export Playwright test.",
      });
      return;
    }
    const exported = generatePlaywrightTest(parsed.data);
    res.status(exported.ok ? 200 : 400).json(exported);
  });

  return app;
}
