import type Stripe from "stripe";
import { handleStripeEvent } from "@/lib/integrations/stripe-billing";
import { stripeClient } from "@/lib/integrations/stripe-client";
import { stripeWebhookSecret } from "@/lib/integrations/stripe-connect";
import { reportError } from "@/lib/monitoring";

export async function POST(request: Request) {
  const secret = await stripeWebhookSecret();
  const signature = request.headers.get("stripe-signature");
  if (!secret) return new Response("Stripe webhooks are not configured.", { status: 503 });
  if (!signature) return new Response("Missing signature.", { status: 400 });
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(body, signature, secret);
  } catch {
    return new Response("Invalid signature.", { status: 400 });
  }
  try {
    const outcome = await handleStripeEvent(event);
    return Response.json({ received: true, outcome });
  } catch (error) {
    reportError("Stripe webhook failed", error);
    return new Response("Could not process the event.", { status: 500 });
  }
}
