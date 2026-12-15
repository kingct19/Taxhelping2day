import type Stripe from "stripe";
import { readStripeConfig, type StripeConfig } from "@/lib/integrations/config";
import { readOauthState, redirectUri, saveOauthState, writeConnection } from "@/lib/integrations/oauth";
import { getIntegrations } from "@/lib/integrations/repository";
import { stripeApiVersion, stripeClient } from "@/lib/integrations/stripe-client";
import { reportError } from "@/lib/monitoring";

const webhookEvents: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "account.application.deauthorized",
  "invoice.finalized",
  "invoice.sent",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.payment_action_required",
  "invoice.overdue",
  "invoice.voided",
  "invoice.marked_uncollectible",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
];

export async function stripeAuthorizeUrl(origin: string): Promise<string> {
  const state = await saveOauthState("stripe");
  return stripeClient().oauth.authorizeUrl({
    client_id: process.env.STRIPE_CONNECT_CLIENT_ID ?? "",
    response_type: "code",
    scope: "read_write",
    redirect_uri: redirectUri(origin, "stripe"),
    state,
    stripe_landing: "login",
  });
}

export async function finishStripe(origin: string, code: string, state: string): Promise<void> {
  await readOauthState(state, "stripe");
  const stripe = stripeClient();
  const token = await stripe.oauth.token({ grant_type: "authorization_code", code });
  const accountId = token.stripe_user_id;
  if (!accountId?.startsWith("acct_")) throw new Error("Stripe did not return an account.");
  const previous = readStripeConfig((await getIntegrations().readConnection("stripe"))?.config);
  const webhook = await registerStripeWebhook(origin, previous.webhookEndpointId);
  const account = await stripe.accounts.retrieve(accountId);
  const label = account.business_profile?.name || account.settings?.dashboard?.display_name || account.email || "Stripe";
  const config: StripeConfig = {
    accountId,
    livemode: token.livemode === true,
    daysUntilDue: previous.daysUntilDue,
    webhookEndpointId: webhook?.id ?? "",
  };
  await writeConnection({
    provider: "stripe",
    token: webhook?.secret ?? null,
    refresh: null,
    expiresAt: null,
    accountLabel: label,
    config,
    updatedAt: new Date().toISOString(),
  });
}

export function stripeWebhookUrl(origin: string): string | null {
  const url = new URL("/api/stripe/webhook", origin);
  if (url.protocol !== "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1") return null;
  return url.toString();
}

async function registerStripeWebhook(origin: string, previousId: string): Promise<{ id: string; secret: string } | null> {
  if (process.env.STRIPE_WEBHOOK_SECRET?.trim()) return null;
  const url = stripeWebhookUrl(origin);
  if (!url) return null;
  const stripe = stripeClient();
  try {
    const existing = await stripe.webhookEndpoints.list({ limit: 100 });
    for (const endpoint of existing.data) {
      if (endpoint.url === url || endpoint.id === previousId) await stripe.webhookEndpoints.del(endpoint.id);
    }
    const created = await stripe.webhookEndpoints.create({
      url,
      connect: true,
      enabled_events: webhookEvents,
      api_version: stripeApiVersion,
      description: "TaxHelping2Day invoice updates",
    });
    return created.secret ? { id: created.id, secret: created.secret } : null;
  } catch (error) {
    reportError("Stripe webhook registration failed", error);
    return null;
  }
}

export async function stripeWebhookSecret(): Promise<string | null> {
  const fromEnvironment = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (fromEnvironment) return fromEnvironment;
  return (await getIntegrations().readConnection("stripe"))?.token ?? null;
}

export async function stripeConfig(): Promise<StripeConfig | null> {
  const connection = await getIntegrations().readConnection("stripe");
  if (!connection) return null;
  const config = readStripeConfig(connection.config);
  return config.accountId ? config : null;
}

export async function requireStripeAccount(): Promise<StripeConfig> {
  const config = await stripeConfig();
  if (!config) throw new Error("Stripe is not connected.");
  return config;
}

export async function saveStripeDaysUntilDue(days: number): Promise<void> {
  const connection = await getIntegrations().readConnection("stripe");
  if (!connection) throw new Error("Stripe is not connected.");
  const config = readStripeConfig(connection.config);
  await writeConnection({
    ...connection,
    config: { ...config, daysUntilDue: days },
    updatedAt: new Date().toISOString(),
  });
}

export async function disconnectStripe(): Promise<void> {
  const config = await stripeConfig();
  if (config) {
    try {
      await stripeClient().oauth.deauthorize({ client_id: process.env.STRIPE_CONNECT_CLIENT_ID ?? "", stripe_user_id: config.accountId });
    } catch (error) {
      console.error(error);
    }
    await removeStripeWebhook(config.webhookEndpointId);
  }
  await getIntegrations().deleteConnection("stripe");
}

export async function removeStripeWebhook(endpointId: string): Promise<void> {
  if (!endpointId) return;
  try {
    await stripeClient().webhookEndpoints.del(endpointId);
  } catch (error) {
    console.error(error);
  }
}

export function stripeDashboardUrl(config: StripeConfig, path: string): string {
  const mode = config.livemode ? "" : "/test";
  return `https://dashboard.stripe.com/${config.accountId}${mode}${path}`;
}
