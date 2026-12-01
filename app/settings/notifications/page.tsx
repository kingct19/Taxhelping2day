import { NotificationPreferences } from "@/components/settings/notification-preferences";
import { SettingsFrame } from "@/components/settings/settings-frame";

export default function NotificationsPage() {
  return (
    <SettingsFrame title="Notifications" description="Choose what you get notified about, and where.">
      <NotificationPreferences />
    </SettingsFrame>
  );
}
