import { PriceListEditor } from "@/components/settings/price-list-editor";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PricingSettingsPage() {
  const catalog = await getStore().getFilingCatalog();

  return (
    <SettingsFrame layout="page" title="Price book" description="These cards and prices draft the estimate. Staff approve it before the client is asked to pay.">
      <PriceListEditor catalog={catalog} />
    </SettingsFrame>
  );
}
