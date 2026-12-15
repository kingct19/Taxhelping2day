import { currentUser } from "@clerk/nextjs/server";
import { DeskShell } from "@/components/desk-shell";
import { isOwnerOrAdmin } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { avatarUrl } from "@/lib/avatar";
import { clerkPersonName } from "@/lib/clerk-photos";
import { firm } from "@/lib/firm";

export async function DeskFrame({
  side,
  unread = 0,
  children,
}: {
  side: "staff" | "client";
  unread?: number;
  children: React.ReactNode;
}) {
  const profile = await requireProfile();
  const account = await currentUser();
  const staff = side === "staff";
  const fullSettings = staff && isOwnerOrAdmin(profile);
  const name = profile.name.trim() || (account ? clerkPersonName(account) : "") || profile.email;
  return (
    <DeskShell
      side={side}
      unread={unread}
      fullSettings={fullSettings}
      account={{
        name,
        avatarUrl: avatarUrl(profile.id, profile.avatarPath) ?? account?.imageUrl ?? null,
        workspace: firm.name,
        profileHref: staff ? "/settings/profile" : "/portal/profile",
        settingsHref: !staff ? "/portal/settings" : fullSettings ? "/settings/general" : "/settings/profile",
      }}
    >
      {children}
    </DeskShell>
  );
}
