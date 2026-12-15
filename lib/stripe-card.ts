import { clientIntake } from "@/lib/client-intake";
import { stripeClient } from "@/lib/integrations/stripe-client";
import { stripeConfig } from "@/lib/integrations/stripe-connect";
import { connectedRequest, ensureStripeCustomer, makeDefaultStripeCard } from "@/lib/integrations/stripe-invoicing";
import { getStore } from "@/lib/store";
import type { Profile, ProfileUpdate } from "@/lib/types";

function patch(profile: Profile, intake: Profile["intake"]): ProfileUpdate {
  return {
    name: profile.name,
    phone: profile.phone,
    address: profile.address,
    city: profile.city,
    state: profile.state,
    zip: profile.zip,
    taxpayerType: profile.taxpayerType,
    filingTypes: profile.filingTypes,
    spouseName: profile.spouseName,
    taxYears: profile.taxYears,
    intake,
  };
}

export async function startCardSetup(profile: Profile, origin: string): Promise<string | null> {
  const config = await stripeConfig();
  if (!config) return null;
  const customer = await ensureStripeCustomer(config.accountId, { id: profile.id, email: profile.email, name: profile.name });
  const session = await stripeClient().checkout.sessions.create(
    {
      mode: "setup",
      currency: "usd",
      customer,
      success_url: `${origin}/api/stripe/setup/return?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/portal/signatures`,
      metadata: { profileId: profile.id },
    },
    connectedRequest(config.accountId),
  );
  await getStore().updateProfile(profile.id, patch(profile, { ...clientIntake(profile), stripeCustomerId: customer }));
  return session.url;
}

export async function saveCardFromSession(sessionId: string, profileId: string): Promise<string | null> {
  const config = await stripeConfig();
  if (!config || !sessionId.startsWith("cs_")) return null;
  const session = await stripeClient().checkout.sessions.retrieve(
    sessionId,
    { expand: ["setup_intent.payment_method"] },
    connectedRequest(config.accountId),
  );
  if (session.metadata?.profileId !== profileId) return null;
  const customer = typeof session.customer === "string" ? session.customer : session.customer?.id ?? null;
  const intent = session.setup_intent;
  const method = intent && typeof intent !== "string" ? intent.payment_method : null;
  if (!customer || !method || typeof method === "string") return null;
  const cardLast4 = method.card?.last4 ?? null;
  if (!cardLast4 || !/^\d{4}$/.test(cardLast4)) return null;
  await makeDefaultStripeCard(config.accountId, customer, method.id);
  const store = getStore();
  const profile = await store.getProfile(profileId);
  if (!profile) return null;
  await store.updateProfile(profile.id, patch(profile, { ...clientIntake(profile), cardLast4, stripeCustomerId: customer }));
  return cardLast4;
}
