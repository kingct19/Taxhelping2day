import { describe, expect, it } from "vitest";
import {
  customerPayUrl,
  isStripeInvoiceStatus,
  portalStatusFromStripe,
  stripeLineItems,
  stripeLinesFingerprint,
  stripeProductFor,
} from "@/lib/integrations/rules";
import type { QuoteLine } from "@/lib/types";

function line(overrides: Partial<QuoteLine>): QuoteLine {
  return { key: "single1040", label: "1040 single", quantity: 1, unitCents: 25000, amountCents: 25000, source: "calculated", needsPrice: false, ...overrides };
}

describe("Stripe invoice lines", () => {
  it("sends each priced line from the price list", () => {
    const lines = stripeLineItems({
      amountCents: 31000,
      lines: [line({}), line({ key: "extraW2", label: "Each extra W-2", quantity: 3, unitCents: 2000, amountCents: 6000 })],
    }, "Tax preparation");
    expect(lines).toEqual([
      { key: "single1040", description: "1040 single", quantity: 1, unitCents: 25000 },
      { key: "extraW2", description: "Each extra W-2", quantity: 3, unitCents: 2000 },
    ]);
  });

  it("collapses a line to one unit when the staff price no longer matches the quantity", () => {
    const [only] = stripeLineItems({ amountCents: 5500, lines: [line({ key: "extraW2", quantity: 3, unitCents: 2000, amountCents: 5500 })] }, "Fee");
    expect(only).toMatchObject({ quantity: 1, unitCents: 5500 });
  });

  it("skips unpriced lines and falls back to a single fee", () => {
    expect(stripeLineItems({ amountCents: 0, lines: [line({ needsPrice: true, amountCents: 0 })] }, "Fee")).toEqual([]);
    expect(stripeLineItems({ amountCents: 9900, lines: [] }, "Tax preparation")).toEqual([
      { key: "fee", description: "Tax preparation", quantity: 1, unitCents: 9900 },
    ]);
  });

  it("changes the fingerprint when an amount changes", () => {
    const before = stripeLinesFingerprint(stripeLineItems({ amountCents: 25000, lines: [line({})] }, "Fee"));
    const after = stripeLinesFingerprint(stripeLineItems({ amountCents: 26000, lines: [line({ unitCents: 26000, amountCents: 26000 })] }, "Fee"));
    expect(before).not.toBe(after);
  });

  it("maps price-list keys to one product each", () => {
    expect(stripeProductFor("joint1040")).toEqual({ key: "joint1040", name: "1040 joint" });
    expect(stripeProductFor("late-fee")).toEqual({ key: "custom", name: "Other services" });
  });
});

describe("Stripe invoice status", () => {
  it("maps Stripe states to the portal invoice", () => {
    expect(portalStatusFromStripe("draft", 1000)).toBe("draft");
    expect(portalStatusFromStripe("open", 1000)).toBe("sent");
    expect(portalStatusFromStripe("open", 0)).toBe("paid");
    expect(portalStatusFromStripe("paid", 0)).toBe("paid");
    expect(portalStatusFromStripe("void", 1000)).toBeNull();
    expect(portalStatusFromStripe("uncollectible", 1000)).toBeNull();
  });

  it("rejects unknown statuses", () => {
    expect(isStripeInvoiceStatus("open")).toBe(true);
    expect(isStripeInvoiceStatus("deleted")).toBe(false);
  });
});

describe("customer pay links", () => {
  it("allows only QuickBooks and Stripe hosted pages over https", () => {
    expect(customerPayUrl("https://invoice.stripe.com/i/acct_1/test_abc")).toBe("https://invoice.stripe.com/i/acct_1/test_abc");
    expect(customerPayUrl("https://connect.intuit.com/pay/abc")).toBe("https://connect.intuit.com/pay/abc");
    expect(customerPayUrl("http://invoice.stripe.com/i/abc")).toBeNull();
    expect(customerPayUrl("https://invoice.stripe.com.evil.test/i/abc")).toBeNull();
    expect(customerPayUrl("javascript:alert(1)")).toBeNull();
    expect(customerPayUrl(42)).toBeNull();
  });
});
