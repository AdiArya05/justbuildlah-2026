(() => {
  const state = {
    mediaMode: "demo_video",
    uploadBase64: null,
    uploadMimeType: null,
    proposal: null,
    proposalSource: null,
    lastExportCode: null,
    lastExportFilename: "patch-check.spec.ts",
  };

  const els = {
    geminiStatusPill: document.getElementById("gemini-status-pill"),
    modelPill: document.getElementById("model-pill"),
    tabs: Array.from(document.querySelectorAll(".tab")),
    demoVideo: document.getElementById("demo-video-preview"),
    demoImage: document.getElementById("demo-image-preview"),
    uploadBox: document.getElementById("upload-box"),
    fileInput: document.getElementById("file-input"),
    uploadPreviewWrap: document.getElementById("upload-preview-wrap"),
    mediaCaption: document.getElementById("media-caption"),
    bugNote: document.getElementById("bug-note"),
    btnProposeGemini: document.getElementById("btn-propose-gemini"),
    btnLoadSample: document.getElementById("btn-load-sample"),
    btnLoadUnknown: document.getElementById("btn-load-unknown"),
    proposeError: document.getElementById("propose-error"),
    proposalSourceBadge: document.getElementById("proposal-source-badge"),
    sampleWarningBanner: document.getElementById("sample-warning-banner"),
    proposalEmpty: document.getElementById("proposal-empty"),
    proposalForm: document.getElementById("proposal-form"),
    fCheckType: document.getElementById("f-check-type"),
    fTargetControl: document.getElementById("f-target-control"),
    fObstructionControl: document.getElementById("f-obstruction-control"),
    fScrollState: document.getElementById("f-scroll-state"),
    fViewportMode: document.getElementById("f-viewport-mode"),
    fEvidenceSec: document.getElementById("f-evidence-sec"),
    fConfidence: document.getElementById("f-confidence"),
    fRationale: document.getElementById("f-rationale"),
    fUnknownRow: document.getElementById("f-unknown-row"),
    fUnknownReason: document.getElementById("f-unknown-reason"),
    chkConfirm: document.getElementById("chk-confirm"),
    btnRunBoth: document.getElementById("btn-run-both"),
    btnRunAllThree: document.getElementById("btn-run-all-three"),
    runStatus: document.getElementById("run-status"),
    btnExportPw: document.getElementById("btn-export-pw"),
    verifyError: document.getElementById("verify-error"),
    verdictsEmpty: document.getElementById("verdicts-empty"),
    verdictsGrid: document.getElementById("verdicts-grid"),
    exportPanel: document.getElementById("export-panel"),
    exportFilename: document.getElementById("export-filename"),
    exportCode: document.getElementById("export-code"),
    btnCopyPw: document.getElementById("btn-copy-pw"),
    btnDownloadPw: document.getElementById("btn-download-pw"),
  };

  function showError(el, msg) {
    if (!msg) {
      el.textContent = "";
      el.classList.add("hidden");
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  async function refreshStatus() {
    try {
      const res = await fetch("/api/status");
      const data = await res.json();
      els.modelPill.textContent = `model: ${data.model}`;
      if (data.geminiKeyConfigured) {
        els.geminiStatusPill.textContent = "GEMINI LIVE READY";
        els.geminiStatusPill.className = "pill pill-live";
      } else {
        els.geminiStatusPill.textContent = "GEMINI CALL PENDING (GEMINI_API_KEY missing)";
        els.geminiStatusPill.className = "pill pill-pending";
      }
      if (!data.demoVideoAvailable && data.demoScreenshotAvailable) {
        setMediaMode("demo_screenshot");
      }
    } catch {
      els.geminiStatusPill.textContent = "Status unavailable";
    }
  }

  function setMediaMode(mode) {
    state.mediaMode = mode;
    els.tabs.forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
    els.demoVideo.classList.toggle("hidden", mode !== "demo_video");
    els.demoImage.classList.toggle("hidden", mode !== "demo_screenshot");
    els.uploadBox.classList.toggle("hidden", mode !== "upload");

    if (mode === "demo_video") {
      els.mediaCaption.textContent =
        "Purpose-made local recording of broken mobile checkout holding the sticky-footer obstruction visibly for >2.5s.";
    } else if (mode === "demo_screenshot") {
      els.mediaCaption.textContent =
        "Fallback screenshot of the exact same broken mobile checkout state (390×844, scrolled to bottom).";
    } else {
      els.mediaCaption.textContent =
        "Local media stays on this server; only sent to Gemini if you click Propose Check with Gemini.";
    }
  }

  els.tabs.forEach((btn) => {
    btn.addEventListener("click", () => setMediaMode(btn.dataset.mode));
  });

  els.fileInput.addEventListener("change", () => {
    const file = els.fileInput.files && els.fileInput.files[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showError(els.proposeError, "Selected file exceeds the 8 MB limit.");
      els.fileInput.value = "";
      return;
    }
    showError(els.proposeError, "");
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      state.uploadBase64 = result;
      state.uploadMimeType = file.type;
      els.uploadPreviewWrap.innerHTML = "";
      els.uploadPreviewWrap.classList.remove("hidden");
      if (file.type.startsWith("video/")) {
        const v = document.createElement("video");
        v.src = result;
        v.controls = true;
        v.muted = true;
        v.className = "media-el";
        els.uploadPreviewWrap.appendChild(v);
      } else {
        const img = document.createElement("img");
        img.src = result;
        img.className = "media-el";
        img.alt = "Uploaded bug preview";
        els.uploadPreviewWrap.appendChild(img);
      }
    };
    reader.readAsDataURL(file);
  });

  function renderProposal(proposal, meta) {
    state.proposal = proposal;
    state.proposalSource = meta.source;

    els.proposalEmpty.classList.add("hidden");
    els.proposalForm.classList.remove("hidden");

    if (meta.source === "gemini_live") {
      els.proposalSourceBadge.textContent = `LIVE GEMINI (${meta.model})`;
      els.proposalSourceBadge.className = "pill pill-live";
      els.sampleWarningBanner.classList.add("hidden");
    } else {
      els.proposalSourceBadge.textContent = "SAMPLE DATA — NOT GEMINI";
      els.proposalSourceBadge.className = "pill pill-sample";
      els.sampleWarningBanner.textContent =
        meta.sampleWarning ||
        "SAMPLE DATA — Loaded from local sample data, NOT from a live Gemini API response.";
      els.sampleWarningBanner.classList.remove("hidden");
    }

    els.fCheckType.value = proposal.checkType;
    els.fTargetControl.value = proposal.targetControl;
    els.fObstructionControl.value = proposal.obstructionControl;
    els.fScrollState.value = proposal.scrollState;
    els.fViewportMode.value = proposal.viewport === "unknown" ? "unknown" : "known";
    els.fEvidenceSec.value =
      proposal.evidenceMomentSec === null ? "unknown / screenshot" : `${proposal.evidenceMomentSec}s`;
    els.fConfidence.textContent = proposal.confidence;
    els.fRationale.textContent = proposal.rationale;

    if (proposal.unknownReason) {
      els.fUnknownReason.textContent = proposal.unknownReason;
      els.fUnknownRow.classList.remove("hidden");
    } else {
      els.fUnknownRow.classList.add("hidden");
    }

    els.btnExportPw.classList.remove("hidden");
    els.exportPanel.classList.add("hidden");
  }

  function readConfirmedProposalFromForm() {
    const checkType = els.fCheckType.value;
    const targetControl = els.fTargetControl.value;
    const obstructionControl = els.fObstructionControl.value;
    const scrollState = els.fScrollState.value;
    const viewport =
      els.fViewportMode.value === "known" ? { width: 390, height: 844 } : "unknown";

    return {
      checkType,
      targetControl,
      targetLabel: targetControl === "book_button" ? "Book" : "unknown",
      obstructionControl,
      obstructionLabel: obstructionControl === "sticky_footer" ? "Sticky Footer" : "unknown",
      evidenceMomentSec: state.proposal ? state.proposal.evidenceMomentSec : null,
      viewport,
      scrollState,
      confidence: state.proposal ? state.proposal.confidence : "unknown",
      rationale: state.proposal ? state.proposal.rationale : "User-confirmed check.",
      unknownReason: state.proposal ? state.proposal.unknownReason : null,
    };
  }

  els.btnProposeGemini.addEventListener("click", async () => {
    showError(els.proposeError, "");
    els.btnProposeGemini.disabled = true;
    els.btnProposeGemini.textContent = "Calling Gemini…";

    try {
      const payload = {
        mediaSource: state.mediaMode,
        bugNote: els.bugNote.value.trim(),
      };
      if (state.mediaMode === "upload") {
        if (!state.uploadBase64 || !state.uploadMimeType) {
          showError(els.proposeError, "Select a local video or screenshot file first.");
          return;
        }
        payload.mediaBase64 = state.uploadBase64;
        payload.mimeType = state.uploadMimeType;
      }

      const res = await fetch("/api/propose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.proposal) {
        showError(els.proposeError, data.error || "Gemini proposal failed.");
        return;
      }
      renderProposal(data.proposal, { source: "gemini_live", model: data.model });
      await refreshStatus();
    } catch {
      showError(els.proposeError, "Network error calling /api/propose.");
    } finally {
      els.btnProposeGemini.disabled = false;
      els.btnProposeGemini.textContent = "Propose Check with Gemini";
    }
  });

  async function loadSample(mode) {
    showError(els.proposeError, "");
    const res = await fetch(`/api/sample-proposal?mode=${encodeURIComponent(mode)}`);
    const data = await res.json();
    renderProposal(data.proposal, {
      source: "sample_demo",
      sampleWarning: data.sampleWarning,
    });
  }

  els.btnLoadSample.addEventListener("click", () => loadSample("demo"));
  els.btnLoadUnknown.addEventListener("click", () => loadSample("unknown"));

  function createMetric(label, value) {
    const box = document.createElement("div");
    box.className = "metric-box";
    const k = document.createElement("div");
    k.className = "metric-k";
    k.textContent = label;
    const v = document.createElement("div");
    v.className = "metric-v";
    v.textContent = value;
    box.appendChild(k);
    box.appendChild(v);
    return box;
  }

  function renderVerdicts(results) {
    els.verdictsEmpty.classList.add("hidden");
    els.verdictsGrid.classList.remove("hidden");
    els.verdictsGrid.innerHTML = "";

    for (const r of results) {
      const card = document.createElement("article");
      card.className = `verdict-card verdict-${r.verdict}`;

      const top = document.createElement("div");
      top.className = "verdict-top";

      const title = document.createElement("div");
      title.className = "verdict-title";
      title.textContent =
        r.variant === "broken"
          ? "Broken Checkout"
          : r.variant === "fixed"
            ? "Fixed Checkout"
            : "Missing Checkout State";

      const badge = document.createElement("span");
      badge.className = `verdict-badge badge-${r.verdict}`;
      badge.textContent = r.verdict.replace(/_/g, " ");

      top.appendChild(title);
      top.appendChild(badge);
      card.appendChild(top);

      const reason = document.createElement("p");
      reason.className = "verdict-reason";
      reason.textContent = r.reason;
      card.appendChild(reason);

      const metrics = document.createElement("div");
      metrics.className = "metrics-list";

      metrics.appendChild(
        createMetric(
          "Hit-test Points",
          r.totalSamplePoints > 0
            ? `${r.clearPoints}/${r.totalSamplePoints} clear (${r.obstructedPoints} blocked)`
            : "N/A (target missing)"
        )
      );
      metrics.appendChild(createMetric("Center Point", r.centerHit));
      metrics.appendChild(
        createMetric(
          "Viewport / ScrollY",
          r.viewport ? `${r.viewport.width}×${r.viewport.height} @ ${r.actualScrollY ?? "—"}px` : "unknown"
        )
      );
      metrics.appendChild(
        createMetric(
          r.obstruction ? "Obstruction" : "Descendants Hit",
          r.obstruction
            ? `${r.obstruction.testId || r.obstruction.tag} (${r.obstruction.overlapPercent}% overlap)`
            : r.descendantHitsObserved.length
              ? r.descendantHitsObserved.join(", ")
              : "none"
        )
      );

      card.appendChild(metrics);

      if (r.screenshotDataUrl) {
        const img = document.createElement("img");
        img.src = r.screenshotDataUrl;
        img.alt = `${r.variant} hit-test evidence`;
        img.className = "verdict-shot";
        card.appendChild(img);

        const legend = document.createElement("div");
        legend.className = "shot-legend";
        legend.textContent =
          "Green dots: hit target or descendant · Red dots: obstructed · Dashed blue: target · Red box: obstruction";
        card.appendChild(legend);
      }

      els.verdictsGrid.appendChild(card);
    }
  }

  async function runVerification(variants) {
    showError(els.verifyError, "");
    if (!els.chkConfirm.checked) {
      showError(els.verifyError, "Please check the confirmation box before running browser verification.");
      return;
    }

    const proposal = readConfirmedProposalFromForm();
    els.btnRunBoth.disabled = true;
    els.btnRunAllThree.disabled = true;
    els.runStatus.textContent = `Running headless Chromium hit-tests (${variants.join(", ")})…`;

    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmed: true,
          proposal,
          variants,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showError(els.verifyError, data.error || "Browser verification failed.");
        els.runStatus.textContent = "Error";
        return;
      }
      renderVerdicts(data.results);
      els.runStatus.textContent = `Verified ${data.results.length} fixture(s) at ${new Date().toLocaleTimeString()}`;
    } catch {
      showError(els.verifyError, "Network error calling /api/verify.");
      els.runStatus.textContent = "Error";
    } finally {
      els.btnRunBoth.disabled = false;
      els.btnRunAllThree.disabled = false;
    }
  }

  els.btnRunBoth.addEventListener("click", () => runVerification(["broken", "fixed"]));
  els.btnRunAllThree.addEventListener("click", () => runVerification(["broken", "fixed", "missing"]));

  els.btnExportPw.addEventListener("click", async () => {
    showError(els.verifyError, "");
    const proposal = readConfirmedProposalFromForm();
    const res = await fetch("/api/export-playwright", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proposal }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      showError(els.verifyError, data.error || "Cannot export Playwright test for an unknown check.");
      return;
    }
    state.lastExportCode = data.code;
    state.lastExportFilename = data.filename;
    els.exportFilename.textContent = data.filename;
    els.exportCode.textContent = data.code;
    els.exportPanel.classList.remove("hidden");
  });

  els.btnCopyPw.addEventListener("click", async () => {
    if (!state.lastExportCode) return;
    await navigator.clipboard.writeText(state.lastExportCode);
    els.btnCopyPw.textContent = "Copied!";
    setTimeout(() => {
      els.btnCopyPw.textContent = "Copy";
    }, 1500);
  });

  els.btnDownloadPw.addEventListener("click", () => {
    if (!state.lastExportCode) return;
    const blob = new Blob([state.lastExportCode], { type: "text/typescript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = state.lastExportFilename;
    a.click();
    URL.revokeObjectURL(url);
  });

  refreshStatus();
})();
