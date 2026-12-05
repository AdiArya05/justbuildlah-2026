import { chromium, Browser } from "playwright";
import {
  CASES,
  CaseId,
  FixtureVariant,
  HitSamplePoint,
  InteractionProof,
  KNOWN_CONTROLS,
  ObstructionInfo,
  ProposedCheck,
  RectBox,
  resolveProposalCaseId,
  VariantVerdict,
} from "./schema";

let sharedBrowser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (sharedBrowser && sharedBrowser.isConnected()) {
    return sharedBrowser;
  }
  sharedBrowser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });
  return sharedBrowser;
}

export async function closeVerifierBrowser(): Promise<void> {
  if (sharedBrowser) {
    await sharedBrowser.close();
    sharedBrowser = null;
  }
}

interface RawMeasurement {
  actualScrollY: number;
  documentHeight: number;
  targetFound: boolean;
  targetVisible: boolean;
  targetRect: RectBox | null;
  samplePoints: HitSamplePoint[];
  descendantHitsObserved: string[];
  obstruction: ObstructionInfo | null;
  secondaryMeasurement: {
    label: string;
    testId: string;
    centerHit: "target_or_descendant" | "obstructed" | "missing";
    rect: RectBox | null;
  } | null;
  missingReason: string | null;
}

export async function verifyFixtureVariant(params: {
  baseUrl: string;
  variant: FixtureVariant;
  proposal: ProposedCheck;
  caseId?: CaseId;
}): Promise<VariantVerdict> {
  const { baseUrl, variant, proposal } = params;
  const caseId = resolveProposalCaseId(proposal, params.caseId);
  const caseDef = CASES[caseId];
  const fixturePath = `${caseDef.fixtureBasePath}/${variant}`;
  const appliedFixPolicy = variant === "fixed" ? caseDef.fixPolicy : "none";
  const measuredAt = new Date().toISOString();

  // Independent gate: refuse to guess if required check parameters are unknown or mismatched.
  const missingProposalFields: string[] = [];
  if (proposal.checkType !== "target_not_obscured") {
    missingProposalFields.push(`checkType=${proposal.checkType}`);
  }
  if (proposal.targetControl === "unknown") {
    missingProposalFields.push("targetControl=unknown");
  } else if (KNOWN_CONTROLS[proposal.targetControl].caseId !== caseId) {
    missingProposalFields.push(`targetControl=${proposal.targetControl} does not match case ${caseId}`);
  }
  if (proposal.viewport === "unknown") {
    missingProposalFields.push("viewport=unknown");
  }
  if (proposal.scrollState === "unknown") {
    missingProposalFields.push("scrollState=unknown");
  }

  if (missingProposalFields.length > 0) {
    return {
      caseId,
      variant,
      fixturePath,
      appliedFixPolicy,
      verdict: "unable_to_verify",
      summary: "Unable to verify — missing required check parameters",
      reason: `Cannot run deterministic hit-test because proposal fields are unknown or unsupported: ${missingProposalFields.join(", ")}.`,
      independentProofNote:
        "Browser verdict is computed independently from live DOM hit-testing and refuses to guess when required target/viewport/scroll fields are unknown.",
      viewport: proposal.viewport === "unknown" ? null : proposal.viewport,
      scrollState: proposal.scrollState,
      actualScrollY: null,
      documentHeight: null,
      targetTestId:
        proposal.targetControl !== "unknown"
          ? KNOWN_CONTROLS[proposal.targetControl].testId
          : null,
      targetLabel: proposal.targetLabel,
      targetFound: false,
      targetVisible: false,
      targetRect: null,
      totalSamplePoints: 0,
      clearPoints: 0,
      obstructedPoints: 0,
      centerHit: "missing",
      descendantHitsObserved: [],
      obstruction: null,
      secondaryMeasurement: null,
      interactionProof: null,
      samplePoints: [],
      screenshotDataUrl: null,
      measuredAt,
    };
  }

  const targetMeta = KNOWN_CONTROLS[proposal.targetControl as keyof typeof KNOWN_CONTROLS];
  const viewport = proposal.viewport as { width: number; height: number };
  const scrollState = proposal.scrollState as "bottom" | "top";

  const browser = await getBrowser();
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: caseDef.isMobileViewport ? 2 : 1,
    isMobile: caseDef.isMobileViewport,
    hasTouch: caseDef.isMobileViewport,
  });

  try {
    const page = await context.newPage();
    // Bounded same-origin navigation only.
    const targetUrl = new URL(fixturePath, baseUrl).toString();
    await page.goto(targetUrl, { waitUntil: "networkidle", timeout: 15_000 });

    await page.evaluate((state: "bottom" | "top") => {
      if (state === "bottom") {
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant" as ScrollBehavior,
        });
      } else {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      }
    }, scrollState);

    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
    );

    const secondaryTestId = caseId === "excalidraw_10863" ? "snap-to-midpoints" : null;
    const secondaryLabel = caseId === "excalidraw_10863" ? "Snap to midpoints" : null;

    const raw: RawMeasurement = await page.evaluate(
      (args: { testId: string; secondaryTestId: string | null; secondaryLabel: string | null }) => {
        const { testId, secondaryTestId: secTid, secondaryLabel: secLbl } = args;
        const actualScrollY = Math.round(window.scrollY);
        const documentHeight = Math.round(document.documentElement.scrollHeight);
        const target = document.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;

        const roundRect = (r: DOMRect): RectBox => ({
          x: Math.round(r.left * 100) / 100,
          y: Math.round(r.top * 100) / 100,
          width: Math.round(r.width * 100) / 100,
          height: Math.round(r.height * 100) / 100,
        });

        let secondaryMeasurement: RawMeasurement["secondaryMeasurement"] = null;
        if (secTid && secLbl) {
          const secEl = document.querySelector(`[data-testid="${secTid}"]`) as HTMLElement | null;
          if (!secEl) {
            secondaryMeasurement = {
              label: secLbl,
              testId: secTid,
              centerHit: "missing",
              rect: null,
            };
          } else {
            const sr = secEl.getBoundingClientRect();
            const cx = sr.left + sr.width * 0.5;
            const cy = sr.top + sr.height * 0.5;
            const topSec = document.elementFromPoint(cx, cy);
            const secClear = Boolean(topSec && (topSec === secEl || secEl.contains(topSec)));
            secondaryMeasurement = {
              label: secLbl,
              testId: secTid,
              centerHit: secClear ? "target_or_descendant" : "obstructed",
              rect: roundRect(sr),
            };
          }
        }

        if (!target) {
          return {
            actualScrollY,
            documentHeight,
            targetFound: false,
            targetVisible: false,
            targetRect: null,
            samplePoints: [],
            descendantHitsObserved: [],
            obstruction: null,
            secondaryMeasurement,
            missingReason: `Target element [data-testid="${testId}"] is not present in the DOM.`,
          };
        }

        const style = window.getComputedStyle(target);
        const rect = target.getBoundingClientRect();
        const isStyledVisible =
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          parseFloat(style.opacity || "1") > 0;

        const visLeft = Math.max(0, rect.left);
        const visTop = Math.max(0, rect.top);
        const visRight = Math.min(window.innerWidth, rect.right);
        const visBottom = Math.min(window.innerHeight, rect.bottom);
        const visWidth = visRight - visLeft;
        const visHeight = visBottom - visTop;

        const targetRect = roundRect(rect);

        if (!isStyledVisible || rect.width <= 0 || rect.height <= 0 || visWidth <= 1 || visHeight <= 1) {
          return {
            actualScrollY,
            documentHeight,
            targetFound: true,
            targetVisible: false,
            targetRect,
            samplePoints: [],
            descendantHitsObserved: [],
            obstruction: null,
            secondaryMeasurement,
            missingReason: `Target element [data-testid="${testId}"] has no visible area inside the viewport (${window.innerWidth}×${window.innerHeight}).`,
          };
        }

        const fractions = [0.2, 0.5, 0.8];
        const rowNames = ["top", "mid", "bottom"];
        const colNames = ["left", "center", "right"];
        const samplePoints: HitSamplePoint[] = [];
        const descendantSet = new Set<string>();
        const blockerCounts = new Map<HTMLElement, number>();

        const resolveContainer = (el: Element | null): HTMLElement | null => {
          if (!el || !(el instanceof HTMLElement)) return null;
          const dialogOrPicker = el.closest('[data-testid="hex-picker"], [data-testid="sticky-footer"]') as HTMLElement | null;
          if (dialogOrPicker) return dialogOrPicker;
          const withTestId = el.closest("[data-testid]") as HTMLElement | null;
          return withTestId || el;
        };

        const describeElement = (el: Element | null): string => {
          if (!el) return "none";
          const h = el as HTMLElement;
          const aria = h.getAttribute("aria-label");
          if (aria) return aria;
          const tid = h.getAttribute("data-testid");
          if (tid) return tid;
          const cls =
            typeof h.className === "string" && h.className.trim()
              ? `.${h.className.trim().split(/\s+/)[0]}`
              : "";
          return `${h.tagName.toLowerCase()}${cls}`;
        };

        let idx = 0;
        for (let r = 0; r < fractions.length; r++) {
          for (let c = 0; c < fractions.length; c++) {
            const x = Math.round((visLeft + visWidth * fractions[c]) * 100) / 100;
            const y = Math.round((visTop + visHeight * fractions[r]) * 100) / 100;
            const topEl = document.elementFromPoint(x, y);
            const hitTargetOrDescendant = Boolean(
              topEl && (topEl === target || target.contains(topEl))
            );

            if (hitTargetOrDescendant && topEl) {
              if (topEl === target) {
                descendantSet.add(`${target.tagName.toLowerCase()}#${target.id || testId}`);
              } else {
                descendantSet.add(describeElement(topEl));
              }
            } else if (topEl) {
              const container = resolveContainer(topEl);
              if (container) {
                blockerCounts.set(container, (blockerCounts.get(container) || 0) + 1);
              }
            }

            const containerForMeta = topEl ? resolveContainer(topEl) : null;
            samplePoints.push({
              index: idx,
              label: `${rowNames[r]}-${colNames[c]}`,
              x,
              y,
              hitTargetOrDescendant,
              topElementTag: topEl ? topEl.tagName.toLowerCase() : "none",
              topElementTestId: containerForMeta?.getAttribute("data-testid") || null,
              topElementLabel: describeElement(containerForMeta || topEl),
              isCenter: r === 1 && c === 1,
            });
            idx++;
          }
        }

        let obstruction: ObstructionInfo | null = null;
        if (blockerCounts.size > 0) {
          let primaryBlocker: HTMLElement | null = null;
          let maxCount = -1;
          for (const [el, count] of blockerCounts.entries()) {
            if (count > maxCount) {
              maxCount = count;
              primaryBlocker = el;
            }
          }
          if (primaryBlocker) {
            const bRect = primaryBlocker.getBoundingClientRect();
            const zSource =
              (primaryBlocker.closest("[data-radix-popper-content-wrapper]") as HTMLElement | null) ||
              primaryBlocker;
            const bStyle = window.getComputedStyle(zSource);
            const interLeft = Math.max(rect.left, bRect.left);
            const interTop = Math.max(rect.top, bRect.top);
            const interRight = Math.min(rect.right, bRect.right);
            const interBottom = Math.min(rect.bottom, bRect.bottom);
            const interW = Math.max(0, interRight - interLeft);
            const interH = Math.max(0, interBottom - interTop);
            const overlapAreaPx = Math.round(interW * interH);
            const targetAreaPx = Math.max(1, rect.width * rect.height);
            const overlapPercent = Math.round((overlapAreaPx / targetAreaPx) * 1000) / 10;

            obstruction = {
              testId: primaryBlocker.getAttribute("data-testid"),
              tag: primaryBlocker.tagName.toLowerCase(),
              label:
                primaryBlocker.getAttribute("aria-label") ||
                primaryBlocker.getAttribute("data-testid") ||
                primaryBlocker.tagName.toLowerCase(),
              zIndex: bStyle.zIndex || "auto",
              rect: roundRect(bRect),
              overlapAreaPx,
              overlapPercent,
            };
          }
        }

        return {
          actualScrollY,
          documentHeight,
          targetFound: true,
          targetVisible: true,
          targetRect,
          samplePoints,
          descendantHitsObserved: Array.from(descendantSet),
          obstruction,
          secondaryMeasurement,
          missingReason: null,
        };
      },
      { testId: targetMeta.testId, secondaryTestId, secondaryLabel }
    );

    // Draw visual evidence overlay AFTER hit testing so it never interferes with hit-testing.
    await page.evaluate(
      (args: {
        targetRect: RectBox | null;
        obstruction: ObstructionInfo | null;
        samplePoints: HitSamplePoint[];
      }) => {
        const layer = document.createElement("div");
        layer.setAttribute("data-patch-check-overlay", "true");
        layer.style.position = "fixed";
        layer.style.inset = "0";
        layer.style.pointerEvents = "none";
        layer.style.zIndex = "99999";

        if (args.targetRect) {
          const box = document.createElement("div");
          box.style.position = "fixed";
          box.style.left = `${args.targetRect.x}px`;
          box.style.top = `${args.targetRect.y}px`;
          box.style.width = `${args.targetRect.width}px`;
          box.style.height = `${args.targetRect.height}px`;
          box.style.border = "2px dashed #2563eb";
          box.style.borderRadius = "7px";
          layer.appendChild(box);
        }

        if (args.obstruction) {
          const ob = document.createElement("div");
          ob.style.position = "fixed";
          ob.style.left = `${args.obstruction.rect.x}px`;
          ob.style.top = `${args.obstruction.rect.y}px`;
          ob.style.width = `${args.obstruction.rect.width}px`;
          ob.style.height = `${args.obstruction.rect.height}px`;
          ob.style.border = "2px solid #ea580c";
          ob.style.background = "rgba(234, 88, 12, 0.08)";
          ob.style.borderRadius = "8px";
          layer.appendChild(ob);
        }

        for (const pt of args.samplePoints) {
          const dot = document.createElement("div");
          dot.style.position = "fixed";
          dot.style.left = `${pt.x - 4}px`;
          dot.style.top = `${pt.y - 4}px`;
          dot.style.width = "8px";
          dot.style.height = "8px";
          dot.style.borderRadius = "999px";
          dot.style.border = "1.5px solid #ffffff";
          dot.style.background = pt.hitTargetOrDescendant ? "#16a34a" : "#dc2626";
          dot.style.boxShadow = "0 1px 3px rgba(0,0,0,0.4)";
          layer.appendChild(dot);
        }

        document.body.appendChild(layer);
      },
      {
        targetRect: raw.targetRect,
        obstruction: raw.obstruction,
        samplePoints: raw.samplePoints,
      }
    );

    const pngBuffer = await page.screenshot({ type: "png", fullPage: false });
    const screenshotDataUrl = `data:image/png;base64,${pngBuffer.toString("base64")}`;

    if (!raw.targetFound || !raw.targetVisible || raw.samplePoints.length === 0) {
      return {
        caseId,
        variant,
        fixturePath,
        appliedFixPolicy,
        verdict: "unable_to_verify",
        summary: `Unable to verify — "${targetMeta.label}" not visible`,
        reason: raw.missingReason || "Target element is missing or not visible in the viewport.",
        independentProofNote:
          "Computed directly in headless Chromium via DOM lookup and bounding-box visibility check.",
        viewport,
        scrollState,
        actualScrollY: raw.actualScrollY,
        documentHeight: raw.documentHeight,
        targetTestId: targetMeta.testId,
        targetLabel: targetMeta.label,
        targetFound: raw.targetFound,
        targetVisible: raw.targetVisible,
        targetRect: raw.targetRect,
        totalSamplePoints: 0,
        clearPoints: 0,
        obstructedPoints: 0,
        centerHit: "missing",
        descendantHitsObserved: [],
        obstruction: null,
        secondaryMeasurement: raw.secondaryMeasurement,
        interactionProof: null,
        samplePoints: [],
        screenshotDataUrl,
        measuredAt,
      };
    }

    const totalSamplePoints = raw.samplePoints.length;
    const clearPoints = raw.samplePoints.filter((p) => p.hitTargetOrDescendant).length;
    const obstructedPoints = totalSamplePoints - clearPoints;
    const centerSample = raw.samplePoints.find((p) => p.isCenter);
    const centerHit = centerSample
      ? centerSample.hitTargetOrDescendant
        ? "target_or_descendant"
        : "obstructed"
      : "missing";

    if (obstructedPoints > 0) {
      const blockerName = raw.obstruction?.label || "an overlapping element";
      const overlapText = raw.obstruction
        ? `${raw.obstruction.overlapPercent}% overlap`
        : "overlapping";
      return {
        caseId,
        variant,
        fixturePath,
        appliedFixPolicy,
        verdict: "fail",
        summary: `FAIL — "${targetMeta.label}" obstructed by ${blockerName}`,
        reason: `${obstructedPoints}/${totalSamplePoints} visible target points (center: ${centerHit}) were blocked by ${blockerName} (${overlapText}) at ${viewport.width}×${viewport.height}, scrollY=${raw.actualScrollY}px.`,
        independentProofNote:
          "Verdict derived solely from real Chromium elementFromPoint hit-testing (accounting for target descendants), independent of Gemini proposal text.",
        viewport,
        scrollState,
        actualScrollY: raw.actualScrollY,
        documentHeight: raw.documentHeight,
        targetTestId: targetMeta.testId,
        targetLabel: targetMeta.label,
        targetFound: true,
        targetVisible: true,
        targetRect: raw.targetRect,
        totalSamplePoints,
        clearPoints,
        obstructedPoints,
        centerHit,
        descendantHitsObserved: raw.descendantHitsObserved,
        obstruction: raw.obstruction,
        secondaryMeasurement: raw.secondaryMeasurement,
        interactionProof: null,
        samplePoints: raw.samplePoints,
        screenshotDataUrl,
        measuredAt,
      };
    }

    // For Excalidraw fixed state, verify live interaction on BOTH Toolbar hints AND the Hex picker input.
    let interactionProof: InteractionProof | null = null;
    if (caseId === "excalidraw_10863") {
      // Remove annotation overlay before real user clicks.
      await page.evaluate(() => {
        document.querySelector('[data-patch-check-overlay="true"]')?.remove();
      });

      const hintsLoc = page.locator(`[data-testid="${targetMeta.testId}"]`);
      const beforeState = await hintsLoc.getAttribute("aria-checked");
      let toggleOk = false;
      let afterState = beforeState;
      try {
        await hintsLoc.click({ timeout: 3000 });
        afterState = await hintsLoc.getAttribute("aria-checked");
        toggleOk = beforeState !== afterState && afterState === "true";
      } catch {
        toggleOk = false;
      }

      const hexLoc = page.locator('[data-testid="hex-color-input"]');
      let hexUsable = false;
      let hexDetail: string | null = null;
      try {
        await hexLoc.click({ timeout: 3000 });
        await hexLoc.fill("#edf2ff", { timeout: 3000 });
        const hexVal = await hexLoc.inputValue();
        const canvasReadout = await page.locator("#canvas-hex-readout").textContent();
        const hexRect = await page.locator('[data-testid="hex-picker"]').boundingBox();
        const inViewport = Boolean(
          hexRect &&
            hexRect.x >= 0 &&
            hexRect.y >= 0 &&
            hexRect.x + hexRect.width <= viewport.width &&
            hexRect.y + hexRect.height <= viewport.height
        );
        hexUsable = hexVal.toLowerCase() === "#edf2ff" && canvasReadout?.trim().toLowerCase() === "#edf2ff" && inViewport;
        hexDetail = hexRect
          ? `hex input → ${hexVal} (canvas synced, picker at [${Math.round(hexRect.x)}, ${Math.round(hexRect.y)}, ${Math.round(hexRect.width)}, ${Math.round(hexRect.height)}] within ${viewport.width}×${viewport.height})`
          : `hex input → ${hexVal}`;
      } catch {
        hexUsable = false;
        hexDetail = "Hex color input could not be interacted with.";
      }

      interactionProof = {
        targetToggleAttempted: true,
        targetToggleSucceeded: toggleOk,
        targetStateBefore: beforeState,
        targetStateAfter: afterState,
        companionControlChecked: true,
        companionControlUsable: hexUsable,
        companionControlLabel: "Hex color input",
        companionControlDetail: hexDetail,
      };

      if (!toggleOk || !hexUsable) {
        return {
          caseId,
          variant,
          fixturePath,
          appliedFixPolicy,
          verdict: "fail",
          summary: `FAIL — interaction check failed on "${targetMeta.label}" or Hex picker`,
          reason: `Hit-test points cleared (${clearPoints}/${totalSamplePoints}), but live interaction verification failed (toggleOk=${toggleOk}, hexUsable=${hexUsable}).`,
          independentProofNote:
            "Verdict requires both unobstructed hit-testing and real interactive verification of both controls.",
          viewport,
          scrollState,
          actualScrollY: raw.actualScrollY,
          documentHeight: raw.documentHeight,
          targetTestId: targetMeta.testId,
          targetLabel: targetMeta.label,
          targetFound: true,
          targetVisible: true,
          targetRect: raw.targetRect,
          totalSamplePoints,
          clearPoints,
          obstructedPoints: 0,
          centerHit,
          descendantHitsObserved: raw.descendantHitsObserved,
          obstruction: null,
          secondaryMeasurement: raw.secondaryMeasurement,
          interactionProof,
          samplePoints: raw.samplePoints,
          screenshotDataUrl,
          measuredAt,
        };
      }
    }

    return {
      caseId,
      variant,
      fixturePath,
      appliedFixPolicy,
      verdict: "pass",
      summary: `PASS — "${targetMeta.label}" is unobstructed and clickable`,
      reason: interactionProof
        ? `${clearPoints}/${totalSamplePoints} visible target points hit "${targetMeta.label}" or its descendants with 0% obstruction at ${viewport.width}×${viewport.height}; live toggle succeeded (${interactionProof.targetStateBefore} → ${interactionProof.targetStateAfter}) and Hex picker input remained usable.`
        : `${clearPoints}/${totalSamplePoints} visible target points hit "${targetMeta.label}" or its descendants (${raw.descendantHitsObserved.join(", ")}) with 0% obstruction at ${viewport.width}×${viewport.height}, scrollY=${raw.actualScrollY}px.`,
      independentProofNote:
        "Verdict derived solely from real Chromium elementFromPoint hit-testing (accounting for target descendants), independent of Gemini proposal text.",
      viewport,
      scrollState,
      actualScrollY: raw.actualScrollY,
      documentHeight: raw.documentHeight,
      targetTestId: targetMeta.testId,
      targetLabel: targetMeta.label,
      targetFound: true,
      targetVisible: true,
      targetRect: raw.targetRect,
      totalSamplePoints,
      clearPoints,
      obstructedPoints: 0,
      centerHit,
      descendantHitsObserved: raw.descendantHitsObserved,
      obstruction: null,
      secondaryMeasurement: raw.secondaryMeasurement,
      interactionProof,
      samplePoints: raw.samplePoints,
      screenshotDataUrl,
      measuredAt,
    };
  } finally {
    await context.close();
  }
}
