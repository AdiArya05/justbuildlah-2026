import fs from "fs";
import http from "http";
import path from "path";
import { chromium } from "playwright";
import { createApp } from "../app";
import { DEFAULT_VIEWPORT } from "../schema";

async function main() {
  const demoDir = path.resolve(__dirname, "..", "..", "public", "demo");
  const tmpVideoDir = path.resolve(__dirname, "..", "..", "tmp", "demo-video");
  fs.mkdirSync(demoDir, { recursive: true });
  fs.mkdirSync(tmpVideoDir, { recursive: true });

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

    // Brief top view (~500ms) so the mobile checkout context is clear.
    await page.waitForTimeout(500);

    // Smoothly scroll to the bottom in steps (~600ms) to show the Book button sliding behind the sticky footer.
    const maxScroll = await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight
    );
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      const targetY = Math.round((maxScroll * i) / steps);
      await page.evaluate((y: number) => window.scrollTo(0, y), targetY);
      await page.waitForTimeout(50);
    }

    // Ensure exact bottom scroll state, then capture screenshot and hold visibly for >= 2.5 seconds.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(200);

    const pngPath = path.join(demoDir, "broken-checkout-bug.png");
    await page.screenshot({ path: pngPath, type: "png", fullPage: false });

    // Hold the broken overlapping state visibly for 2.5 seconds (total held > 2.7s).
    await page.waitForTimeout(2500);

    await context.close();

    if (video) {
      const recordedPath = await video.path();
      const destWebm = path.join(demoDir, "broken-checkout-bug.webm");
      fs.copyFileSync(recordedPath, destWebm);
      fs.rmSync(tmpVideoDir, { recursive: true, force: true });

      const webmStats = fs.statSync(destWebm);
      const pngStats = fs.statSync(pngPath);
      console.log(
        JSON.stringify(
          {
            ok: true,
            demoVideo: destWebm,
            videoBytes: webmStats.size,
            demoScreenshot: pngPath,
            screenshotBytes: pngStats.size,
            viewport: DEFAULT_VIEWPORT,
            heldBugMs: 2700,
          },
          null,
          2
        )
      );
    } else {
      throw new Error("Playwright did not produce a video handle.");
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
