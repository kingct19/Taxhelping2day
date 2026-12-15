import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";

const handleStripeEvent = vi.hoisted(() => vi.fn(async () => "processed"));

vi.mock("@/lib/integrations/stripe-billing", () => ({ handleStripeEvent }));

const secret = "whsec_test_secret";
process.env.STRIPE_SECRET_KEY = "sk_test_placeholder";
process.env.STRIPE_WEBHOOK_SECRET = secret;

const { POST } = await import("@/app/api/stripe/webhook/route");

const payload = JSON.stringify({ id: "evt_1", object: "event", type: "invoice.paid", account: "acct_firm", data: { object: { id: "in_1" } } });

function post(body: string, signature: string | null): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (signature) headers.set("stripe-signature", signature);
  return new Request("http://localhost/api/stripe/webhook", { method: "POST", body, headers });
}

beforeEach(() => handleStripeEvent.mockClear());

describe("Stripe webhook route", () => {
  it("accepts a correctly signed event", async () => {
    const signature = new Stripe("sk_test_placeholder").webhooks.generateTestHeaderString({ payload, secret });
    const response = await POST(post(payload, signature));
    expect(response.status).toBe(200);
    expect(handleStripeEvent).toHaveBeenCalledWith(expect.objectContaining({ id: "evt_1", type: "invoice.paid" }));
  });

  it("rejects a tampered or unsigned body", async () => {
    const signature = new Stripe("sk_test_placeholder").webhooks.generateTestHeaderString({ payload, secret });
    expect((await POST(post(payload.replace("in_1", "in_2"), signature))).status).toBe(400);
    expect((await POST(post(payload, null))).status).toBe(400);
    expect(handleStripeEvent).not.toHaveBeenCalled();
  });
});
