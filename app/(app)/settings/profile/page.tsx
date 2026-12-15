import { currentUser } from "@clerk/nextjs/server";
import { AvatarEditor } from "@/components/portal/avatar-editor";
import { RepresentativeSignatureForm } from "@/components/settings/representative-signature-form";
import { StaffNameForm } from "@/components/settings/staff-name-form";
import { SettingsField, SettingsSection } from "@/components/settings/settings-section";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { isOwnerOrAdmin } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { clerkPersonName } from "@/lib/clerk-photos";
import { rankLabel, statusLabel } from "@/lib/teammates";

export const dynamic = "force-dynamic";

export default async function ProfileSettingsPage() {
  const profile = await requireProfile("staff");
  const account = await currentUser();
  const name = profile.name.trim() || (account ? clerkPersonName(account) : "");
  const photo = profile.avatarPath ? `/files/avatars/${profile.id}?v=${encodeURIComponent(profile.avatarPath)}` : null;
  const representativeSignature = isOwnerOrAdmin(profile) ? await getStore().readRepresentativeSignature() : null;

  return (
    <SettingsFrame title="Profile" description="How you appear on the desk.">
      <SettingsSection title="Your details" description="The name and email on the staff account you are signed in with.">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Photo</p>
          <AvatarEditor name={name || profile.email} src={photo} fallback={account?.imageUrl ?? null} />
        </div>
        <StaffNameForm name={name} />
        <SettingsField id="profile-email" label="Email" value={profile.email} />
        <SettingsField id="profile-role" label="Role" value={rankLabel(profile.staffRank)} />
        <SettingsField id="profile-status" label="Status" value={statusLabel(profile.staffStatus)} />
      </SettingsSection>
      {isOwnerOrAdmin(profile) ? (
        <SettingsSection title="Firm signature" description="The practice owner's signature. Form 2848 uses it, and Assignments can apply the same signature to documents the firm no longer signs one by one.">
          <RepresentativeSignatureForm saved={Boolean(representativeSignature)} />
        </SettingsSection>
      ) : null}
      <SettingsSection title="Sign-in" description="How this account gets back into the desk.">
        <SettingsField id="profile-method" label="Method" value="Email code" hint="There is no password on this account." />
      </SettingsSection>
    </SettingsFrame>
  );
}
