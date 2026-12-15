import { ServiceEngagementForm } from "@/components/portal/service-engagement-form";
import { currentFilingYear } from "@/lib/automations";
import { requireProfile } from "@/lib/auth";
import { emptyServiceChoices } from "@/lib/return-desk";
import { presentServiceCards } from "@/lib/service-cards";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AddServicePage() {
  const profile = await requireProfile("client");
  const store = getStore();
  const catalog = await store.getFilingCatalog();
  const cards = presentServiceCards(catalog.serviceCards, catalog.rates);
  const year = currentFilingYear();
  const filingTypes = catalog.types.filter((type) => !type.retired).map((type) => ({ id: type.id, label: type.label, form: type.form }));
  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <header className="grid gap-1">
        <h1 className="font-serif text-3xl">Add a service</h1>
        <p className="text-sm text-muted-foreground">Choose the services first. The next step confirms the information already on file.</p>
      </header>
      <ServiceEngagementForm
        year={year}
        years={[year + 1, year, year - 1, year - 2]}
        entity={profile.name}
        who={profile.taxpayerType === "nonprofit" ? "organization" : profile.taxpayerType === "business" ? "business" : "person"}
        identity={{ name: profile.name, phone: profile.phone, address: profile.address, city: profile.city, state: profile.state, zip: profile.zip, taxIdOnFile: Boolean(profile.taxIdLast4) }}
        services={[]}
        choices={emptyServiceChoices()}
        cards={cards}
        filingTypes={filingTypes}
      />
    </div>
  );
}
