import Link from "next/link";
import { InviteButtons } from "@/components/settings/invite-buttons";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { TeammateBadges, TeammateEditor } from "@/components/settings/teammate-editor";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { isOwnerOrAdmin } from "@/lib/access";
import { resendInvite } from "@/lib/actions";
import { requireSettingsPage } from "@/lib/auth";
import { clerkDirectoryByEmail, shownAvatar } from "@/lib/clerk-photos";
import { inviteDescription } from "@/lib/sign-in-methods";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

function initials(name: string, email: string) {
  const source = name.trim() || email;
  return source
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function TeammatesPage() {
  const current = await requireSettingsPage();
  const store = getStore();
  const [profiles, methods] = await Promise.all([store.listProfiles(), store.getSignInMethods()]);
  const { photos, names, joined } = await clerkDirectoryByEmail(profiles.map((profile) => profile.email));
  const owner = current.staffRank === "owner";
  const people = profiles
    .filter((profile) => profile.role === "staff")
    .map((person) => ({
      id: person.id,
      name: person.name.trim() || names.get(person.email.toLowerCase()) || "",
      email: person.email,
      avatar: shownAvatar(person.id, person.avatarPath, person.email, photos),
      staffRank: person.staffRank,
      staffStatus: person.staffStatus,
      pending: !joined?.has(person.email.toLowerCase()),
    }));
  const columns = owner ? "lg:grid-cols-[minmax(0,1fr)_8rem_8rem_5rem]" : "lg:grid-cols-[minmax(0,1fr)_8rem_8rem]";

  return (
    <SettingsFrame
      title="Teammates"
      description={`${people.length} ${people.length === 1 ? "person" : "people"} on this desk`}
      action={<InviteButtons allowTeammate={owner} clientDescription={inviteDescription("client", methods)} teammateDescription={inviteDescription("staff", methods)} />}
    >
      <Card>
        <CardContent>
          <ul>
            <li className={`hidden items-center gap-3 border-b px-1 pb-2 text-xs text-muted-foreground lg:grid ${columns}`}>
              <span>Teammate</span>
              <span>Role</span>
              <span>Status</span>
              {owner ? <span>Access</span> : null}
            </li>
            {people.map((person) => {
              const photo = person.avatar;
              return (
              <li key={person.id} className="border-b py-3 last:border-b-0">
                <div className={`grid items-center gap-3 ${columns}`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="size-9">
                      {photo ? <AvatarImage src={photo} alt="" /> : null}
                      <AvatarFallback className="text-xs">{initials(person.name, person.email)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {person.name.trim() || "Staff"}
                        {person.email === current.email ? <span className="ml-2 text-xs font-normal text-muted-foreground">(You)</span> : null}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{person.email}</p>
                    </div>
                  </div>
                  <TeammateBadges staffRank={person.staffRank} staffStatus={person.staffStatus} />
                  {owner ? (
                    <div className="grid justify-items-start gap-2">
                      {person.id === current.id ? null : <TeammateEditor person={person} />}
                      {person.id !== current.id && person.pending && person.staffStatus === "active" ? (
                        <ActionForm action={resendInvite.bind(null, person.id)} className="grid gap-1">
                          <SubmitButton variant="ghost" size="sm" pendingLabel="Sending…">Resend invite</SubmitButton>
                        </ActionForm>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </li>
              );
            })}
          </ul>
          {isOwnerOrAdmin(current) ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Owners and admins see every client file. Choose what each Staff teammate can see in{" "}
              <Link href="/settings/security?tab=access" className="underline">Roles and access</Link>.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </SettingsFrame>
  );
}
