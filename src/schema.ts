import { z } from "zod";

export const DEFAULT_VIEWPORT = { width: 390, height: 844 } as const;

export const KNOWN_CONTROLS = {
  book_button: {
    id: "book_button" as const,
    label: "Book",
    testId: "book-button",
    description: "Primary checkout Book button",
  },
  sticky_footer: {
    id: "sticky_footer" as const,
    label: "Sticky Footer",
    testId: "sticky-footer",
    description: "Fixed bottom price summary bar",
  },
} as const;

export type KnownControlId = keyof typeof KNOWN_CONTROLS;

export const FIXTURE_VARIANTS = ["broken", "fixed", "missing"] as const;
export type FixtureVariant = (typeof FIXTURE_VARIANTS)[number];

export const ViewportSchema = z.object({
  width: z.number().int().min(320).max(480),
  height: z.number().int().min(568).max(960),
});

export const ProposedCheckSchema = z.object({
  checkType: z.enum(["target_not_obscured", "unknown"]),
  targetControl: z.enum(["book_button", "unknown"]),
  targetLabel: z.string().trim().min(1).max(80),
  obstructionControl: z.enum(["sticky_footer", "unknown"]),
  obstructionLabel: z.string().trim().min(1).max(80),
  evidenceMomentSec: z.number().min(0).max(60).nullable(),
  viewport: z.union([ViewportSchema, z.literal("unknown")]),
  scrollState: z.enum(["bottom", "top", "unknown"]),
  confidence: z.enum(["high", "medium", "low", "unknown"]),
  rationale: z.string().trim().min(1).max(320),
  unknownReason: z.string().trim().max(320).nullable(),
});

export type ProposedCheck = z.infer<typeof ProposedCheckSchema>;

export const ProposeRequestSchema = z.object({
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

export interface VariantVerdict {
  variant: FixtureVariant;
  fixturePath: string;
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
  samplePoints: HitSamplePoint[];
  screenshotDataUrl: string | null;
  measuredAt: string;
}

export const SAMPLE_PROPOSAL_DEMO: ProposedCheck = {
  checkType: "target_not_obscured",
  targetControl: "book_button",
  targetLabel: "Book",
  obstructionControl: "sticky_footer",
  obstructionLabel: "Sticky Footer",
  evidenceMomentSec: 1.8,
  viewport: { width: 390, height: 844 },
  scrollState: "bottom",
  confidence: "high",
  rationale:
    "SAMPLE DATA (not a live Gemini response): Mobile checkout scrolled to the bottom shows the sticky bottom summary bar overlapping the Book CTA button.",
  unknownReason: null,
};

export const SAMPLE_PROPOSAL_UNKNOWN: ProposedCheck = {
  checkType: "unknown",
  targetControl: "unknown",
  targetLabel: "unknown",
  obstructionControl: "unknown",
  obstructionLabel: "unknown",
  evidenceMomentSec: null,
  viewport: "unknown",
  scrollState: "unknown",
  confidence: "unknown",
  rationale:
    "SAMPLE DATA (not a live Gemini response): Insufficient evidence to identify a known target control and viewport.",
  unknownReason: "No visible checkout Book button or obstruction evidence was identified.",
};
