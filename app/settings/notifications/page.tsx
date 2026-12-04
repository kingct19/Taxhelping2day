import { NotificationPreferences } from "@/components/settings/notification-preferences";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { requireProfile } from "@/lib/auth";
import { notificationMailReady } from "@/lib/notifications";
import { getStore } from "@/lib/store";

export default async function NotificationsPage() {
  const staff = await requireProfile("staff");
  const store = getStore();
  const [prefs, notices] = await Promise.all([
    store.getNotificationPrefs(staff.id),
    store.listAppNotices(staff.id),
  ]);
  return (
    <SettingsFrame title="Notifications" description="Choose what you get notified about, and where.">
      <NotificationPreferences
        initial={prefs}
        mailReady={await notificationMailReady()}
        notices={notices.map((notice) => ({ id: notice.id, subject: notice.subject, createdAt: notice.createdAt }))}
      />
    </SettingsFrame>
  );
}
