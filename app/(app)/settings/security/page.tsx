import { RolesAccessEditor } from "@/components/settings/roles-access-editor";
import { SignInMethodsEditor } from "@/components/settings/sign-in-methods-editor";
import { SettingsField, SettingsSection } from "@/components/settings/settings-section";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { effectiveAccess } from "@/lib/access";
import { clerkDirectoryByEmail } from "@/lib/clerk-photos";
import { requireSettingsPage } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { isActiveStaff } from "@/lib/teammates";

export const dynamic = "force-dynamic";

const tabs = ["access", "sign-in", "data"] as const;
type SecurityTab = (typeof tabs)[number];

function chosenTab(value: string | undefined): SecurityTab {
  return tabs.find((tab) => tab === value) ?? "access";
}

export default async function SecuritySettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireSettingsPage();
  const query = await searchParams;
  const store = getStore();
  const [methods, profiles, defaults] = await Promise.all([store.getSignInMethods(), store.listProfiles(), store.getDefaultStaffAccess()]);
  const staff = profiles.filter((person) => isActiveStaff(person));
  const { names } = await clerkDirectoryByEmail(staff.map((person) => person.email));
  const people = staff
    .map((person) => ({ id: person.id, name: person.name.trim() || names.get(person.email.toLowerCase()) || "", email: person.email, staffRank: person.staffRank, access: effectiveAccess(person) }))
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));

  return (
    <SettingsFrame title="Security" description="What each role and teammate can see, how people sign in, and how files are kept.">
      <Tabs defaultValue={chosenTab(query.tab)}>
        <TabsList variant="line" className="h-12 w-full justify-start gap-6">
          <TabsTrigger value="access">Roles and access</TabsTrigger>
          <TabsTrigger value="sign-in">Sign-in</TabsTrigger>
          <TabsTrigger value="data">Data</TabsTrigger>
        </TabsList>
        <TabsContent value="access" className="pt-6">
          <RolesAccessEditor people={people} defaults={defaults} />
        </TabsContent>
        <TabsContent value="sign-in" className="pt-6">
          <SignInMethodsEditor methods={methods} />
        </TabsContent>
        <TabsContent value="data" className="pt-6">
          <SettingsSection title="Client files" description="What stays with the practice.">
            <SettingsField id="sec-tax-id" label="Taxpayer IDs" value="Encrypted" hint="The desk shows the last four digits to teammates with Identity access. The full number is not shown on these pages." />
            <SettingsField id="sec-docs" label="Documents" value="Kept on the file" hint="Uploads are not sent to a model. Staff open them only with Documents access." />
          </SettingsSection>
        </TabsContent>
      </Tabs>
    </SettingsFrame>
  );
}
