import { getIntegrations, type IntegrationLink } from "@/lib/integrations/repository";

function linkRealm(link: IntegrationLink): string {
  return typeof link.meta.realmId === "string" ? link.meta.realmId : "";
}

export function forCompany(link: IntegrationLink | null, realmId: string): IntegrationLink | null {
  if (!link) return null;
  const realm = linkRealm(link);
  return !realm || realm === realmId ? link : null;
}

export function companyLinks(links: IntegrationLink[], realmId: string): IntegrationLink[] {
  return links.filter((link) => forCompany(link, realmId));
}

export async function retireCompanyLinks(previousRealmId: string): Promise<void> {
  const repo = getIntegrations();
  const links = await repo.listLinks("quickbooks");
  for (const link of links) {
    if (linkRealm(link)) continue;
    await repo.saveLink({ ...link, meta: { ...link.meta, realmId: previousRealmId } });
  }
}
