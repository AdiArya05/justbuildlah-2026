import {
  CASES,
  CaseId,
  FixPolicy,
  KNOWN_CONTROLS,
  ProposedCheck,
  ProposedCheckSchema,
} from "./schema";

export const DEFAULT_GEMINI_MODEL = "gemini-4-neon";
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024; // 8 MB hard limit
export const GEMINI_TIMEOUT_MS = 25_000;

export interface GeminiProposeInput {
  caseId: CaseId;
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
    geminiKeyConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0
    ),
    model: (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL,
    liveCallCompleted: liveCallCount > 0,
  };
}

function buildCasePromptAndSchema(caseId: CaseId) {
  const caseDef = CASES[caseId];
  const targetMeta = KNOWN_CONTROLS[caseDef.targetControl];
  const obsMeta = KNOWN_CONTROLS[caseDef.obstructionControl];
  const allowedTargets = [caseDef.targetControl, "unknown"];
  const allowedObstructions = [caseDef.obstructionControl, "unknown"];
  const allowedFixPolicies = [caseDef.fixPolicy, "none", "unknown"];

  const systemInstruction = [
    "You are Patch Check, an assistant that inspects a UI bug recording or screenshot plus an optional short bug note.",
    `Selected bounded case: ${caseDef.id} (${caseDef.title}).`,
    "Your ONLY job is to propose a structured regression check using ONLY the supported check type, known fixture controls, and optional vetted fix token below.",
    "Supported checkType values: 'target_not_obscured' or 'unknown'.",
    `Known targetControl values for this case: '${targetMeta.id}' (label: '${targetMeta.label}') or 'unknown'.`,
    `Known obstructionControl values for this case: '${obsMeta.id}' (label: '${obsMeta.label}') or 'unknown'.`,
    `Optional vetted fixPolicy token for this case: '${caseDef.fixPolicy}', 'none', or 'unknown'.`,
    `Known scrollState values: 'top', 'bottom', or 'unknown' (default for this case: '${caseDef.defaultScrollState}').`,
    `Expected viewport for this case: ${caseDef.defaultViewport.width}x${caseDef.defaultViewport.height} (bounded integers width 320..1920, height 568..1200, or null if unclear).`,
    "Rules:",
    "1. Never invent selectors, arbitrary URLs, arbitrary CSS, or executable code.",
    "2. If evidence is missing, unclear, or does not match the known controls for this case, explicitly set unclear fields (or checkType) to 'unknown' and explain why in unknownReason.",
    "3. If a video shows the obstruction clearly, set evidenceMomentSec to a number in seconds; for a static screenshot or unclear timing, set evidenceMomentSec to null.",
    "4. Return strictly valid JSON matching the response schema.",
  ].join("\n");

  const responseSchema = {
    type: "OBJECT",
    properties: {
      checkType: { type: "STRING", enum: ["target_not_obscured", "unknown"] },
      targetControl: { type: "STRING", enum: allowedTargets },
      targetLabel: { type: "STRING" },
      obstructionControl: { type: "STRING", enum: allowedObstructions },
      obstructionLabel: { type: "STRING" },
      fixPolicy: { type: "STRING", enum: allowedFixPolicies },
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
      "fixPolicy",
      "evidenceMomentSec",
      "viewportWidth",
      "viewportHeight",
      "scrollState",
      "confidence",
      "rationale",
      "unknownReason",
    ],
  };

  return { systemInstruction, responseSchema };
}

function normalizeGeminiPayload(rawObj: unknown, caseId: CaseId): ProposedCheck {
  if (!rawObj || typeof rawObj !== "object") {
    throw new Error("Model response was not a JSON object.");
  }
  const obj = rawObj as Record<string, unknown>;
  const caseDef = CASES[caseId];

  const checkType = obj.checkType === "target_not_obscured" ? "target_not_obscured" : "unknown";
  const targetControl =
    obj.targetControl === caseDef.targetControl ? caseDef.targetControl : "unknown";
  const obstructionControl =
    obj.obstructionControl === caseDef.obstructionControl ? caseDef.obstructionControl : "unknown";

  const fixPolicy: FixPolicy =
    obj.fixPolicy === caseDef.fixPolicy
      ? caseDef.fixPolicy
      : obj.fixPolicy === "none"
        ? "none"
        : "unknown";

  const scrollState =
    obj.scrollState === "bottom" || obj.scrollState === "top" ? obj.scrollState : "unknown";
  const confidence =
    obj.confidence === "high" || obj.confidence === "medium" || obj.confidence === "low"
      ? obj.confidence
      : "unknown";

  const vw = typeof obj.viewportWidth === "number" ? Math.round(obj.viewportWidth) : null;
  const vh = typeof obj.viewportHeight === "number" ? Math.round(obj.viewportHeight) : null;
  const viewport =
    vw !== null && vh !== null && vw >= 320 && vw <= 1920 && vh >= 568 && vh <= 1200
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
      ? obj.rationale.trim().slice(0, 360)
      : "No rationale provided.";

  let unknownReason =
    typeof obj.unknownReason === "string" && obj.unknownReason.trim()
      ? obj.unknownReason.trim().slice(0, 320)
      : null;

  if (
    (checkType === "unknown" ||
      targetControl === "unknown" ||
      viewport === "unknown" ||
      scrollState === "unknown") &&
    !unknownReason
  ) {
    unknownReason = "One or more required check fields could not be verified from the provided media.";
  }

  return ProposedCheckSchema.parse({
    caseId,
    checkType,
    targetControl,
    targetLabel,
    obstructionControl,
    obstructionLabel,
    fixPolicy,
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
        caseId: input.caseId,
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

  const { systemInstruction, responseSchema } = buildCasePromptAndSchema(input.caseId);
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(status.model)}:generateContent`;
    const userPrompt = [
      `Analyze this UI bug media for case "${input.caseId}" and propose a typed Patch Check regression specification.`,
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
          parts: [{ text: systemInstruction }],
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
          responseSchema,
        },
      }),
      signal: controller.signal,
    });

    const durationMs = Date.now() - startedAt;

    if (!response.ok) {
      console.warn(
        JSON.stringify({
          event: "gemini_propose_http_error",
          httpStatus: response.status,
          caseId: input.caseId,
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
          caseId: input.caseId,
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
          caseId: input.caseId,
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

    const proposal = normalizeGeminiPayload(parsedJson, input.caseId);
    liveCallCount += 1;

    console.info(
      JSON.stringify({
        event: "gemini_propose_ok",
        httpStatus: response.status,
        finishReason,
        caseId: input.caseId,
        model: status.model,
        mimeType: input.mimeType,
        mediaBytes: input.mediaBuffer.byteLength,
        checkType: proposal.checkType,
        targetControl: proposal.targetControl,
        fixPolicy: proposal.fixPolicy,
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
        caseId: input.caseId,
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
