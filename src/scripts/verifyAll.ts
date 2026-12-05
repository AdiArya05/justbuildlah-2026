import assert from "assert";
import http from "http";
import { createApp } from "../app";
import {
  SAMPLE_PROPOSAL_DEMO,
  SAMPLE_PROPOSAL_UNKNOWN,
  VariantVerdict,
} from "../schema";
import { closeVerifierBrowser } from "../verifier";

async function main() {
  let port = 0;
  const app = createApp(() => `http://127.0.0.1:${port}`);
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        port = addr.port;
      }
      resolve();
    });
  });

  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Check /api/status
    const statusRes = await fetch(`${baseUrl}/api/status`);
    assert.strictEqual(statusRes.status, 200, "/api/status should return 200");
    const statusJson = (await statusRes.json()) as {
      geminiKeyConfigured: boolean;
      model: string;
      demoVideoAvailable: boolean;
      demoScreenshotAvailable: boolean;
    };

    // 2. Run real headless Chromium verification on all 3 fixture variants (broken, fixed, missing)
    const verifyRes = await fetch(`${baseUrl}/api/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirmed: true,
        proposal: SAMPLE_PROPOSAL_DEMO,
        variants: ["broken", "fixed", "missing"],
      }),
    });
    assert.strictEqual(verifyRes.status, 200, "/api/verify should return 200");
    const verifyJson = (await verifyRes.json()) as {
      ok: boolean;
      results: VariantVerdict[];
    };
    assert.strictEqual(verifyJson.ok, true);
    assert.strictEqual(verifyJson.results.length, 3);

    const [broken, fixed, missing] = verifyJson.results;

    // Assertions for Case 1: broken -> FAIL
    assert.strictEqual(broken.variant, "broken");
    assert.strictEqual(broken.verdict, "fail", "broken checkout must FAIL");
    assert.ok(broken.obstructedPoints > 0, "broken must have obstructed points");
    assert.strictEqual(broken.centerHit, "obstructed", "broken center point must be obstructed");
    assert.strictEqual(
      broken.obstruction?.testId,
      "sticky-footer",
      "broken obstruction must identify sticky-footer"
    );
    assert.ok(
      (broken.obstruction?.overlapPercent || 0) > 50,
      "broken overlap must be > 50%"
    );
    assert.ok(
      broken.screenshotDataUrl?.startsWith("data:image/png;base64,"),
      "broken must return annotated PNG screenshot"
    );

    // Assertions for Case 2: fixed -> PASS at exact same viewport and scroll state
    assert.strictEqual(fixed.variant, "fixed");
    assert.strictEqual(fixed.verdict, "pass", "fixed checkout must PASS");
    assert.strictEqual(fixed.obstructedPoints, 0, "fixed must have 0 obstructed points");
    assert.strictEqual(fixed.clearPoints, 9, "fixed must have 9/9 clear points");
    assert.strictEqual(fixed.centerHit, "target_or_descendant", "fixed center must hit target/descendant");
    assert.ok(
      fixed.descendantHitsObserved.length > 0,
      "fixed must record target/descendant hits"
    );
    assert.strictEqual(
      fixed.actualScrollY,
      broken.actualScrollY,
      "broken and fixed must be verified at identical scrollY"
    );
    assert.deepStrictEqual(
      fixed.viewport,
      broken.viewport,
      "broken and fixed must be verified at identical viewport"
    );

    // Assertions for Case 3a: missing fixture state -> UNABLE TO VERIFY
    assert.strictEqual(missing.variant, "missing");
    assert.strictEqual(
      missing.verdict,
      "unable_to_verify",
      "missing checkout state must return unable_to_verify"
    );
    assert.strictEqual(missing.targetFound, false, "missing fixture must not have book-button");

    // Assertions for Case 3b: unknown proposal -> UNABLE TO VERIFY
    const unknownRes = await fetch(`${baseUrl}/api/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirmed: true,
        proposal: SAMPLE_PROPOSAL_UNKNOWN,
        variants: ["broken"],
      }),
    });
    assert.strictEqual(unknownRes.status, 200);
    const unknownJson = (await unknownRes.json()) as {
      ok: boolean;
      results: VariantVerdict[];
    };
    assert.strictEqual(
      unknownJson.results[0].verdict,
      "unable_to_verify",
      "unknown proposal must return unable_to_verify"
    );

    // 3. Test fixed-template Playwright export
    const exportRes = await fetch(`${baseUrl}/api/export-playwright`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proposal: SAMPLE_PROPOSAL_DEMO }),
    });
    assert.strictEqual(exportRes.status, 200);
    const exportJson = (await exportRes.json()) as { ok: boolean; filename: string; code: string };
    assert.strictEqual(exportJson.ok, true);
    assert.ok(exportJson.code.includes('data-testid="${tid}"') || exportJson.code.includes("book-button"));

    // 4. Test /api/propose behavior without triggering unconfigured paid calls
    let geminiProposeCheck = "skipped_or_pending";
    if (!statusJson.geminiKeyConfigured) {
      const propRes = await fetch(`${baseUrl}/api/propose`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaSource: "demo_screenshot",
          bugNote: "Sticky footer covers Book button",
        }),
      });
      assert.strictEqual(propRes.status, 503, "missing GEMINI_API_KEY must return 503 pending_credential");
      const propJson = (await propRes.json()) as { apiStatus: string };
      assert.strictEqual(propJson.apiStatus, "pending_credential");
      geminiProposeCheck = "verified_503_pending_credential_without_key";
    } else {
      geminiProposeCheck = "key_configured_live_ready";
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          geminiKeyConfigured: statusJson.geminiKeyConfigured,
          geminiModel: statusJson.model,
          geminiProposeCheck,
          demoVideoAvailable: statusJson.demoVideoAvailable,
          demoScreenshotAvailable: statusJson.demoScreenshotAvailable,
          cases: {
            broken: {
              verdict: broken.verdict,
              clearPoints: broken.clearPoints,
              obstructedPoints: broken.obstructedPoints,
              centerHit: broken.centerHit,
              obstruction: broken.obstruction?.testId,
              overlapPercent: broken.obstruction?.overlapPercent,
              viewport: broken.viewport,
              scrollY: broken.actualScrollY,
            },
            fixed: {
              verdict: fixed.verdict,
              clearPoints: fixed.clearPoints,
              obstructedPoints: fixed.obstructedPoints,
              centerHit: fixed.centerHit,
              descendantHitsObserved: fixed.descendantHitsObserved,
              viewport: fixed.viewport,
              scrollY: fixed.actualScrollY,
            },
            missingFixture: {
              verdict: missing.verdict,
              targetFound: missing.targetFound,
              reason: missing.reason,
            },
            unknownProposal: {
              verdict: unknownJson.results[0].verdict,
              reason: unknownJson.results[0].reason,
            },
          },
          playwrightExport: {
            ok: exportJson.ok,
            filename: exportJson.filename,
            lines: exportJson.code.split("\n").length,
          },
        },
        null,
        2
      )
    );
  } finally {
    await closeVerifierBrowser();
    server.close();
  }
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
