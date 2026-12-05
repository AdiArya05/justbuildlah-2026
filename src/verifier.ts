import { chromium, Browser } from "playwright";
import {
  FixtureVariant,
  HitSamplePoint,
  KNOWN_CONTROLS,
  ObstructionInfo,
  ProposedCheck,
  RectBox,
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
  missingReason: string | null;
}

export async function verifyFixtureVariant(params: {
  baseUrl: string;
  variant: FixtureVariant;
  proposal: ProposedCheck;
}): Promise<VariantVerdict> {
  const { baseUrl, variant, proposal } = params;
  const fixturePath = `/fixtures/checkout/${variant}`;
  const measuredAt = new Date().toISOString();

  // Independent gate: if the confirmed proposal itself lacks a supported check, known target, viewport, or scroll state,
  // we cannot verify and must explicitly return unable_to_verify.
  const missingProposalFields: string[] = [];
  if (proposal.checkType !== "target_not_obscured") {
    missingProposalFields.push(`checkType=${proposal.checkType}`);
  }
  if (proposal.targetControl === "unknown") {
    missingProposalFields.push("targetControl=unknown");
  }
  if (proposal.viewport === "unknown") {
    missingProposalFields.push("viewport=unknown");
  }
  if (proposal.scrollState === "unknown") {
    missingProposalFields.push("scrollState=unknown");
  }

  if (missingProposalFields.length > 0) {
    return {
      variant,
      fixturePath,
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
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });

  try {
    const page = await context.newPage();
    // Enforce same-origin bounded navigation only.
    const targetUrl = new URL(fixturePath, baseUrl).toString();
    await page.goto(targetUrl, { waitUntil: "networkidle", timeout: 15_000 });

    // Apply deterministic scroll state.
    await page.evaluate((state: "bottom" | "top") => {
      if (state === "bottom") {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" as ScrollBehavior });
      } else {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      }
    }, scrollState);

    // Wait two frames so layout and fixed positioning settle completely.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
    );

    // Measure live DOM geometry and descendant-aware elementFromPoint hit testing.
    const raw: RawMeasurement = await page.evaluate((testId: string) => {
      const actualScrollY = Math.round(window.scrollY);
      const documentHeight = Math.round(document.documentElement.scrollHeight);
      const target = document.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;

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

      const targetRect: RectBox = {
        x: Math.round(rect.left * 10) / 10,
        y: Math.round(rect.top * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
      };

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
          missingReason: `Target element [data-testid="${testId}"] has no visible area inside the viewport (${window.innerWidth}x${window.innerHeight}).`,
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
        const cls = typeof h.className === "string" && h.className.trim() ? `.${h.className.trim().split(/\s+/)[0]}` : "";
        return `${h.tagName.toLowerCase()}${cls}`;
      };

      let idx = 0;
      for (let r = 0; r < fractions.length; r++) {
        for (let c = 0; c < fractions.length; c++) {
          const x = Math.round((visLeft + visWidth * fractions[c]) * 10) / 10;
          const y = Math.round((visTop + visHeight * fractions[r]) * 10) / 10;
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
          const bStyle = window.getComputedStyle(primaryBlocker);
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
            rect: {
              x: Math.round(bRect.left * 10) / 10,
              y: Math.round(bRect.top * 10) / 10,
              width: Math.round(bRect.width * 10) / 10,
              height: Math.round(bRect.height * 10) / 10,
            },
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
        missingReason: null,
      };
    }, targetMeta.testId);

    // Annotate the viewport AFTER hit testing so overlays never affect hit-test results.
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
          box.style.border = "2px dashed #0284c7";
          box.style.borderRadius = "10px";
          layer.appendChild(box);
        }

        if (args.obstruction) {
          const ob = document.createElement("div");
          ob.style.position = "fixed";
          ob.style.left = `${args.obstruction.rect.x}px`;
          ob.style.top = `${args.obstruction.rect.y}px`;
          ob.style.width = `${args.obstruction.rect.width}px`;
          ob.style.height = `${args.obstruction.rect.height}px`;
          ob.style.border = "2px solid #dc2626";
          ob.style.background = "rgba(220, 38, 38, 0.08)";
          layer.appendChild(ob);
        }

        for (const pt of args.samplePoints) {
          const dot = document.createElement("div");
          dot.style.position = "fixed";
          dot.style.left = `${pt.x - 5}px`;
          dot.style.top = `${pt.y - 5}px`;
          dot.style.width = "10px";
          dot.style.height = "10px";
          dot.style.borderRadius = "999px";
          dot.style.border = "2px solid #ffffff";
          dot.style.background = pt.hitTargetOrDescendant ? "#16a34a" : "#dc2626";
          dot.style.boxShadow = "0 1px 4px rgba(0,0,0,0.45)";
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
        variant,
        fixturePath,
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
      const overlapText = raw.obstruction ? `${raw.obstruction.overlapPercent}% overlap` : "overlapping";
      return {
        variant,
        fixturePath,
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
        samplePoints: raw.samplePoints,
        screenshotDataUrl,
        measuredAt,
      };
    }

    return {
      variant,
      fixturePath,
      verdict: "pass",
      summary: `PASS — "${targetMeta.label}" is unobstructed and clickable`,
      reason: `${clearPoints}/${totalSamplePoints} visible target points hit "${targetMeta.label}" or its descendants (${raw.descendantHitsObserved.join(", ")}) with 0% obstruction at ${viewport.width}×${viewport.height}, scrollY=${raw.actualScrollY}px.`,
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
      samplePoints: raw.samplePoints,
      screenshotDataUrl,
      measuredAt,
    };
  } finally {
    await context.close();
  }
}
