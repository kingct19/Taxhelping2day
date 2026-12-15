import { ClientInbox } from "@/components/portal/client-inbox";
import { MarkSeen } from "@/components/portal/mark-seen";
import { requireProfile } from "@/lib/auth";
import { clerkPhotosByEmail, shownAvatar } from "@/lib/clerk-photos";
import { pickReturn, unreadFromStaff } from "@/lib/client-home";
import { firm } from "@/lib/firm";
import { replyExpectation, summarizeHours } from "@/lib/office-hours";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ return?: string }> }) {
  const { return: requested } = await searchParams;
  const profile = await requireProfile("client");
  const store = getStore();
  const [messages, returns, officeHours] = await Promise.all([
    store.listMessages(profile.id),
    store.listTeamReturns(profile.id),
    store.getOfficeHours(),
  ]);
  const own = returns.filter((item) => item.profileId === profile.id);
  const current = own.find((item) => item.id === requested) ?? pickReturn(own);
  const owner = current?.owner ? await store.getProfile(current.owner) : null;
  const photos = await clerkPhotosByEmail([profile.email, owner?.email ?? ""]);
  const conversation = messages.filter((message) => {
    if (message.kind === "note") return false;
    if (message.kind === "event" && message.documentId) return true;
    return !message.requestState;
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MarkSeen />
      <ClientInbox
        preparerName={owner?.name || firm.representative}
        preparerEmail={owner?.email || firm.email}
        firmName={firm.name}
        selfName={profile.name || "You"}
        preparerAvatar={owner ? shownAvatar(owner.id, owner.avatarPath, owner.email, photos) : null}
        selfAvatar={shownAvatar(profile.id, profile.avatarPath, profile.email, photos)}
        messages={conversation}
        unread={unreadFromStaff(messages)}
        reply={officeHours.saved ? { text: replyExpectation(officeHours.hours), lines: summarizeHours(officeHours.hours) } : null}
      />
    </div>
  );
}
