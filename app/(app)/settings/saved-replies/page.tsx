import { SavedRepliesEditor } from "@/components/settings/saved-replies-editor";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { isOwnerOrAdmin } from "@/lib/access";
import { requireSettingsPage } from "@/lib/auth";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function SavedRepliesPage() {
  const staff = await requireSettingsPage();
  const replies = await getStore().getSavedReplies();

  return (
    <SettingsFrame title="Saved replies" description="Messages the team can drop into an inbox reply.">
      <SavedRepliesEditor replies={replies} canEdit={isOwnerOrAdmin(staff)} />
    </SettingsFrame>
  );
}
