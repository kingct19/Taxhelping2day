import { AvatarEditor } from "@/components/portal/avatar-editor";
import { DataWizard } from "@/components/portal/data-wizard";
import { ProfileForm } from "@/components/profile-form";
import { saveClientData } from "@/lib/actions";
import { requireProfile } from "@/lib/auth";
import { clientIntake, filingStatusLabel } from "@/lib/client-intake";
import { dataWizardPlan } from "@/lib/data-wizard";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const profile = await requireProfile("client");
  const store = getStore();
  const catalog = await store.getFilingCatalog();
  const selected = profile.filingTypes ?? [profile.taxpayerType];
  const options = catalog.types
    .filter((type) => !type.retired || selected.includes(type.id))
    .map((type) => ({ id: type.id, label: type.label, form: type.form }));
  const chosen = options.filter((option) => selected.includes(option.id));
  const individual = chosen.some((option) => option.id === "individual" || option.form.replace(/\D/g, "").startsWith("1040")) || profile.taxpayerType === "individual";
  const business = chosen.some((option) => option.id === "business" || /1120|1065/.test(option.form)) || profile.taxpayerType === "business";
  const intake = clientIntake(profile);
  const steps = dataWizardPlan({ individual, business, returning: false });
  const summary = [
    profile.name ? `Name on file: ${profile.name}` : "Name is still blank.",
    intake.filingStatus ? `Filing status on file: ${filingStatusLabel(intake.filingStatus)}` : null,
    profile.spouseName ? `Spouse on file: ${profile.spouseName}` : null,
    intake.dependents.length ? `Dependents on file: ${intake.dependents.length}` : null,
    intake.legalName ? `Business on file: ${intake.legalName}` : null,
  ].flatMap((line) => (line ? [line] : []));
  const src = profile.avatarPath ? `/files/avatars/${profile.id}?v=${encodeURIComponent(profile.avatarPath)}` : null;
  return (
    <div className="grid gap-5">
      <header className="grid gap-1">
        <h1 className="font-serif text-3xl">Profile</h1>
        <p className="text-sm text-muted-foreground">Your data form is filled in from what the firm already has. Change an answer here if it is out of date. Taxpayer ID stays encrypted, and only the last four digits are shown.</p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="rounded-xl bg-card px-4 py-4 ring-1 ring-foreground/10">
          <h2 className="mb-4 text-sm font-medium">Data form</h2>
          <DataWizard
            action={saveClientData}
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
            intro="These are the answers on your data form. Change what is different, then save. Leave a saved number blank to keep the last four digits."
            reviewTitle="Save your data form"
            reviewDetail="Use Back to change an answer, then save. This updates the information the firm has for you."
          />
        </section>
        <div className="grid gap-5">
          <section className="rounded-xl bg-card px-4 py-4 ring-1 ring-foreground/10">
            <h2 className="mb-3 text-sm font-medium">Photo</h2>
            <AvatarEditor name={profile.name || profile.email} src={src} />
          </section>
          <ProfileForm profile={profile} options={options} />
        </div>
      </div>
    </div>
  );
}
