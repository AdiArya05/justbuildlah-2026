import { FixtureVariant } from "../schema";

export function renderCheckoutFixtureHtml(variant: FixtureVariant): string {
  const isBroken = variant === "broken";
  const isFixed = variant === "fixed";
  const isMissing = variant === "missing";

  const versionTag = isBroken
    ? "v1.4.2-rc1 (broken)"
    : isFixed
      ? "v1.4.3-patch (fixed)"
      : "v1.4.3-expired (missing state)";

  const badgeClass = isBroken
    ? "badge-broken"
    : isFixed
      ? "badge-fixed"
      : "badge-missing";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>Sentosa Harbour Stay — Mobile Checkout (${variant})</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      width: 100%;
      background: #f1f5f9;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }

    .checkout-shell {
      width: 100%;
      max-width: 480px;
      margin: 0 auto;
      background: #f8fafc;
      /* Exact same total document height in broken and fixed so scrollState="bottom" hits identical scrollY */
      height: 1080px;
      display: flex;
      flex-direction: column;
      position: relative;
    }

    .topbar {
      background: #0f172a;
      color: #f8fafc;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .topbar-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    .topbar-sub {
      font-size: 11px;
      color: #94a3b8;
      margin-top: 2px;
    }

    .version-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 4px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.2);
    }

    .badge-broken { background: #7f1d1d; color: #fecaca; }
    .badge-fixed { background: #14532d; color: #bbf7d0; }
    .badge-missing { background: #475569; color: #e2e8f0; }

    .content {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: ${isFixed ? "12px" : "14px"};
      flex: 1;
    }

    .card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 14px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }

    .card-eyebrow {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      margin-bottom: 6px;
    }

    .stay-title {
      font-size: 17px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 4px;
    }

    .stay-meta {
      font-size: 13px;
      color: #475569;
      line-height: 1.45;
    }

    .pill-row {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 10px;
    }

    .pill {
      font-size: 12px;
      font-weight: 600;
      background: #eff6ff;
      color: #1d4ed8;
      padding: 4px 10px;
      border-radius: 999px;
    }

    .field-grid {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 8px;
    }

    .field-label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: #334155;
      margin-bottom: 4px;
    }

    .field-box {
      width: 100%;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      font-size: 14px;
      color: #0f172a;
    }

    .price-row {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      color: #334155;
      padding: 5px 0;
    }

    .price-row.total {
      border-top: 1px solid #e2e8f0;
      margin-top: 6px;
      padding-top: 10px;
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
    }

    .policy-note {
      font-size: 12px;
      color: #475569;
      line-height: 1.5;
    }

    .cta-section {
      margin-top: auto;
      padding-top: 8px;
      /*
        Broken bug: insufficient bottom clearance (32px + 16px container padding = 48px) places
        the 54px Book button at viewport y = 742..796, so the 88px fixed sticky footer
        (viewport y = 756..844) covers ~74% of the button including its center and label.
        Fixed patch: 96px bottom clearance (+ 16px container padding = 112px) places the Book
        button at viewport y = 678..732 with 24px clean clearance above the sticky footer at
        the exact same viewport and scrollY.
      */
      padding-bottom: ${isFixed ? "96px" : "32px"};
    }

    .cta-caption {
      font-size: 12px;
      color: #475569;
      margin-bottom: 8px;
      text-align: center;
    }

    .book-btn {
      width: 100%;
      height: 54px;
      border: none;
      border-radius: 12px;
      background: #1d4ed8;
      color: #ffffff;
      font-size: 16px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 18px;
      cursor: pointer;
      box-shadow: 0 6px 14px rgba(29, 78, 216, 0.24);
    }

    .book-btn .btn-label {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    .book-btn .btn-price {
      font-size: 14px;
      font-weight: 600;
      background: rgba(255, 255, 255, 0.18);
      padding: 4px 10px;
      border-radius: 8px;
    }

    .missing-banner {
      margin-top: 24px;
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-radius: 14px;
      padding: 18px;
      text-align: center;
    }

    .missing-banner h2 {
      font-size: 16px;
      color: #92400e;
      margin-bottom: 6px;
    }

    .missing-banner p {
      font-size: 13px;
      color: #78350f;
      line-height: 1.5;
    }

    .sticky-footer {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      height: 88px;
      z-index: 50;
      background: rgba(255, 255, 255, 0.98);
      border-top: 1px solid #cbd5e1;
      box-shadow: 0 -6px 20px rgba(15, 23, 42, 0.12);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
    }

    .footer-total-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #64748b;
    }

    .footer-total-amount {
      font-size: 19px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }

    .footer-sub {
      font-size: 11px;
      color: #059669;
      font-weight: 600;
    }

    .footer-chip {
      background: #0f172a;
      color: #f8fafc;
      font-size: 12px;
      font-weight: 600;
      padding: 9px 12px;
      border-radius: 10px;
    }
  </style>
</head>
<body>
  <main class="checkout-shell" data-testid="checkout-shell" data-variant="${variant}">
    <header class="topbar">
      <div>
        <div class="topbar-title">Sentosa Harbour Stay</div>
        <div class="topbar-sub">Mobile Checkout · Step 2 of 2</div>
      </div>
      <span class="version-badge ${badgeClass}">${versionTag}</span>
    </header>

    <div class="content">
      <section class="card">
        <div class="card-eyebrow">Your Stay</div>
        <div class="stay-title">Harbour View King Suite</div>
        <div class="stay-meta">Fri 5 Dec – Sat 6 Dec · 1 night · 2 guests</div>
        <div class="pill-row">
          <span class="pill">Free cancellation</span>
          <span class="pill">Instant confirmation</span>
        </div>
      </section>

      ${
        isMissing
          ? `
      <section class="missing-banner" data-testid="missing-booking-state">
        <h2>Booking Hold Expired</h2>
        <p>Your temporary room hold timed out before checkout could complete. No Book CTA is currently rendered on this screen.</p>
      </section>
      `
          : `
      <section class="card">
        <div class="card-eyebrow">Guest Details</div>
        <div class="field-grid">
          <div>
            <span class="field-label">Primary guest</span>
            <div class="field-box">Mei Lin Tan</div>
          </div>
          <div>
            <span class="field-label">Confirmation email</span>
            <div class="field-box">meilin.tan@example.com</div>
          </div>
          <div>
            <span class="field-label">Arrival window</span>
            <div class="field-box">3:00 PM – 4:00 PM SGT</div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-eyebrow">Payment Method</div>
        <div class="field-box">Visa ending in 4242 · PayNow eligible</div>
      </section>

      <section class="card">
        <div class="card-eyebrow">Price Breakdown</div>
        <div class="price-row"><span>1 night × S$218</span><span>S$218</span></div>
        <div class="price-row"><span>Service charge &amp; GST</span><span>S$30</span></div>
        <div class="price-row total"><span>Total due today</span><span>S$248</span></div>
      </section>

      <section class="card">
        <div class="card-eyebrow">Cancellation Policy</div>
        <p class="policy-note">
          Cancel before 4 Dec 23:59 SGT for a full refund. Late cancellations incur one night's room charge.
        </p>
      </section>

      <section class="cta-section" data-testid="cta-section">
        <div class="cta-caption">Confirm reservation to lock in S$248 total</div>
        <button
          type="button"
          id="book-button"
          class="book-btn"
          data-testid="book-button"
          aria-label="Book"
        >
          <span class="btn-label">Book</span>
          <span class="btn-price">S$248</span>
        </button>
      </section>
      `
      }
    </div>
  </main>

  <footer class="sticky-footer" data-testid="sticky-footer" aria-label="Sticky Footer">
    <div>
      <div class="footer-total-label">Sticky Summary</div>
      <div class="footer-total-amount">S$248</div>
      <div class="footer-sub">Free cancellation · Tax included</div>
    </div>
    <div class="footer-chip" data-testid="sticky-footer-details">Price details</div>
  </footer>
</body>
</html>`;
}
