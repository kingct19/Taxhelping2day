import { clientIntake } from "@/lib/client-intake";
import { getStore } from "@/lib/store";
import type { Profile, ProfileUpdate } from "@/lib/types";

function stripeKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key || null;
}

export function stripeConfigured(): boolean {
  return Boolean(stripeKey());
}

async function stripeForm(path: string, body: URLSearchParams): Promise<unknown> {
  const key = stripeKey();
  if (!key) throw new Error("Stripe is not connected.");
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = await response.json() as { error?: { message?: string } };
  if (!response.ok) throw new Error(payload.error?.message || "Stripe could not start the card setup.");
  return payload;
}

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
  if (!stripeKey()) return null;
  const intake = clientIntake(profile);
  let customer = intake.stripeCustomerId;
  if (!customer) {
    const created = await stripeForm("customers", new URLSearchParams({
      email: profile.email,
      name: profile.name,
      "metadata[profileId]": profile.id,
    })) as { id?: string };
    customer = created.id ?? null;
  }
  if (!customer) return null;
  const session = await stripeForm("checkout/sessions", new URLSearchParams({
    mode: "setup",
    customer,
    success_url: `${origin}/api/stripe/setup/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/portal/signatures`,
    "metadata[profileId]": profile.id,
  })) as { url?: string };
  await getStore().updateProfile(profile.id, patch(profile, { ...intake, stripeCustomerId: customer }));
  return session.url ?? null;
}

export async function saveCardFromSession(sessionId: string, profileId: string): Promise<string | null> {
  const key = stripeKey();
  if (!key || !sessionId.startsWith("cs_")) return null;
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=setup_intent.payment_method`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!response.ok) return null;
  const session = await response.json() as {
    metadata?: { profileId?: string };
    customer?: string;
    setup_intent?: { payment_method?: { card?: { last4?: string } } };
  };
  if (session.metadata?.profileId && session.metadata.profileId !== profileId) return null;
  const cardLast4 = session.setup_intent?.payment_method?.card?.last4 ?? null;
  if (!cardLast4 || !/^\d{4}$/.test(cardLast4)) return null;
  const store = getStore();
  const profile = await store.getProfile(profileId);
  if (!profile) return null;
  const intake = clientIntake(profile);
  await store.updateProfile(profile.id, patch(profile, {
    ...intake,
    cardLast4,
    stripeCustomerId: typeof session.customer === "string" ? session.customer : intake.stripeCustomerId,
  }));
  return cardLast4;
}
