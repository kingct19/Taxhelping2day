import { notFound } from "next/navigation";
import { ServiceEngagementForm } from "@/components/portal/service-engagement-form";
import { requireProfile } from "@/lib/auth";
import { presentServiceCards } from "@/lib/service-cards";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function EditServicePage({ params }: { params: Promise<{ returnId: string }> }) {
  const { returnId } = await params;
  const profile = await requireProfile("client");
  const store = getStore();
  const item = (await store.listTeamReturns()).find((row) => row.id === returnId && row.profileId === profile.id);
  if (!item) notFound();
  const catalog = await store.getFilingCatalog();
  const cards = presentServiceCards(catalog.serviceCards, catalog.rates);
  const filingTypes = catalog.types.filter((type) => !type.retired || type.id === item.filingTypeId).map((type) => ({ id: type.id, label: type.label, form: type.form }));
  const currentType = filingTypes.find((type) => type.id === (item.filingTypeId || item.taxpayerType));
  const ordered = currentType ? [currentType, ...filingTypes.filter((type) => type.id !== currentType.id)] : filingTypes;
  const who = item.taxpayerType === "nonprofit" ? "organization" : item.taxpayerType === "business" ? "business" : "person";
  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <header className="grid gap-1">
        <h1 className="font-serif text-3xl">{item.taxYear} services</h1>
        <p className="text-sm text-muted-foreground">Add or change the services on this engagement. A tax return can be added here without opening a second file.</p>
      </header>
      <ServiceEngagementForm
        returnId={item.id}
        year={item.taxYear}
        years={[item.taxYear]}
        entity={item.entity}
        who={who}
        services={item.services}
        choices={item.desk.serviceChoices}
        cards={cards}
        filingTypes={ordered}
        lockIdentity
      />
    </div>
  );
}
