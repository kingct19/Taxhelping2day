import Stripe from "stripe";

export const stripeApiVersion = "2026-11-18.endive";

let client: Stripe | null = null;

export function stripeSecretKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key || null;
}

export function stripeClient(): Stripe {
  if (client) return client;
  const key = stripeSecretKey();
  if (!key) throw new Error("Stripe is not set up on this server.");
  client = new Stripe(key, {
    apiVersion: stripeApiVersion,
    maxNetworkRetries: 2,
    timeout: 10_000,
    appInfo: { name: "TaxHelping2Day" },
  });
  return client;
}

export function stripeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Stripe.errors.StripeError) return error.message || fallback;
  if (error instanceof Error) return error.message || fallback;
  return fallback;
}
