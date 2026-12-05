import assert from "assert";
import http from "http";
import { createApp } from "../app";
import {
  SAMPLE_PROPOSAL_DEMO,
  SAMPLE_PROPOSAL_EXCALIDRAW,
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
      primaryCaseId: string;
      demoVideoAvailable: boolean;
      demoScreenshotAvailable: boolean;
      excalidrawVideoAvailable: boolean;
      excalidrawScreenshotAvailable: boolean;
    };
    assert.strictEqual(statusJson.primaryCaseId, "excalidraw_10863");

    // 2. PRIMARY CASE: Excalidraw #10863 (1280x720) — broken (fail), fixed (pass + live toggle + hex input), missing (unable_to_verify)
    const exRes = await fetch(`${baseUrl}/api/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirmed: true,
        caseId: "excalidraw_10863",
        proposal: SAMPLE_PROPOSAL_EXCALIDRAW,
        variants: ["broken", "fixed", "missing"],
      }),
    });
    assert.strictEqual(exRes.status, 200, "Excalidraw /api/verify should return 200");
    const exJson = (await exRes.json()) as { ok: boolean; results: VariantVerdict[] };
    assert.strictEqual(exJson.ok, true);
    assert.strictEqual(exJson.results.length, 3);

    const [exBroken, exFixed, exMissing] = exJson.results;

    // Excalidraw broken assertions (exact measured geometry & 9/9 blocked)
    assert.strictEqual(exBroken.verdict, "fail", "Excalidraw broken must FAIL");
    assert.strictEqual(exBroken.clearPoints, 0, "Excalidraw broken must have 0/9 clear points");
    assert.strictEqual(exBroken.obstructedPoints, 9, "Excalidraw broken must have 9/9 obstructed points");
    assert.strictEqual(exBroken.centerHit, "obstructed");
    assert.strictEqual(exBroken.obstruction?.testId, "hex-picker");
    assert.strictEqual(exBroken.obstruction?.zIndex, "100");
    assert.strictEqual(exBroken.secondaryMeasurement?.centerHit, "obstructed", "Snap to midpoints center must be obstructed in broken");
    assert.ok(exBroken.targetRect && Math.abs(exBroken.targetRect.x - 249.5) <= 1 && Math.abs(exBroken.targetRect.y - 672) <= 1);
    assert.ok(exBroken.obstruction && Math.abs(exBroken.obstruction.rect.x - 257.5) <= 1 && Math.abs(exBroken.obstruction.rect.y - 630) <= 1);

    // Excalidraw fixed assertions (9/9 clear + live Toolbar hints toggle + Hex picker input usable)
    assert.strictEqual(exFixed.verdict, "pass", "Excalidraw fixed must PASS");
    assert.strictEqual(exFixed.clearPoints, 9, "Excalidraw fixed must have 9/9 clear points");
    assert.strictEqual(exFixed.obstructedPoints, 0);
    assert.strictEqual(exFixed.centerHit, "target_or_descendant");
    assert.strictEqual(exFixed.secondaryMeasurement?.centerHit, "target_or_descendant", "Snap to midpoints center must be clear in fixed");
    assert.strictEqual(exFixed.interactionProof?.targetToggleSucceeded, true, "Toolbar hints toggle must succeed on fixed");
    assert.strictEqual(exFixed.interactionProof?.companionControlUsable, true, "Hex picker input must remain usable on fixed");
    assert.deepStrictEqual(exFixed.viewport, exBroken.viewport);

    // Excalidraw missing assertions
    assert.strictEqual(exMissing.verdict, "unable_to_verify", "Excalidraw missing must be unable_to_verify");
    assert.strictEqual(exMissing.targetFound, false);

    // 3. SECONDARY CASE: Mobile Checkout (390x844) — backwards-compatible without explicit caseId
    const verifyRes = await fetch(`${baseUrl}/api/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirmed: true,
        proposal: SAMPLE_PROPOSAL_DEMO,
        variants: ["broken", "fixed", "missing"],
      }),
    });
    assert.strictEqual(verifyRes.status, 200, "Checkout /api/verify should return 200");
    const verifyJson = (await verifyRes.json()) as {
      ok: boolean;
      results: VariantVerdict[];
    };
    assert.strictEqual(verifyJson.ok, true);
    assert.strictEqual(verifyJson.results.length, 3);

    const [broken, fixed, missing] = verifyJson.results;

    assert.strictEqual(broken.verdict, "fail", "broken checkout must FAIL");
    assert.ok(broken.obstructedPoints > 0);
    assert.strictEqual(broken.centerHit, "obstructed");
    assert.strictEqual(broken.obstruction?.testId, "sticky-footer");
    assert.ok((broken.obstruction?.overlapPercent || 0) > 50);

    assert.strictEqual(fixed.verdict, "pass", "fixed checkout must PASS");
    assert.strictEqual(fixed.obstructedPoints, 0);
    assert.strictEqual(fixed.clearPoints, 9);
    assert.strictEqual(fixed.centerHit, "target_or_descendant");
    assert.strictEqual(fixed.actualScrollY, broken.actualScrollY);
    assert.deepStrictEqual(fixed.viewport, broken.viewport);

    assert.strictEqual(missing.verdict, "unable_to_verify");
    assert.strictEqual(missing.targetFound, false);

    // 4. Unknown proposal -> unable_to_verify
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
    const unknownJson = (await unknownRes.json()) as { ok: boolean; results: VariantVerdict[] };
    assert.strictEqual(unknownJson.results[0].verdict, "unable_to_verify");

    // 5. Fixed-template Playwright exports for BOTH cases
    const exExportRes = await fetch(`${baseUrl}/api/export-playwright`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proposal: SAMPLE_PROPOSAL_EXCALIDRAW }),
    });
    assert.strictEqual(exExportRes.status, 200);
    const exExportJson = (await exExportRes.json()) as { ok: boolean; filename: string; code: string };
    assert.strictEqual(exExportJson.ok, true);
    assert.strictEqual(exExportJson.filename, "patch-check-excalidraw-10863.spec.ts");
    assert.ok(exExportJson.code.includes("toolbar-hints") && exExportJson.code.includes("hex-color-input"));

    const checkoutExportRes = await fetch(`${baseUrl}/api/export-playwright`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proposal: SAMPLE_PROPOSAL_DEMO }),
    });
    assert.strictEqual(checkoutExportRes.status, 200);
    const checkoutExportJson = (await checkoutExportRes.json()) as { ok: boolean; filename: string; code: string };
    assert.strictEqual(checkoutExportJson.ok, true);
    assert.strictEqual(checkoutExportJson.filename, "patch-check-book-button.spec.ts");
    assert.ok(checkoutExportJson.code.includes("book-button"));

    // 6. Verify backwards compatibility: /api/sample-proposal & /api/propose without caseId default to mobile_checkout
    const compatSampleRes = await fetch(`${baseUrl}/api/sample-proposal`);
    assert.strictEqual(compatSampleRes.status, 200);
    const compatSampleJson = (await compatSampleRes.json()) as {
      proposal: { caseId?: string; targetControl: string };
    };
    assert.strictEqual(compatSampleJson.proposal.caseId, "mobile_checkout");
    assert.strictEqual(compatSampleJson.proposal.targetControl, "book_button");

    // Test /api/propose behavior without triggering unconfigured paid calls
    let geminiProposeCheck = "key_configured_live_ready";
    if (!statusJson.geminiKeyConfigured) {
      const propRes = await fetch(`${baseUrl}/api/propose`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaSource: "demo_screenshot",
        }),
      });
      assert.strictEqual(propRes.status, 503);
      const propJson = (await propRes.json()) as { apiStatus: string };
      assert.strictEqual(propJson.apiStatus, "pending_credential");
      geminiProposeCheck = "verified_503_pending_credential_without_key";
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          geminiKeyConfigured: statusJson.geminiKeyConfigured,
          geminiModel: statusJson.model,
          geminiProposeCheck,
          excalidraw_10863: {
            broken: {
              verdict: exBroken.verdict,
              clearPoints: exBroken.clearPoints,
              obstructedPoints: exBroken.obstructedPoints,
              centerHit: exBroken.centerHit,
              targetRect: exBroken.targetRect,
              obstruction: exBroken.obstruction?.testId,
              obstructionRect: exBroken.obstruction?.rect,
              zIndex: exBroken.obstruction?.zIndex,
              overlapPercent: exBroken.obstruction?.overlapPercent,
              snapToMidpointsCenter: exBroken.secondaryMeasurement?.centerHit,
              viewport: exBroken.viewport,
            },
            fixed: {
              verdict: exFixed.verdict,
              clearPoints: exFixed.clearPoints,
              obstructedPoints: exFixed.obstructedPoints,
              centerHit: exFixed.centerHit,
              snapToMidpointsCenter: exFixed.secondaryMeasurement?.centerHit,
              interactionProof: exFixed.interactionProof,
              viewport: exFixed.viewport,
            },
            missing: {
              verdict: exMissing.verdict,
              targetFound: exMissing.targetFound,
            },
          },
          mobile_checkout: {
            broken: {
              verdict: broken.verdict,
              clearPoints: broken.clearPoints,
              obstructedPoints: broken.obstructedPoints,
              obstruction: broken.obstruction?.testId,
              overlapPercent: broken.obstruction?.overlapPercent,
              viewport: broken.viewport,
              scrollY: broken.actualScrollY,
            },
            fixed: {
              verdict: fixed.verdict,
              clearPoints: fixed.clearPoints,
              obstructedPoints: fixed.obstructedPoints,
              descendantHitsObserved: fixed.descendantHitsObserved,
              viewport: fixed.viewport,
              scrollY: fixed.actualScrollY,
            },
            missing: {
              verdict: missing.verdict,
              targetFound: missing.targetFound,
            },
          },
          unknownProposal: {
            verdict: unknownJson.results[0].verdict,
          },
          exports: {
            excalidraw: { filename: exExportJson.filename, lines: exExportJson.code.split("\n").length },
            checkout: { filename: checkoutExportJson.filename, lines: checkoutExportJson.code.split("\n").length },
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
