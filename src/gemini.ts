import {
  DEFAULT_VIEWPORT,
  KNOWN_CONTROLS,
  ProposedCheck,
  ProposedCheckSchema,
} from "./schema";

export const DEFAULT_GEMINI_MODEL = "gemini-4-neon";
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024; // 8 MB hard limit
export const GEMINI_TIMEOUT_MS = 25_000;

export interface GeminiProposeInput {
  mimeType: "video/webm" | "video/mp4" | "image/png" | "image/jpeg" | "image/webp";
  mediaBuffer: Buffer;
  bugNote: string;
}

export interface GeminiProposeResult {
  ok: boolean;
  apiStatus: "ok" | "pending_credential" | "error";
  source: "gemini_live" | "none";
  model: string;
  httpStatus?: number | null;
  finishReason?: string | null;
  proposal: ProposedCheck | null;
  error: string | null;
  durationMs: number;
}

let liveCallCount = 0;

export function getGeminiRuntimeStatus(): {
  geminiKeyConfigured: boolean;
  model: string;
  liveCallCompleted: boolean;
} {
  return {
    geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    model: (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL,
    liveCallCompleted: liveCallCount > 0,
  };
}

const SYSTEM_INSTRUCTION = [
  "You are Patch Check, an assistant that inspects a short mobile UI bug recording or screenshot plus an optional bug note.",
  "Your ONLY job is to propose a structured regression check using ONLY the supported check type and known fixture controls below.",
  "Supported checkType values: 'target_not_obscured' or 'unknown'.",
  "Known targetControl values: 'book_button' (label: 'Book') or 'unknown'.",
  "Known obstructionControl values: 'sticky_footer' (label: 'Sticky Footer') or 'unknown'.",
  "Known scrollState values: 'bottom', 'top', or 'unknown'.",
  `Supported mobile viewport bounds: width 320..480, height 568..960 (default mobile checkout is ${DEFAULT_VIEWPORT.width}x${DEFAULT_VIEWPORT.height}), or 'unknown' if unsupported/unclear.`,
  "Rules:",
  "1. Never invent selectors, URLs, or executable code.",
  "2. If evidence is missing, unclear, or does not match a known fixture control or supported check, explicitly set the unclear fields (or checkType) to 'unknown' and explain why in unknownReason.",
  "3. If a video clearly shows the bug, provide evidenceMomentSec as a number in seconds when the obstruction is visible; otherwise set evidenceMomentSec to null.",
  "4. Return strictly valid JSON matching the schema.",
].join("\n");

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    checkType: { type: "STRING", enum: ["target_not_obscured", "unknown"] },
    targetControl: { type: "STRING", enum: ["book_button", "unknown"] },
    targetLabel: { type: "STRING" },
    obstructionControl: { type: "STRING", enum: ["sticky_footer", "unknown"] },
    obstructionLabel: { type: "STRING" },
    evidenceMomentSec: { type: "NUMBER", nullable: true },
    viewportWidth: { type: "INTEGER", nullable: true },
    viewportHeight: { type: "INTEGER", nullable: true },
    scrollState: { type: "STRING", enum: ["bottom", "top", "unknown"] },
    confidence: { type: "STRING", enum: ["high", "medium", "low", "unknown"] },
    rationale: { type: "STRING" },
    unknownReason: { type: "STRING", nullable: true },
  },
  required: [
    "checkType",
    "targetControl",
    "targetLabel",
    "obstructionControl",
    "obstructionLabel",
    "evidenceMomentSec",
    "viewportWidth",
    "viewportHeight",
    "scrollState",
    "confidence",
    "rationale",
    "unknownReason",
  ],
};

function normalizeGeminiPayload(rawObj: unknown): ProposedCheck {
  if (!rawObj || typeof rawObj !== "object") {
    throw new Error("Model response was not a JSON object.");
  }
  const obj = rawObj as Record<string, unknown>;

  const checkType = obj.checkType === "target_not_obscured" ? "target_not_obscured" : "unknown";
  const targetControl = obj.targetControl === "book_button" ? "book_button" : "unknown";
  const obstructionControl = obj.obstructionControl === "sticky_footer" ? "sticky_footer" : "unknown";
  const scrollState =
    obj.scrollState === "bottom" || obj.scrollState === "top" ? obj.scrollState : "unknown";
  const confidence =
    obj.confidence === "high" || obj.confidence === "medium" || obj.confidence === "low"
      ? obj.confidence
      : "unknown";

  const vw = typeof obj.viewportWidth === "number" ? Math.round(obj.viewportWidth) : null;
  const vh = typeof obj.viewportHeight === "number" ? Math.round(obj.viewportHeight) : null;
  const viewport =
    vw !== null && vh !== null && vw >= 320 && vw <= 480 && vh >= 568 && vh <= 960
      ? { width: vw, height: vh }
      : "unknown";

  const evidenceMomentSec =
    typeof obj.evidenceMomentSec === "number" &&
    Number.isFinite(obj.evidenceMomentSec) &&
    obj.evidenceMomentSec >= 0 &&
    obj.evidenceMomentSec <= 60
      ? Math.round(obj.evidenceMomentSec * 10) / 10
      : null;

  const targetLabel =
    targetControl !== "unknown"
      ? KNOWN_CONTROLS[targetControl].label
      : typeof obj.targetLabel === "string" && obj.targetLabel.trim()
        ? obj.targetLabel.trim().slice(0, 80)
        : "unknown";

  const obstructionLabel =
    obstructionControl !== "unknown"
      ? KNOWN_CONTROLS[obstructionControl].label
      : typeof obj.obstructionLabel === "string" && obj.obstructionLabel.trim()
        ? obj.obstructionLabel.trim().slice(0, 80)
        : "unknown";

  const rationale =
    typeof obj.rationale === "string" && obj.rationale.trim()
      ? obj.rationale.trim().slice(0, 320)
      : "No rationale provided.";

  let unknownReason =
    typeof obj.unknownReason === "string" && obj.unknownReason.trim()
      ? obj.unknownReason.trim().slice(0, 320)
      : null;

  if (
    (checkType === "unknown" || targetControl === "unknown" || viewport === "unknown" || scrollState === "unknown") &&
    !unknownReason
  ) {
    unknownReason = "One or more required check fields could not be verified from the provided media.";
  }

  return ProposedCheckSchema.parse({
    checkType,
    targetControl,
    targetLabel,
    obstructionControl,
    obstructionLabel,
    evidenceMomentSec,
    viewport,
    scrollState,
    confidence,
    rationale,
    unknownReason,
  });
}

export async function proposeCheckWithGemini(
  input: GeminiProposeInput
): Promise<GeminiProposeResult> {
  const startedAt = Date.now();
  const status = getGeminiRuntimeStatus();
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    console.info(
      JSON.stringify({
        event: "gemini_propose_skipped",
        reason: "pending_credential",
        model: status.model,
      })
    );
    return {
      ok: false,
      apiStatus: "pending_credential",
      source: "none",
      model: status.model,
      proposal: null,
      error:
        "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to local .env (git-ignored) and restart to run a live Gemini proposal, or explicitly load SAMPLE DATA below to verify the browser pipeline.",
      durationMs: Date.now() - startedAt,
    };
  }

  if (input.mediaBuffer.byteLength === 0 || input.mediaBuffer.byteLength > MAX_MEDIA_BYTES) {
    return {
      ok: false,
      apiStatus: "error",
      source: "none",
      model: status.model,
      proposal: null,
      error: `Media size must be between 1 byte and ${Math.round(MAX_MEDIA_BYTES / (1024 * 1024))} MB.`,
      durationMs: Date.now() - startedAt,
    };
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(status.model)}:generateContent`;
    const userPrompt = [
      "Analyze this mobile checkout UI media and propose a typed Patch Check regression specification.",
      input.bugNote ? `User bug note: ${input.bugNote}` : "User bug note: (none provided)",
      "Return ONLY JSON matching the response schema.",
    ].join("\n");

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: input.mimeType,
                  data: input.mediaBuffer.toString("base64"),
                },
              },
              { text: userPrompt },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 2048,
          thinkingConfig: {
            thinkingLevel: "LOW",
          },
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
      signal: controller.signal,
    });

    const durationMs = Date.now() - startedAt;

    if (!response.ok) {
      // Never log raw upstream body or headers/keys; return safe status summary only.
      console.warn(
        JSON.stringify({
          event: "gemini_propose_http_error",
          httpStatus: response.status,
          model: status.model,
          mimeType: input.mimeType,
          mediaBytes: input.mediaBuffer.byteLength,
          durationMs,
        })
      );
      return {
        ok: false,
        apiStatus: "error",
        source: "none",
        model: status.model,
        httpStatus: response.status,
        finishReason: null,
        proposal: null,
        error: `Gemini API returned HTTP ${response.status} for model "${status.model}". Verify model availability and credential quota.`,
        durationMs,
      };
    }

    const body = (await response.json()) as {
      candidates?: Array<{
        finishReason?: string;
        content?: {
          parts?: Array<{ text?: string; thought?: boolean }>;
        };
      }>;
    };

    const candidate = body.candidates?.[0];
    const finishReason = candidate?.finishReason ?? null;

    if (finishReason === "MAX_TOKENS") {
      console.warn(
        JSON.stringify({
          event: "gemini_propose_incomplete",
          httpStatus: response.status,
          finishReason,
          model: status.model,
          durationMs,
        })
      );
      return {
        ok: false,
        apiStatus: "error",
        source: "none",
        model: status.model,
        httpStatus: response.status,
        finishReason,
        proposal: null,
        error: `Gemini API returned an incomplete response (finishReason=${finishReason}).`,
        durationMs,
      };
    }

    const nonThoughtTextParts = (candidate?.content?.parts ?? [])
      .filter((p) => p.thought !== true && typeof p.text === "string" && p.text.trim().length > 0)
      .map((p) => (p.text as string).trim());

    const rawText =
      nonThoughtTextParts.length > 0
        ? nonThoughtTextParts[nonThoughtTextParts.length - 1]
        : null;

    if (!rawText) {
      console.warn(
        JSON.stringify({
          event: "gemini_propose_empty_response",
          httpStatus: response.status,
          finishReason,
          model: status.model,
          durationMs,
        })
      );
      return {
        ok: false,
        apiStatus: "error",
        source: "none",
        model: status.model,
        httpStatus: response.status,
        finishReason,
        proposal: null,
        error: "Gemini API returned no usable non-thought structured response.",
        durationMs,
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      if (nonThoughtTextParts.length > 1) {
        try {
          parsedJson = JSON.parse(nonThoughtTextParts.join(""));
        } catch {
          return {
            ok: false,
            apiStatus: "error",
            source: "none",
            model: status.model,
            httpStatus: response.status,
            finishReason,
            proposal: null,
            error: "Gemini API response could not be parsed as valid JSON.",
            durationMs,
          };
        }
      } else {
        return {
          ok: false,
          apiStatus: "error",
          source: "none",
          model: status.model,
          httpStatus: response.status,
          finishReason,
          proposal: null,
          error: "Gemini API response could not be parsed as valid JSON.",
          durationMs,
        };
      }
    }

    const proposal = normalizeGeminiPayload(parsedJson);
    liveCallCount += 1;

    console.info(
      JSON.stringify({
        event: "gemini_propose_ok",
        httpStatus: response.status,
        finishReason,
        model: status.model,
        mimeType: input.mimeType,
        mediaBytes: input.mediaBuffer.byteLength,
        checkType: proposal.checkType,
        targetControl: proposal.targetControl,
        durationMs,
      })
    );

    return {
      ok: true,
      apiStatus: "ok",
      source: "gemini_live",
      model: status.model,
      httpStatus: response.status,
      finishReason,
      proposal,
      error: null,
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const isAbort = err instanceof Error && err.name === "AbortError";
    console.warn(
      JSON.stringify({
        event: "gemini_propose_exception",
        kind: isAbort ? "timeout" : "network_or_validation",
        model: status.model,
        durationMs,
      })
    );
    return {
      ok: false,
      apiStatus: "error",
      source: "none",
      model: status.model,
      proposal: null,
      error: isAbort
        ? `Gemini API request timed out after ${Math.round(GEMINI_TIMEOUT_MS / 1000)}s.`
        : "Gemini API request failed due to a network or schema validation error.",
      durationMs,
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}
