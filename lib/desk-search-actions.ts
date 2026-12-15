"use server";

import { requireProfile } from "@/lib/auth";
import { engagementName } from "@/lib/client-home";
import { getStore } from "@/lib/store";

export type DeskSearchHit = { href: string; label: string; group: string };

const hitLimit = 8;

function matches(needle: string, ...fields: (string | number | null | undefined)[]): boolean {
  return fields.some((field) => field !== null && field !== undefined && String(field).toLowerCase().includes(needle));
}

export async function searchDesk(query: string): Promise<DeskSearchHit[]> {
  await requireProfile("staff");
  const needle = String(query ?? "").trim().toLowerCase().slice(0, 100);
  if (needle.length < 2) return [];
  const store = getStore();
  const [profiles, returns, catalog] = await Promise.all([store.listProfiles(), store.listTeamReturns(), store.getFilingCatalog()]);
  const clients = new Map(profiles.filter((profile) => profile.role === "client").map((profile) => [profile.id, profile]));
  const clientHits = [...clients.values()]
    .filter((client) => matches(needle, client.name, client.email, client.phone, client.spouseName))
    .sort((left, right) => Number(Boolean(left.archivedAt)) - Number(Boolean(right.archivedAt)) || (left.name || left.email).localeCompare(right.name || right.email))
    .slice(0, hitLimit)
    .map((client) => ({
      href: `/contacts/${client.id}`,
      label: [client.name || client.email, client.archivedAt ? "(archived)" : ""].filter(Boolean).join(" "),
      group: "Clients",
    }));
  const returnHits = returns
    .flatMap((item) => {
      const client = clients.get(item.profileId);
      if (!client) return [];
      const name = engagementName(item, catalog);
      const who = client.name || client.email;
      if (!matches(needle, who, client.email, item.entity, item.taxYear, name.label, name.form)) return [];
      return [{ item, label: `${who} · ${item.taxYear} ${name.form || name.label}${item.entity ? ` · ${item.entity}` : ""}` }];
    })
    .sort((left, right) => Number(Boolean(left.item.archivedAt)) - Number(Boolean(right.item.archivedAt)) || right.item.taxYear - left.item.taxYear || left.label.localeCompare(right.label))
    .slice(0, hitLimit)
    .map(({ item, label }) => ({ href: `/returns/${item.profileId}/${item.id}`, label, group: "Returns" }));
  return [...clientHits, ...returnHits];
}
