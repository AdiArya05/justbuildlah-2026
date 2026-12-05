(() => {
  const state = {
    casesById: {},
    activeCaseId: "excalidraw_10863",
    mediaMode: "demo_screenshot",
    uploadBase64: null,
    uploadMimeType: null,
    proposal: null,
    proposalSource: null,
    lastExportCode: null,
    lastExportFilename: "patch-check-excalidraw-10863.spec.ts",
  };

  const els = {
    caseTabs: Array.from(document.querySelectorAll(".case-pill")),
    mediaTabs: Array.from(document.querySelectorAll(".mode-pill")),
    statusDot: document.getElementById("status-dot"),
    geminiStatusText: document.getElementById("gemini-status-text"),
    caseRolePill: document.getElementById("case-role-pill"),
    caseSourceLink: document.getElementById("case-source-link"),
    linkBroken: document.getElementById("link-broken"),
    linkFixed: document.getElementById("link-fixed"),
    linkMissing: document.getElementById("link-missing"),
    caseHeading: document.getElementById("case-heading"),
    caseProvenance: document.getElementById("case-provenance"),
    exampleResult: document.getElementById("example-result"),
    viewportChip: document.getElementById("viewport-chip"),
    demoImage: document.getElementById("demo-image-preview"),
    demoVideo: document.getElementById("demo-video-preview"),
    demoVideoSrc: document.getElementById("demo-video-src"),
    uploadBox: document.getElementById("upload-box"),
    fileInput: document.getElementById("file-input"),
    uploadPreviewWrap: document.getElementById("upload-preview-wrap"),
    bugNote: document.getElementById("bug-note"),
    btnProposeGemini: document.getElementById("btn-propose-gemini"),
    btnLoadSample: document.getElementById("btn-load-sample"),
    btnLoadUnknown: document.getElementById("btn-load-unknown"),
    proposeError: document.getElementById("propose-error"),
    proposalSection: document.getElementById("proposal-section"),
    proposalSourcePill: document.getElementById("proposal-source-pill"),
    sampleWarningBanner: document.getElementById("sample-warning-banner"),
    fCheckType: document.getElementById("f-check-type"),
    fTargetControl: document.getElementById("f-target-control"),
    fObstructionControl: document.getElementById("f-obstruction-control"),
    fFixPolicy: document.getElementById("f-fix-policy"),
    fViewportMode: document.getElementById("f-viewport-mode"),
    fScrollState: document.getElementById("f-scroll-state"),
    fRationale: document.getElementById("f-rationale"),
    fEvidenceMeta: document.getElementById("f-evidence-meta"),
    fUnknownRow: document.getElementById("f-unknown-row"),
    chkConfirm: document.getElementById("chk-confirm"),
    btnRunBoth: document.getElementById("btn-run-both"),
    btnRunAllThree: document.getElementById("btn-run-all-three"),
    verdictsSection: document.getElementById("verdicts-section"),
    runStatus: document.getElementById("run-status"),
    btnExportPw: document.getElementById("btn-export-pw"),
    verifyError: document.getElementById("verify-error"),
    verdictsGrid: document.getElementById("verdicts-grid"),
    patchExportSection: document.getElementById("patch-export-section"),
    patchPolicyTag: document.getElementById("patch-policy-tag"),
    patchSummary: document.getElementById("patch-summary"),
    patchDiff: document.getElementById("patch-diff"),
    exportFilename: document.getElementById("export-filename"),
    exportCode: document.getElementById("export-code"),
    btnCopyPw: document.getElementById("btn-copy-pw"),
    btnDownloadPw: document.getElementById("btn-download-pw"),
  };

  function showNotice(el, msg) {
    if (!msg) {
      el.textContent = "";
      el.classList.add("hidden");
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function populateSelect(selectEl, options) {
    selectEl.innerHTML = "";
    for (const opt of options) {
      const o = document.createElement("option");
      o.value = opt.value;
      o.textContent = opt.label;
      selectEl.appendChild(o);
    }
  }

  function getActiveCase() {
    return state.casesById[state.activeCaseId] || null;
  }

  function syncCaseControls(caseDef) {
    if (!caseDef) return;
    if (caseDef.id === "excalidraw_10863") {
      populateSelect(els.fTargetControl, [
        { value: "toolbar_hints", label: "Toolbar hints" },
        { value: "unknown", label: "Unknown" },
      ]);
      populateSelect(els.fObstructionControl, [
        { value: "hex_picker", label: "Color picker" },
        { value: "unknown", label: "Unknown" },
      ]);
      populateSelect(els.fFixPolicy, [
        { value: "reposition_hex_picker", label: "Move the color picker beside Preferences" },
        { value: "none", label: "No change" },
        { value: "unknown", label: "Unknown" },
      ]);
      populateSelect(els.fViewportMode, [
        { value: "known", label: "1280 × 720 (Excalidraw desktop)" },
        { value: "unknown", label: "unknown" },
      ]);
    } else {
      populateSelect(els.fTargetControl, [
        { value: "book_button", label: "Book button" },
        { value: "unknown", label: "Unknown" },
      ]);
      populateSelect(els.fObstructionControl, [
        { value: "sticky_footer", label: "Sticky footer" },
        { value: "unknown", label: "Unknown" },
      ]);
      populateSelect(els.fFixPolicy, [
        { value: "checkout_footer_clearance", label: "Add space below the Book button" },
        { value: "none", label: "No change" },
        { value: "unknown", label: "Unknown" },
      ]);
      populateSelect(els.fViewportMode, [
        { value: "known", label: "390 × 844 (mobile checkout)" },
        { value: "unknown", label: "unknown" },
      ]);
    }
  }

  function applyCaseView(caseId) {
    state.activeCaseId = caseId;
    const caseDef = getActiveCase();

    els.caseTabs.forEach((btn) => {
      const active = btn.dataset.caseId === caseId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    if (!caseDef) return;

    els.caseRolePill.textContent = caseDef.isPrimary ? "Real bug example" : "Demo case";
    els.exampleResult.classList.toggle("hidden", caseId !== "excalidraw_10863");
    if (caseDef.sourceUrl) {
      els.caseSourceLink.href = caseDef.sourceUrl;
      const span = els.caseSourceLink.querySelector("span");
      if (span) span.textContent = caseDef.sourceLabel;
      els.caseSourceLink.classList.remove("hidden");
    } else {
      els.caseSourceLink.classList.add("hidden");
    }

    els.linkBroken.href = `${caseDef.fixtureBasePath}/broken`;
    els.linkFixed.href = `${caseDef.fixtureBasePath}/fixed`;
    els.linkMissing.href = `${caseDef.fixtureBasePath}/missing`;

    els.caseHeading.textContent = caseDef.title;
    els.caseProvenance.textContent = caseDef.provenanceNote;
    els.viewportChip.textContent = `${caseDef.defaultViewport.width} × ${caseDef.defaultViewport.height}`;

    els.demoImage.src = caseDef.demoScreenshotPath;
    els.demoImage.alt = `Reproduction: ${caseDef.title}`;
    els.demoImage.classList.toggle("mobile-frame", caseDef.isMobileViewport);
    els.demoVideoSrc.src = caseDef.demoVideoPath;
    els.demoVideo.classList.toggle("mobile-frame", caseDef.isMobileViewport);
    els.demoVideo.load();

    els.bugNote.value = caseDef.defaultBugNote;

    syncCaseControls(caseDef);
    showNotice(els.proposeError, "");
    showNotice(els.verifyError, "");

    // Reset downstream flow when switching cases
    state.proposal = null;
    els.proposalSection.classList.add("hidden");
    els.verdictsSection.classList.add("hidden");
    els.patchExportSection.classList.add("hidden");
  }

  function setMediaMode(mode) {
    state.mediaMode = mode;
    els.mediaTabs.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    els.demoImage.classList.toggle("hidden", mode !== "demo_screenshot");
    els.demoVideo.classList.toggle("hidden", mode !== "demo_video");
    els.uploadBox.classList.toggle("hidden", mode !== "upload");
  }

  els.caseTabs.forEach((btn) => {
    btn.addEventListener("click", () => applyCaseView(btn.dataset.caseId));
  });

  els.mediaTabs.forEach((btn) => {
    btn.addEventListener("click", () => setMediaMode(btn.dataset.mode));
  });

  els.fileInput.addEventListener("change", () => {
    const file = els.fileInput.files && els.fileInput.files[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showNotice(els.proposeError, "Selected file exceeds the 8 MB limit.");
      els.fileInput.value = "";
      return;
    }
    showNotice(els.proposeError, "");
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
        v.className = "preview-media";
        els.uploadPreviewWrap.appendChild(v);
      } else {
        const img = document.createElement("img");
        img.src = result;
        img.alt = "Uploaded bug media preview";
        img.className = "preview-media";
        els.uploadPreviewWrap.appendChild(img);
      }
    };
    reader.readAsDataURL(file);
  });

  async function refreshStatus() {
    try {
      const res = await fetch("/api/status");
      const data = await res.json();
      if (Array.isArray(data.cases)) {
        for (const c of data.cases) {
          state.casesById[c.id] = c;
        }
      }
      if (data.geminiKeyConfigured) {
        els.statusDot.className = "status-dot live";
        els.geminiStatusText.textContent = `${data.model} · live ready`;
      } else {
        els.statusDot.className = "status-dot pending";
        els.geminiStatusText.textContent = `${data.model} · key pending`;
      }
      applyCaseView(state.activeCaseId);
    } catch {
      els.geminiStatusText.textContent = "Runtime status unavailable";
    }
  }

  function renderProposal(proposal, meta) {
    const caseDef = getActiveCase();
    state.proposal = proposal;
    state.proposalSource = meta.source;

    els.proposalSection.classList.remove("hidden");

    if (meta.source === "gemini_live") {
      els.proposalSourcePill.textContent = `Live Gemini (${meta.model})`;
      els.proposalSourcePill.className = "chip chip-blue";
      els.sampleWarningBanner.classList.add("hidden");
    } else {
      els.proposalSourcePill.textContent = "SAMPLE DATA";
      els.proposalSourcePill.className = "chip chip-yellow";
      els.sampleWarningBanner.textContent =
        meta.sampleWarning || "SAMPLE DATA — Local demonstration check, NOT a live Gemini response.";
      els.sampleWarningBanner.classList.remove("hidden");
    }

    syncCaseControls(caseDef);
    els.fCheckType.value = proposal.checkType;
    els.fTargetControl.value = proposal.targetControl;
    els.fObstructionControl.value = proposal.obstructionControl;
    els.fFixPolicy.value = proposal.fixPolicy || "none";
    els.fViewportMode.value = proposal.viewport === "unknown" ? "unknown" : "known";
    els.fScrollState.value = proposal.scrollState;

    els.fRationale.textContent = proposal.rationale;
    const momentTxt =
      proposal.evidenceMomentSec !== null ? `Evidence @ ${proposal.evidenceMomentSec}s · ` : "";
    els.fEvidenceMeta.textContent = `${momentTxt}confidence: ${proposal.confidence}`;

    if (proposal.unknownReason) {
      showNotice(els.fUnknownRow, `Unknown evidence: ${proposal.unknownReason}`);
    } else {
      showNotice(els.fUnknownRow, "");
    }

    els.proposalSection.scrollIntoView({ block: "nearest" });
  }

  function readProposalFromForm() {
    const caseDef = getActiveCase();
    const targetControl = els.fTargetControl.value;
    const obstructionControl = els.fObstructionControl.value;
    const viewport =
      els.fViewportMode.value === "known" && caseDef
        ? { ...caseDef.defaultViewport }
        : "unknown";

    const targetLabelMap = {
      toolbar_hints: "Toolbar hints",
      book_button: "Book",
      unknown: "unknown",
    };
    const obstructionLabelMap = {
      hex_picker: "Hex picker",
      sticky_footer: "Sticky Footer",
      unknown: "unknown",
    };

    return {
      caseId: state.activeCaseId,
      checkType: els.fCheckType.value,
      targetControl,
      targetLabel: targetLabelMap[targetControl] || "unknown",
      obstructionControl,
      obstructionLabel: obstructionLabelMap[obstructionControl] || "unknown",
      fixPolicy: els.fFixPolicy.value,
      evidenceMomentSec: state.proposal ? state.proposal.evidenceMomentSec : null,
      viewport,
      scrollState: els.fScrollState.value,
      confidence: state.proposal ? state.proposal.confidence : "unknown",
      rationale: state.proposal ? state.proposal.rationale : "User-confirmed check.",
      unknownReason: state.proposal ? state.proposal.unknownReason : null,
    };
  }

  els.btnProposeGemini.addEventListener("click", async () => {
    showNotice(els.proposeError, "");
    els.btnProposeGemini.disabled = true;
    const labelSpan = els.btnProposeGemini.querySelector("span");
    if (labelSpan) labelSpan.textContent = "Gemini is reviewing the bug…";

    try {
      const payload = {
        caseId: state.activeCaseId,
        mediaSource: state.mediaMode,
        bugNote: els.bugNote.value.trim(),
      };
      if (state.mediaMode === "upload") {
        if (!state.uploadBase64 || !state.uploadMimeType) {
          showNotice(els.proposeError, "Choose a local screenshot or video file first.");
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
        showNotice(els.proposeError, data.error || "Gemini proposal failed.");
        return;
      }
      renderProposal(data.proposal, { source: "gemini_live", model: data.model });
    } catch {
      showNotice(els.proposeError, "Network error calling /api/propose.");
    } finally {
      els.btnProposeGemini.disabled = false;
      const labelSpan = els.btnProposeGemini.querySelector("span");
      if (labelSpan) labelSpan.textContent = "Propose a fix with Gemini";
    }
  });

  async function loadSample(mode) {
    showNotice(els.proposeError, "");
    const res = await fetch(
      `/api/sample-proposal?caseId=${encodeURIComponent(state.activeCaseId)}&mode=${encodeURIComponent(mode)}`
    );
    const data = await res.json();
    renderProposal(data.proposal, {
      source: "sample_demo",
      sampleWarning: data.sampleWarning,
    });
  }

  els.btnLoadSample.addEventListener("click", () => loadSample("demo"));
  els.btnLoadUnknown.addEventListener("click", () => loadSample("unknown"));

  function makeMetric(kText, vText) {
    const cell = document.createElement("div");
    cell.className = "metric-cell";
    const k = document.createElement("div");
    k.className = "metric-k";
    k.textContent = kText;
    const v = document.createElement("div");
    v.className = "metric-v";
    v.textContent = vText;
    cell.appendChild(k);
    cell.appendChild(v);
    return cell;
  }

  function formatRect(rect) {
    if (!rect) return "—";
    return `[${rect.x}, ${rect.y}, ${rect.width}, ${rect.height}]`;
  }

  function renderVerdicts(results, caseMeta) {
    els.verdictsSection.classList.remove("hidden");
    els.verdictsGrid.innerHTML = "";

    for (const r of results) {
      const card = document.createElement("article");
      card.className = "verdict-card";

      const top = document.createElement("div");
      top.className = "verdict-top";

      const title = document.createElement("div");
      title.className = "verdict-title";
      title.textContent =
        r.variant === "broken"
          ? "Before the fix"
          : r.variant === "fixed"
            ? "After the fix"
            : "Target missing";

      const pill = document.createElement("span");
      pill.className =
        r.verdict === "pass"
          ? "chip chip-green verdict-badge"
          : r.verdict === "fail"
            ? "chip chip-red verdict-badge"
            : "chip chip-yellow verdict-badge";
      pill.textContent = r.verdict.replace(/_/g, " ");

      top.appendChild(title);
      top.appendChild(pill);
      card.appendChild(top);

      const reason = document.createElement("p");
      reason.className = "verdict-reason";
      reason.textContent = r.reason;
      card.appendChild(reason);

      const metrics = document.createElement("div");
      metrics.className = "metrics-grid";

      metrics.appendChild(
        makeMetric(
          "Clickable test points",
          r.totalSamplePoints > 0
            ? `${r.clearPoints} of ${r.totalSamplePoints} · ${r.obstructedPoints} blocked`
            : "Target absent"
        )
      );
      metrics.appendChild(
        makeMetric(
          "Viewport / scrollY",
          r.viewport ? `${r.viewport.width}×${r.viewport.height} @ ${r.actualScrollY ?? 0}px` : "unknown"
        )
      );
      metrics.appendChild(
        makeMetric(
          "Target rect",
          r.targetRect ? formatRect(r.targetRect) : "not rendered"
        )
      );
      metrics.appendChild(
        makeMetric(
          r.obstruction ? "Obstruction" : "Center / descendants",
          r.obstruction
            ? `${r.obstruction.testId || r.obstruction.tag} (${r.obstruction.overlapPercent}% · z:${r.obstruction.zIndex})`
            : r.descendantHitsObserved.length
              ? `${r.centerHit} (${r.descendantHitsObserved.slice(0, 2).join(", ")})`
              : r.centerHit
        )
      );

      if (r.secondaryMeasurement) {
        metrics.appendChild(
          makeMetric(
            r.secondaryMeasurement.label,
            `center: ${r.secondaryMeasurement.centerHit}`
          )
        );
      }

      if (r.obstruction) {
        metrics.appendChild(
          makeMetric("Obstruction rect", formatRect(r.obstruction.rect))
        );
      }

      card.appendChild(metrics);

      if (r.interactionProof) {
        const strip = document.createElement("div");
        strip.className = "interaction-strip";

        const tTag = document.createElement("span");
        tTag.className = r.interactionProof.targetToggleSucceeded ? "chip chip-green" : "chip chip-red";
        tTag.textContent = `Toolbar hints toggled: ${r.interactionProof.targetStateBefore} → ${r.interactionProof.targetStateAfter}`;
        strip.appendChild(tTag);

        const cTag = document.createElement("span");
        cTag.className = r.interactionProof.companionControlUsable ? "chip chip-blue" : "chip chip-red";
        cTag.textContent = r.interactionProof.companionControlUsable
          ? "Hex picker input usable"
          : "Hex picker failed";
        strip.appendChild(cTag);

        card.appendChild(strip);
      }

      if (r.screenshotDataUrl) {
        const img = document.createElement("img");
        img.src = r.screenshotDataUrl;
        img.alt = `${r.variant} Chromium hit-test evidence`;
        img.className = `verdict-shot${caseMeta && caseMeta.isMobileViewport ? " mobile-shot" : ""}`;
        card.appendChild(img);

        const cap = document.createElement("div");
        cap.className = "shot-caption";
        cap.textContent = "Green dots: clear hit · Red dots: intercepted · Dashed blue: target · Orange box: blocker";
        card.appendChild(cap);
      }

      els.verdictsGrid.appendChild(card);
    }

    if (caseMeta) {
      els.patchPolicyTag.textContent = caseMeta.fixPolicy;
      els.patchSummary.textContent = caseMeta.fixSummary;
      els.patchDiff.textContent = caseMeta.fixCssDiff;
    }
  }

  async function fetchPlaywrightExport(proposal) {
    const res = await fetch("/api/export-playwright", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proposal }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      els.exportFilename.textContent = "Export unavailable for unknown check";
      els.exportCode.textContent = data.error || "Confirm a known check to export.";
      state.lastExportCode = null;
      return;
    }
    state.lastExportCode = data.code;
    state.lastExportFilename = data.filename;
    els.exportFilename.textContent = data.filename;
    els.exportCode.textContent = data.code;
  }

  async function runVerification(variants) {
    showNotice(els.verifyError, "");
    if (!els.chkConfirm.checked) {
      showNotice(els.verifyError, "Confirm the typed check before running Chromium verification.");
      return;
    }

    const proposal = readProposalFromForm();
    els.btnRunBoth.disabled = true;
    els.btnRunAllThree.disabled = true;
    els.verdictsSection.classList.remove("hidden");
    els.runStatus.textContent = "Chromium is checking where the clicks land…";

    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmed: true,
          caseId: state.activeCaseId,
          proposal,
          variants,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showNotice(els.verifyError, data.error || "Browser verification failed.");
        els.runStatus.textContent = "Verification error";
        return;
      }

      renderVerdicts(data.results, data.caseMeta || getActiveCase());
      els.runStatus.textContent = `Chromium checked ${data.results.length} versions of the reproduction. Compare which clicks reach the control.`;

      await fetchPlaywrightExport(proposal);
      els.patchExportSection.classList.remove("hidden");
      els.verdictsSection.scrollIntoView({ block: "nearest" });
    } catch {
      showNotice(els.verifyError, "Network error calling /api/verify.");
      els.runStatus.textContent = "Verification error";
    } finally {
      els.btnRunBoth.disabled = false;
      els.btnRunAllThree.disabled = false;
    }
  }

  els.btnRunBoth.addEventListener("click", () => runVerification(["broken", "fixed"]));
  els.btnRunAllThree.addEventListener("click", () => runVerification(["broken", "fixed", "missing"]));
  els.btnExportPw.addEventListener("click", async () => {
    await fetchPlaywrightExport(readProposalFromForm());
    els.patchExportSection.classList.remove("hidden");
    els.patchExportSection.scrollIntoView({ block: "nearest" });
  });

  els.btnCopyPw.addEventListener("click", async () => {
    if (!state.lastExportCode) return;
    await navigator.clipboard.writeText(state.lastExportCode);
    els.btnCopyPw.textContent = "Copied";
    setTimeout(() => {
      els.btnCopyPw.textContent = "Copy";
    }, 1400);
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
