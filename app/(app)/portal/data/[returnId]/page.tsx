import Link from "next/link";
import { notFound } from "next/navigation";
import { DataWizard } from "@/components/portal/data-wizard";
import { saveReturnData } from "@/lib/actions";
import { requireProfile } from "@/lib/auth";
import { clientIntake, filingStatusLabel } from "@/lib/client-intake";
import { returnTypeName } from "@/lib/client-home";
import { dataFormIsReturning, dataWizardPlan, prefillIntake } from "@/lib/data-wizard";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ReturnDataFormPage({ params }: { params: Promise<{ returnId: string }> }) {
  const { returnId } = await params;
  const profile = await requireProfile("client");
  const store = getStore();
  const [returns, catalog] = await Promise.all([store.listTeamReturns(profile.id), store.getFilingCatalog()]);
  const item = returns.find((row) => row.id === returnId && row.profileId === profile.id && !row.archivedAt);
  if (!item) notFound();
  const intake = prefillIntake(profile, item.desk);
  const others = returns.filter((row) => row.profileId === profile.id && row.id !== item.id && !row.archivedAt);
  const marked = item.source === "returning" || clientIntake(profile).returningClient;
  const returning = dataFormIsReturning(clientIntake(profile), others.length, marked, Boolean(item.desk.dataFormSavedAt));
  const individual = item.taxpayerType !== "business";
  const business = item.taxpayerType === "business";
  const steps = dataWizardPlan({ individual, business, returning });
  const name = returnTypeName(item, catalog);
  const summary = [
    profile.name ? `Name on file: ${profile.name}` : "Name is still blank.",
    intake.filingStatus ? `Filing status on file: ${filingStatusLabel(intake.filingStatus)}` : null,
    profile.spouseName ? `Spouse on file: ${profile.spouseName}` : null,
    intake.dependents.length ? `Dependents on file: ${intake.dependents.length}` : null,
    intake.legalName ? `Business on file: ${intake.legalName}` : null,
  ].flatMap((line) => (line ? [line] : []));

  return (
    <div className="grid gap-5">
      <header className="grid gap-1">
        <p className="text-sm text-muted-foreground">
          <Link href={`/portal/documents?return=${item.id}`} className="underline">Back to this return</Link>
        </p>
        <h1 className="font-serif text-3xl">Data form</h1>
        <p className="text-sm text-muted-foreground">{item.taxYear} {name.label}. This form belongs to this return.</p>
      </header>
      <DataWizard
        action={saveReturnData}
        returnId={item.id}
        cancelHref={`/portal/documents?return=${item.id}`}
        steps={steps}
        intake={intake}
        individual={individual}
        name={profile.name}
        phone={profile.phone}
        address={profile.address}
        city={profile.city}
        state={profile.state}
        zip={profile.zip}
        spouseName={profile.spouseName}
        taxIdLast4={profile.taxIdLast4}
        taxIdLabel={individual ? "Social Security number" : "EIN"}
        summary={summary.length ? summary : ["Nothing is on file yet."]}
        intro={returning || intake.dob || intake.filingStatus || intake.legalName
          ? "Answers already on file are filled in. Change only what is different for this return."
          : "These answers are saved on this return. A number left blank keeps the last four digits already on file."}
        reviewTitle="Save this return"
        reviewDetail="Use Back to change an answer, then save. This writes the data form for this return only."
      />
    </div>
  );
}
