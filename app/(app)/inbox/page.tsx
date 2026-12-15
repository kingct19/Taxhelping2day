import { InboxView } from "@/components/inbox/inbox-view";
import type { InboxConversation, InboxDeskData } from "@/components/inbox/inbox-state";
import { effectiveAccess, withoutFileDetails } from "@/lib/access";
import { requireProfile } from "@/lib/auth";
import { clerkPhotosByEmail, shownAvatar } from "@/lib/clerk-photos";
import { firm } from "@/lib/firm";
import { getStore } from "@/lib/store";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

function locationFor(profile: Profile) {
  return [profile.city, profile.state].filter(Boolean).join(", ");
}

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const staff = await requireProfile("staff");
  const { id } = await searchParams;
  const store = getStore();
  const [inbox, profiles, tasks, tags, savedReplies] = await Promise.all([store.listInbox(), store.listProfiles(), store.listTasks(), store.listTags(), store.getSavedReplies()]);
  const clients = profiles.filter((profile) => profile.role === "client");
  const access = effectiveAccess(staff);
  const photos = await clerkPhotosByEmail(profiles.map((profile) => profile.email));
  const threads = new Map<string, typeof inbox.messages>();
  for (const message of withoutFileDetails(inbox.messages, access)) {
    if (!message.conversationId) continue;
    const thread = threads.get(message.conversationId);
    if (thread) thread.push(message);
    else threads.set(message.conversationId, [message]);
  }
  const people = new Map(profiles.map((profile) => [profile.id, profile]));
  const conversations: InboxConversation[] = inbox.conversations.flatMap((conversation) => {
    const contact = people.get(conversation.profileId);
    if (!contact || contact.role !== "client") return [];
    const messages = (threads.get(conversation.id) ?? [])
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    return [
      {
        ...conversation,
        contactName: contact.name || contact.email,
        contactEmail: contact.email,
        contactAvatar: shownAvatar(contact.id, contact.avatarPath, contact.email, photos),
        contactPhone: contact.phone,
        contactLocation: locationFor(contact),
        messages: messages.slice(-1),
        messageCount: messages.length,
        loaded: false,
        files: [],
      },
    ];
  });
  const data: InboxDeskData = {
    currentUserId: staff.id,
    firmName: firm.name,
    selectedProfileId: id ?? null,
    teammates: profiles
      .filter((profile) => profile.role === "staff")
      .map((profile) => ({ id: profile.id, name: profile.name || "Staff", email: profile.email, avatar: shownAvatar(profile.id, profile.avatarPath, profile.email, photos), staffStatus: profile.staffStatus })),
    contacts: clients.map((client) => ({
      id: client.id,
      name: client.name || client.email,
      email: client.email,
      avatar: shownAvatar(client.id, client.avatarPath, client.email, photos),
      staffStatus: "active" as const,
      phone: client.phone,
      location: locationFor(client),
    })),
    tasks: tasks.map((task) => ({ id: task.id, profileId: task.profileId })),
    conversations,
    catalogTags: tags.map((tag) => tag.name),
    savedReplies,
  };

  return <InboxView data={data} />;
}
