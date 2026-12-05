import { z } from "zod";

export const CASE_IDS = ["excalidraw_10863", "mobile_checkout"] as const;
export type CaseId = (typeof CASE_IDS)[number];

export const DEFAULT_VIEWPORT = { width: 390, height: 844 } as const;
export const EXCALIDRAW_VIEWPORT = { width: 1280, height: 720 } as const;

export const KNOWN_CONTROLS = {
  toolbar_hints: {
    id: "toolbar_hints" as const,
    caseId: "excalidraw_10863" as const,
    label: "Toolbar hints",
    testId: "toolbar-hints",
    description: "Excalidraw Preferences toggle for Toolbar hints",
  },
  hex_picker: {
    id: "hex_picker" as const,
    caseId: "excalidraw_10863" as const,
    label: "Hex picker",
    testId: "hex-picker",
    description: "Fixed Radix popover dialog for custom Canvas background hex color",
  },
  book_button: {
    id: "book_button" as const,
    caseId: "mobile_checkout" as const,
    label: "Book",
    testId: "book-button",
    description: "Primary checkout Book button",
  },
  sticky_footer: {
    id: "sticky_footer" as const,
    caseId: "mobile_checkout" as const,
    label: "Sticky Footer",
    testId: "sticky-footer",
    description: "Fixed bottom price summary bar",
  },
} as const;

export type KnownControlId = keyof typeof KNOWN_CONTROLS;

export const FIX_POLICIES = [
  "reposition_hex_picker",
  "checkout_footer_clearance",
  "none",
  "unknown",
] as const;
export type FixPolicy = (typeof FIX_POLICIES)[number];

export interface CaseDefinition {
  id: CaseId;
  title: string;
  shortTitle: string;
  isPrimary: boolean;
  sourceUrl: string | null;
  sourceLabel: string;
  provenanceNote: string;
  fixtureBasePath: string;
  defaultViewport: { width: number; height: number };
  isMobileViewport: boolean;
  defaultScrollState: "top" | "bottom";
  targetControl: "toolbar_hints" | "book_button";
  obstructionControl: "hex_picker" | "sticky_footer";
  fixPolicy: "reposition_hex_picker" | "checkout_footer_clearance";
  fixClassName: string;
  fixSummary: string;
  fixCssDiff: string;
  demoVideoPath: string;
  demoScreenshotPath: string;
  defaultBugNote: string;
}

export const CASES: Record<CaseId, CaseDefinition> = {
  excalidraw_10863: {
    id: "excalidraw_10863",
    title: "The hex picker covers Toolbar hints",
    shortTitle: "Excalidraw #10863",
    isPrimary: true,
    sourceUrl: "https://github.com/excalidraw/excalidraw/issues/10863",
    sourceLabel: "excalidraw/excalidraw#10863",
    provenanceNote:
      "Observed in Excalidraw at 1280 × 720. Run the same check on a local reproduction.",
    fixtureBasePath: "/fixtures/excalidraw",
    defaultViewport: { ...EXCALIDRAW_VIEWPORT },
    isMobileViewport: false,
    defaultScrollState: "top",
    targetControl: "toolbar_hints",
    obstructionControl: "hex_picker",
    fixPolicy: "reposition_hex_picker",
    fixClassName: "patch-reposition-hex-picker",
    fixSummary:
      "Place the fixed hex picker beside the Preferences menu (12px gap) and clamp within viewport bounds so both controls stay usable.",
    fixCssDiff: [
      "/* Local fixture patch policy: .patch-reposition-hex-picker (reposition_hex_picker) */",
      "- .hex-picker-wrapper { left: 257.5px; top: 630px; z-index: 100; }",
      "+ .patch-reposition-hex-picker .hex-picker-wrapper {",
      "+   left: clamp(16px, calc(var(--prefs-left) + var(--prefs-width) + 12px), calc(100vw - var(--picker-width) - 16px));",
      "+   top: clamp(16px, var(--picker-top), calc(100vh - var(--picker-height) - 16px));",
      "+ }",
    ].join("\n"),
    demoVideoPath: "/demo/excalidraw-10863-bug.webm",
    demoScreenshotPath: "/demo/excalidraw-10863-bug.png",
    defaultBugNote:
      "In Excalidraw at 1280×720, opening the Canvas background hex picker and then Preferences leaves the fixed hex picker open on top of Toolbar hints.",
  },
  mobile_checkout: {
    id: "mobile_checkout",
    title: "Mobile Checkout — Sticky footer covers Book button",
    shortTitle: "Mobile Checkout",
    isPrimary: false,
    sourceUrl: null,
    sourceLabel: "Local reduced fixture",
    provenanceNote:
      "Purpose-made local mobile checkout reproduction at 390×844 scrolled to the bottom, where the fixed summary bar overlaps the Book CTA.",
    fixtureBasePath: "/fixtures/checkout",
    defaultViewport: { ...DEFAULT_VIEWPORT },
    isMobileViewport: true,
    defaultScrollState: "bottom",
    targetControl: "book_button",
    obstructionControl: "sticky_footer",
    fixPolicy: "checkout_footer_clearance",
    fixClassName: "patch-checkout-footer-clearance",
    fixSummary:
      "Add 96px bottom clearance below the Book CTA inside the checkout container so it clears the 88px fixed footer at the same scrollY.",
    fixCssDiff: [
      "/* Local fixture patch policy: checkout_footer_clearance */",
      "- .cta-section { padding-bottom: 32px; }",
      "+ .cta-section { padding-bottom: 96px; }",
    ].join("\n"),
    demoVideoPath: "/demo/broken-checkout-bug.webm",
    demoScreenshotPath: "/demo/broken-checkout-bug.png",
    defaultBugNote:
      "On mobile checkout scrolled to the bottom, the sticky footer covers the Book button so it cannot be tapped.",
  },
};

export const FIXTURE_VARIANTS = ["broken", "fixed", "missing"] as const;
export type FixtureVariant = (typeof FIXTURE_VARIANTS)[number];

export const ViewportSchema = z.object({
  width: z.number().int().min(320).max(1920),
  height: z.number().int().min(568).max(1200),
});

export const ProposedCheckSchema = z.object({
  caseId: z.enum(CASE_IDS).optional(),
  checkType: z.enum(["target_not_obscured", "unknown"]),
  targetControl: z.enum(["toolbar_hints", "book_button", "unknown"]),
  targetLabel: z.string().trim().min(1).max(80),
  obstructionControl: z.enum(["hex_picker", "sticky_footer", "unknown"]),
  obstructionLabel: z.string().trim().min(1).max(80),
  fixPolicy: z.enum(FIX_POLICIES).optional().default("none"),
  evidenceMomentSec: z.number().min(0).max(60).nullable(),
  viewport: z.union([ViewportSchema, z.literal("unknown")]),
  scrollState: z.enum(["bottom", "top", "unknown"]),
  confidence: z.enum(["high", "medium", "low", "unknown"]),
  rationale: z.string().trim().min(1).max(360),
  unknownReason: z.string().trim().max(320).nullable(),
});

export type ProposedCheck = z.infer<typeof ProposedCheckSchema>;

export function resolveProposalCaseId(proposal: ProposedCheck, explicitCaseId?: CaseId): CaseId {
  if (explicitCaseId) return explicitCaseId;
  if (proposal.caseId) return proposal.caseId;
  if (proposal.targetControl === "toolbar_hints" || proposal.obstructionControl === "hex_picker") {
    return "excalidraw_10863";
  }
  return "mobile_checkout";
}

export const ProposeRequestSchema = z.object({
  caseId: z.enum(CASE_IDS).default("mobile_checkout"),
  mediaSource: z.enum(["demo_video", "demo_screenshot", "upload"]),
  mimeType: z
    .enum(["video/webm", "video/mp4", "image/png", "image/jpeg", "image/webp"])
    .optional(),
  mediaBase64: z.string().max(11_500_000).optional(),
  bugNote: z.string().trim().max(1000).default(""),
});

export type ProposeRequest = z.infer<typeof ProposeRequestSchema>;

export const RunVerificationRequestSchema = z.object({
  confirmed: z.literal(true),
  caseId: z.enum(CASE_IDS).optional(),
  proposal: ProposedCheckSchema,
  variants: z
    .array(z.enum(["broken", "fixed", "missing"]))
    .min(1)
    .max(3)
    .default(["broken", "fixed"]),
});

export type RunVerificationRequest = z.infer<typeof RunVerificationRequestSchema>;

export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HitSamplePoint {
  index: number;
  label: string;
  x: number;
  y: number;
  hitTargetOrDescendant: boolean;
  topElementTag: string;
  topElementTestId: string | null;
  topElementLabel: string;
  isCenter: boolean;
}

export interface ObstructionInfo {
  testId: string | null;
  tag: string;
  label: string;
  zIndex: string;
  rect: RectBox;
  overlapAreaPx: number;
  overlapPercent: number;
}

export interface InteractionProof {
  targetToggleAttempted: boolean;
  targetToggleSucceeded: boolean;
  targetStateBefore: string | null;
  targetStateAfter: string | null;
  companionControlChecked: boolean;
  companionControlUsable: boolean;
  companionControlLabel: string | null;
  companionControlDetail: string | null;
}

export interface VariantVerdict {
  caseId: CaseId;
  variant: FixtureVariant;
  fixturePath: string;
  appliedFixPolicy: FixPolicy;
  verdict: "pass" | "fail" | "unable_to_verify";
  summary: string;
  reason: string;
  independentProofNote: string;
  viewport: { width: number; height: number } | null;
  scrollState: "bottom" | "top" | "unknown";
  actualScrollY: number | null;
  documentHeight: number | null;
  targetTestId: string | null;
  targetLabel: string;
  targetFound: boolean;
  targetVisible: boolean;
  targetRect: RectBox | null;
  totalSamplePoints: number;
  clearPoints: number;
  obstructedPoints: number;
  centerHit: "target_or_descendant" | "obstructed" | "missing";
  descendantHitsObserved: string[];
  obstruction: ObstructionInfo | null;
  secondaryMeasurement: {
    label: string;
    testId: string;
    centerHit: "target_or_descendant" | "obstructed" | "missing";
    rect: RectBox | null;
  } | null;
  interactionProof: InteractionProof | null;
  samplePoints: HitSamplePoint[];
  screenshotDataUrl: string | null;
  measuredAt: string;
}

export const SAMPLE_PROPOSAL_EXCALIDRAW: ProposedCheck = {
  caseId: "excalidraw_10863",
  checkType: "target_not_obscured",
  targetControl: "toolbar_hints",
  targetLabel: "Toolbar hints",
  obstructionControl: "hex_picker",
  obstructionLabel: "Hex picker",
  fixPolicy: "reposition_hex_picker",
  evidenceMomentSec: 1.5,
  viewport: { width: 1280, height: 720 },
  scrollState: "top",
  confidence: "high",
  rationale:
    "SAMPLE DATA (not a live Gemini response): In Excalidraw at 1280×720, the fixed Canvas background hex picker stays open over Preferences and intercepts Toolbar hints.",
  unknownReason: null,
};

export const SAMPLE_PROPOSAL_DEMO: ProposedCheck = {
  caseId: "mobile_checkout",
  checkType: "target_not_obscured",
  targetControl: "book_button",
  targetLabel: "Book",
  obstructionControl: "sticky_footer",
  obstructionLabel: "Sticky Footer",
  fixPolicy: "checkout_footer_clearance",
  evidenceMomentSec: 1.8,
  viewport: { width: 390, height: 844 },
  scrollState: "bottom",
  confidence: "high",
  rationale:
    "SAMPLE DATA (not a live Gemini response): Mobile checkout scrolled to the bottom shows the sticky bottom summary bar overlapping the Book CTA button.",
  unknownReason: null,
};

export const SAMPLE_PROPOSAL_UNKNOWN: ProposedCheck = {
  caseId: "excalidraw_10863",
  checkType: "unknown",
  targetControl: "unknown",
  targetLabel: "unknown",
  obstructionControl: "unknown",
  obstructionLabel: "unknown",
  fixPolicy: "unknown",
  evidenceMomentSec: null,
  viewport: "unknown",
  scrollState: "unknown",
  confidence: "unknown",
  rationale:
    "SAMPLE DATA (not a live Gemini response): Insufficient evidence to identify a known fixture control and viewport.",
  unknownReason: "No supported target control or obstruction evidence was identified.",
};
