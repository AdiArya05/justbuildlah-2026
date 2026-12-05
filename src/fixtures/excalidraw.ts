import { FixtureVariant } from "../schema";

/**
 * Self-contained reduced reproduction of Excalidraw open issue #10863
 * (https://github.com/excalidraw/excalidraw/issues/10863).
 *
 * Recreates the measured 5 Dec 1280x720 geometry locally with zero external dependencies:
 * - Preferences menu: [241.5, 301, 274.765625, 411]
 * - Toolbar hints button: [249.5, 672, 258.765625, 32]
 * - Hex picker dialog (fixed Radix wrapper z-index 100): [257.5, 630, 208, 90]
 *
 * Patched variant applies the named CSS policy class `.patch-reposition-hex-picker`
 * which places the picker beside the Preferences menu (clamped inside viewport bounds)
 * while keeping both Toolbar hints and the Hex color input fully interactive.
 */
export function renderExcalidrawFixtureHtml(variant: FixtureVariant): string {
  const isFixed = variant === "fixed";
  const isMissing = variant === "missing";
  const bodyPolicyClass = isFixed ? "patch-reposition-hex-picker" : "unpatched-overlap";
  const variantLabel = isFixed
    ? "Patched (.patch-reposition-hex-picker)"
    : isMissing
      ? "Missing state (Preferences closed)"
      : "Unpatched (Repro of #10863)";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Excalidraw #10863 Reduced Reproduction (${variant})</title>
  <style>
    :root {
      --canvas-bg: #ffffff;
      --surface: #ffffff;
      --ink: #1e1e1e;
      --muted: #6b7280;
      --border: #e5e7eb;
      --accent: #6965db;
      --accent-soft: #eeedfb;
      /* Measured geometry from 5 Dec 1280x720 observation */
      --prefs-left: 241.5px;
      --prefs-top: 301px;
      --prefs-width: 274.765625px;
      --prefs-height: 411px;
      --picker-left: 257.5px;
      --picker-top: 630px;
      --picker-width: 208px;
      --picker-height: 90px;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--canvas-bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }

    .canvas-stage {
      position: fixed;
      inset: 0;
      background-color: var(--canvas-bg);
      background-image: radial-gradient(rgba(15, 23, 42, 0.08) 1px, transparent 1px);
      background-size: 20px 20px;
      transition: background-color 120ms ease;
    }

    /* Minimal Excalidraw-like top chrome */
    .top-bar {
      position: fixed;
      top: 16px;
      left: 16px;
      right: 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      pointer-events: none;
      z-index: 20;
    }

    .hamburger-btn {
      pointer-events: auto;
      width: 36px;
      height: 36px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #ececf4;
      color: var(--ink);
      display: grid;
      place-items: center;
      font-size: 16px;
      cursor: pointer;
    }

    .toolbar-island {
      pointer-events: auto;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 6px 12px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
      display: flex;
      gap: 10px;
      align-items: center;
      font-size: 12px;
      color: #4b5563;
    }

    .tool-chip {
      padding: 4px 8px;
      border-radius: 6px;
      background: #f3f4f6;
      font-weight: 500;
    }

    .tool-chip.active {
      background: var(--accent-soft);
      color: var(--accent);
    }

    .fixture-ribbon {
      pointer-events: auto;
      font-size: 11px;
      padding: 5px 10px;
      border-radius: 8px;
      background: #fafafa;
      border: 1px solid var(--border);
      color: #4b5563;
    }

    /* Primary Hamburger Dropdown Menu */
    .main-menu {
      position: fixed;
      left: 16px;
      top: 60px;
      width: 218px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.08);
      padding: 8px;
      z-index: 30;
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 13px;
    }

    .menu-row {
      height: 32px;
      padding: 0 10px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: #27272a;
    }

    .menu-row.active-trigger {
      background: var(--accent-soft);
      color: #3730a3;
      font-weight: 500;
    }

    .menu-sep {
      height: 1px;
      background: var(--border);
      margin: 6px 2px;
    }

    .bg-section {
      padding: 6px 8px 4px;
    }

    .bg-label {
      font-size: 11px;
      color: var(--muted);
      margin-bottom: 6px;
      font-weight: 500;
    }

    .swatch-row {
      display: flex;
      gap: 6px;
      align-items: center;
    }

    .swatch {
      width: 22px;
      height: 22px;
      border-radius: 5px;
      border: 1px solid #d4d4d8;
    }

    .swatch-hex-trigger {
      width: 24px;
      height: 24px;
      border-radius: 5px;
      border: 2px solid var(--accent);
      background: var(--canvas-bg);
      cursor: pointer;
    }

    /* Preferences Submenu — exact measured rect [241.5, 301, 274.765625, 411] */
    .preferences-menu {
      position: fixed;
      left: var(--prefs-left);
      top: var(--prefs-top);
      width: var(--prefs-width);
      height: var(--prefs-height);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.1);
      padding: 8px;
      z-index: 40;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
    }

    .pref-header {
      height: 27px;
      padding: 0 8px;
      display: flex;
      align-items: center;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
    }

    .pref-item {
      width: 258.765625px;
      height: 32px;
      margin-top: 4px;
      padding: 0 10px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: var(--ink);
      font-family: inherit;
      font-size: 13px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      text-align: left;
      cursor: pointer;
    }

    .pref-item:hover {
      background: #f4f4f5;
    }

    .pref-item[aria-checked="true"] {
      background: #f0fdf4;
      color: #14532d;
    }

    .pref-label {
      pointer-events: auto;
    }

    .pref-switch {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
      background: #f4f4f5;
      color: #52525b;
      border: 1px solid #e4e4e7;
    }

    .pref-item[aria-checked="true"] .pref-switch {
      background: #16a34a;
      color: #ffffff;
      border-color: #16a34a;
    }

    /* Pin Snap to midpoints and Toolbar hints to exact measured coordinates inside 411px panel
       accounting for the 1px border on .preferences-menu:
       Panel top=301 + 1px border = 302 -> top: 370px places Toolbar hints at exact y=672, x=249.5. */
    .pref-snap-midpoints {
      position: absolute;
      left: 7px;
      top: 334px;
      margin-top: 0;
    }

    .pref-toolbar-hints {
      position: absolute;
      left: 7px;
      top: 370px;
      margin-top: 0;
    }

    /* Radix-style fixed hex picker wrapper — exact measured rect [257.5, 630, 208, 90] at z-index 100 */
    .hex-picker-wrapper {
      position: fixed;
      left: var(--picker-left);
      top: var(--picker-top);
      width: var(--picker-width);
      height: var(--picker-height);
      z-index: 100;
    }

    /* Named CSS fix policy: place picker beside Preferences panel and clamp inside viewport bounds */
    body.patch-reposition-hex-picker .hex-picker-wrapper {
      left: clamp(16px, calc(var(--prefs-left) + var(--prefs-width) + 12px), calc(100vw - var(--picker-width) - 16px));
      top: clamp(16px, var(--picker-top), calc(100vh - var(--picker-height) - 16px));
    }

    .hex-picker-dialog {
      width: 100%;
      height: 100%;
      background: #ffffff;
      border: 1px solid #d4d4d8;
      border-radius: 10px;
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16);
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .hex-picker-title {
      font-size: 11px;
      font-weight: 600;
      color: #52525b;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .hex-input-row {
      display: flex;
      align-items: center;
      gap: 6px;
      border: 1px solid #d4d4d8;
      border-radius: 7px;
      padding: 4px 8px;
      background: #fafafa;
    }

    .hex-hash {
      font-size: 12px;
      color: #71717a;
      font-family: ui-monospace, SFMono-Regular, monospace;
    }

    .hex-input {
      width: 100%;
      border: none;
      outline: none;
      background: transparent;
      font-size: 13px;
      font-family: ui-monospace, SFMono-Regular, monospace;
      color: #18181b;
    }

    .hex-preview-dot {
      width: 16px;
      height: 16px;
      border-radius: 4px;
      border: 1px solid #d4d4d8;
      background: var(--canvas-bg);
      flex-shrink: 0;
    }

    .hex-helper {
      font-size: 10px;
      color: #71717a;
    }

    .canvas-status-note {
      position: fixed;
      right: 20px;
      bottom: 16px;
      font-size: 11px;
      color: #6b7280;
      background: rgba(255, 255, 255, 0.9);
      border: 1px solid var(--border);
      padding: 5px 10px;
      border-radius: 8px;
      z-index: 15;
    }
  </style>
</head>
<body class="${bodyPolicyClass}" data-variant="${variant}" data-case="excalidraw_10863">
  <div class="canvas-stage" id="canvas-stage" data-testid="canvas-stage"></div>

  <div class="top-bar">
    <button type="button" class="hamburger-btn" aria-label="Main menu">☰</button>
    <div class="toolbar-island" aria-label="Canvas toolbar">
      <span class="tool-chip active">Select</span>
      <span class="tool-chip">Rectangle</span>
      <span class="tool-chip">Diamond</span>
      <span class="tool-chip">Arrow</span>
      <span class="tool-chip">Text</span>
    </div>
    <div class="fixture-ribbon" data-testid="fixture-ribbon">${variantLabel}</div>
  </div>

  <nav class="main-menu" aria-label="Excalidraw menu" data-testid="main-menu">
    <div class="menu-row"><span>Open</span><span style="color:#9ca3af;font-size:11px">⌘O</span></div>
    <div class="menu-row"><span>Save to...</span></div>
    <div class="menu-row"><span>Export image...</span></div>
    <div class="menu-row"><span>Live collaboration...</span></div>
    <div class="menu-sep"></div>
    <div class="menu-row"><span>Find on canvas</span><span style="color:#9ca3af;font-size:11px">⌘F</span></div>
    <div class="menu-row"><span>Help</span><span style="color:#9ca3af;font-size:11px">?</span></div>
    <div class="menu-row"><span>Reset the canvas</span></div>
    <div class="menu-sep"></div>
    <div class="menu-row ${isMissing ? "" : "active-trigger"}" data-testid="preferences-trigger">
      <span>Preferences</span><span>›</span>
    </div>
    <div class="menu-sep"></div>
    <div class="bg-section">
      <div class="bg-label">Canvas background</div>
      <div class="swatch-row">
        <span class="swatch" style="background:#ffffff"></span>
        <span class="swatch" style="background:#f8f9fa"></span>
        <span class="swatch" style="background:#f5faff"></span>
        <span class="swatch" style="background:#fffce8"></span>
        <button type="button" class="swatch-hex-trigger" data-testid="canvas-bg-hex-btn" aria-label="Custom Canvas background hex"></button>
      </div>
    </div>
  </nav>

  ${
    isMissing
      ? ""
      : `
  <section class="preferences-menu" data-testid="preferences-menu" aria-label="Preferences">
    <div class="pref-header">Preferences</div>
    <button type="button" class="pref-item" role="switch" aria-checked="false">
      <span class="pref-label">Lock default sidebar</span>
      <span class="pref-switch">Off</span>
    </button>
    <button type="button" class="pref-item" role="switch" aria-checked="false">
      <span class="pref-label">Zen mode</span>
      <span class="pref-switch">Off</span>
    </button>
    <button type="button" class="pref-item" role="switch" aria-checked="false">
      <span class="pref-label">View mode</span>
      <span class="pref-switch">Off</span>
    </button>
    <button type="button" class="pref-item" role="switch" aria-checked="false">
      <span class="pref-label">Grid mode</span>
      <span class="pref-switch">Off</span>
    </button>
    <button type="button" class="pref-item" role="switch" aria-checked="false">
      <span class="pref-label">Objects snap mode</span>
      <span class="pref-switch">Off</span>
    </button>
    <button type="button" class="pref-item" role="switch" aria-checked="false">
      <span class="pref-label">Compact toolbar</span>
      <span class="pref-switch">Off</span>
    </button>
    <button type="button" class="pref-item" role="switch" aria-checked="false">
      <span class="pref-label">Invert arrows</span>
      <span class="pref-switch">Off</span>
    </button>
    <button type="button" class="pref-item" role="switch" aria-checked="false">
      <span class="pref-label">Show stats for nerds</span>
      <span class="pref-switch">Off</span>
    </button>

    <button
      type="button"
      class="pref-item pref-snap-midpoints"
      data-testid="snap-to-midpoints"
      role="switch"
      aria-checked="false"
      aria-label="Snap to midpoints"
    >
      <span class="pref-label">Snap to midpoints</span>
      <span class="pref-switch">Off</span>
    </button>

    <button
      type="button"
      id="toolbar-hints"
      class="pref-item pref-toolbar-hints"
      data-testid="toolbar-hints"
      role="switch"
      aria-checked="false"
      aria-label="Toolbar hints"
    >
      <span class="pref-label">Toolbar hints</span>
      <span class="pref-switch" data-testid="toolbar-hints-state">Off</span>
    </button>
  </section>
  `
  }

  <div class="hex-picker-wrapper" data-radix-popper-content-wrapper="true" data-testid="hex-picker-wrapper">
    <div class="hex-picker-dialog" role="dialog" aria-label="Hex picker" data-testid="hex-picker">
      <div class="hex-picker-title">
        <span>Canvas background</span>
        <span class="hex-preview-dot" id="hex-preview-dot"></span>
      </div>
      <div class="hex-input-row">
        <span class="hex-hash">HEX</span>
        <input
          type="text"
          id="hex-color-input"
          class="hex-input"
          data-testid="hex-color-input"
          aria-label="Hex color"
          value="#ffffff"
          maxlength="7"
        />
      </div>
      <div class="hex-helper" id="hex-helper">Custom canvas hex (z-index: 100)</div>
    </div>
  </div>

  <div class="canvas-status-note" data-testid="canvas-status-note">
    Canvas: <span id="canvas-hex-readout">#ffffff</span> · Toolbar hints: <span id="hints-readout">Off</span>
  </div>

  <script>
    (function () {
      var hintsBtn = document.getElementById("toolbar-hints");
      var hintsState = document.querySelector('[data-testid="toolbar-hints-state"]');
      var hintsReadout = document.getElementById("hints-readout");
      if (hintsBtn) {
        hintsBtn.addEventListener("click", function () {
          var next = hintsBtn.getAttribute("aria-checked") !== "true";
          hintsBtn.setAttribute("aria-checked", String(next));
          if (hintsState) hintsState.textContent = next ? "On" : "Off";
          if (hintsReadout) hintsReadout.textContent = next ? "On" : "Off";
        });
      }

      var hexInput = document.getElementById("hex-color-input");
      var dot = document.getElementById("hex-preview-dot");
      var readout = document.getElementById("canvas-hex-readout");
      if (hexInput) {
        hexInput.addEventListener("input", function () {
          var val = hexInput.value.trim();
          if (/^#[0-9a-fA-F]{6}$/.test(val)) {
            document.documentElement.style.setProperty("--canvas-bg", val);
            if (dot) dot.style.background = val;
            if (readout) readout.textContent = val.toLowerCase();
          }
        });
      }
    })();
  </script>
</body>
</html>`;
}
