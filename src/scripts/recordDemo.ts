import fs from "fs";
import http from "http";
import path from "path";
import { Browser, chromium } from "playwright";
import { createApp } from "../app";
import { DEFAULT_VIEWPORT, EXCALIDRAW_VIEWPORT } from "../schema";

async function recordExcalidrawDemo(browser: Browser, port: number, demoDir: string) {
  const tmpVideoDir = path.resolve(__dirname, "..", "..", "tmp", "demo-video-excalidraw");
  fs.rmSync(tmpVideoDir, { recursive: true, force: true });
  fs.mkdirSync(tmpVideoDir, { recursive: true });

  const context = await browser.newContext({
    viewport: { ...EXCALIDRAW_VIEWPORT },
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    recordVideo: {
      dir: tmpVideoDir,
      size: { ...EXCALIDRAW_VIEWPORT },
    },
  });

  const page = await context.newPage();
  const video = page.video();

  await page.goto(`http://127.0.0.1:${port}/fixtures/excalidraw/broken`, {
    waitUntil: "networkidle",
  });
  await page.waitForTimeout(300);

  const pngPath = path.join(demoDir, "excalidraw-10863-bug.png");
  await page.screenshot({ path: pngPath, type: "png", fullPage: false });

  // Hold the visible overlap state clearly for >= 2.6 seconds while moving pointer over the intercepted region.
  await page.mouse.move(378, 688, { steps: 10 });
  await page.waitForTimeout(2600);

  await context.close();

  if (!video) {
    throw new Error("Playwright did not produce an Excalidraw video handle.");
  }

  const recordedPath = await video.path();
  const destWebm = path.join(demoDir, "excalidraw-10863-bug.webm");
  fs.copyFileSync(recordedPath, destWebm);
  fs.rmSync(tmpVideoDir, { recursive: true, force: true });

  return {
    demoVideo: destWebm,
    videoBytes: fs.statSync(destWebm).size,
    demoScreenshot: pngPath,
    screenshotBytes: fs.statSync(pngPath).size,
    viewport: EXCALIDRAW_VIEWPORT,
    heldBugMs: 2900,
  };
}

async function recordCheckoutDemo(browser: Browser, port: number, demoDir: string) {
  const tmpVideoDir = path.resolve(__dirname, "..", "..", "tmp", "demo-video-checkout");
  fs.rmSync(tmpVideoDir, { recursive: true, force: true });
  fs.mkdirSync(tmpVideoDir, { recursive: true });

  const context = await browser.newContext({
    viewport: { ...DEFAULT_VIEWPORT },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    recordVideo: {
      dir: tmpVideoDir,
      size: { ...DEFAULT_VIEWPORT },
    },
  });

  const page = await context.newPage();
  const video = page.video();

  await page.goto(`http://127.0.0.1:${port}/fixtures/checkout/broken`, {
    waitUntil: "networkidle",
  });

  await page.waitForTimeout(500);

  const maxScroll = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight
  );
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const targetY = Math.round((maxScroll * i) / steps);
    await page.evaluate((y: number) => window.scrollTo(0, y), targetY);
    await page.waitForTimeout(50);
  }

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(200);

  const pngPath = path.join(demoDir, "broken-checkout-bug.png");
  await page.screenshot({ path: pngPath, type: "png", fullPage: false });

  await page.waitForTimeout(2500);
  await context.close();

  if (!video) {
    throw new Error("Playwright did not produce a checkout video handle.");
  }

  const recordedPath = await video.path();
  const destWebm = path.join(demoDir, "broken-checkout-bug.webm");
  fs.copyFileSync(recordedPath, destWebm);
  fs.rmSync(tmpVideoDir, { recursive: true, force: true });

  return {
    demoVideo: destWebm,
    videoBytes: fs.statSync(destWebm).size,
    demoScreenshot: pngPath,
    screenshotBytes: fs.statSync(pngPath).size,
    viewport: DEFAULT_VIEWPORT,
    heldBugMs: 2700,
  };
}

async function main() {
  const demoDir = path.resolve(__dirname, "..", "..", "public", "demo");
  fs.mkdirSync(demoDir, { recursive: true });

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

  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });

  try {
    const excalidraw = await recordExcalidrawDemo(browser, port, demoDir);
    const checkoutPng = path.join(demoDir, "broken-checkout-bug.png");
    const checkoutWebm = path.join(demoDir, "broken-checkout-bug.webm");
    const forceAll = process.argv.includes("--all");
    const mobileCheckout =
      forceAll || !fs.existsSync(checkoutPng) || !fs.existsSync(checkoutWebm)
        ? await recordCheckoutDemo(browser, port, demoDir)
        : { preservedExisting: true, demoVideo: checkoutWebm, demoScreenshot: checkoutPng };
    console.log(JSON.stringify({ ok: true, excalidraw, mobileCheckout }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
