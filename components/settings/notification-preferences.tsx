"use client";

import { useState, useTransition } from "react";
import { saveNotificationPrefsAction } from "@/lib/notification-actions";
import type { NotificationMail, NotificationPrefs } from "@/lib/notification-prefs";
import { SettingsSection } from "@/components/settings/settings-section";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const hours = Array.from({ length: 24 }, (_, hour) => {
  const value = `${String(hour).padStart(2, "0")}:00`;
  return { label: value, value };
});

const events = [
  { id: "assigned", label: "Return assigned to you", description: "When a teammate assigns you a return." },
  { id: "reply", label: "New client message", description: "When a client replies on a return you own." },
  { id: "activity", label: "Client uploads and signatures", description: "When a client uploads a file, signs, or cancels a return you own." },
  { id: "mention", label: "Mentions", description: "When someone @mentions you in a note." },
  { id: "review", label: "Review assigned", description: "When a return is assigned to you for review." },
  { id: "due", label: "Due soon", description: "When a return is approaching its due date." },
  { id: "digest", label: "Daily summary", description: "A once-a-day digest of your queue." },
] as const;

type EventId = (typeof events)[number]["id"];
type ChannelKey = "email" | "push";

const channels: { key: ChannelKey; title: string; description: string }[] = [
  {
    key: "email",
    title: "Email notifications",
    description: "Sent to your workspace email address.",
  },
  {
    key: "push",
    title: "In-app notifications",
    description: "Shown in the app while you are signed in.",
  },
];

const switchClass = "dark:[&_[data-slot=switch-thumb][data-unchecked]]:bg-foreground dark:[&_[data-slot=switch-thumb][data-checked]]:bg-primary-foreground";

export function NotificationPreferences({
  initial,
  mailReady,
  notices,
}: {
  initial: NotificationPrefs;
  mailReady: boolean;
  notices: Pick<NotificationMail, "id" | "subject" | "createdAt">[];
}) {
  const [prefs, setPrefs] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function commit(next: NotificationPrefs) {
    setPrefs(next);
    setError(null);
    startTransition(async () => {
      const result = await saveNotificationPrefsAction(next);
      if (result.error) {
        setPrefs(initial);
        setError(result.error);
      }
    });
  }

  function toggle(channel: ChannelKey, event: EventId, value: boolean) {
    commit({ ...prefs, [channel]: { ...prefs[channel], [event]: value } });
  }

  return (
    <div className="flex flex-col gap-6">
      {mailReady ? null : (
        <p className="rounded-lg border border-amber-700/20 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-100">
          Email is not connected yet. An owner can connect Resend under Integrations, then these switches will send mail.
        </p>
      )}
      {error ? <p className="text-sm text-rose-800 dark:text-rose-200">{error}</p> : null}
      <SettingsSection title="Do not disturb" description="Hold email during these hours. It sends once the window ends. In-app notices still appear.">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="quiet-hours" className="text-sm font-medium">Enable quiet hours</Label>
            <p className="text-sm text-muted-foreground">Uses Central time, from the start hour until the end hour.</p>
          </div>
          <Switch id="quiet-hours" checked={prefs.quiet} disabled={pending} onCheckedChange={(value) => commit({ ...prefs, quiet: value })} className={switchClass} />
        </div>
        {prefs.quiet ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="quiet-from">From</Label>
              <Select items={hours} value={prefs.quietFrom} onValueChange={(value) => { if (value) commit({ ...prefs, quietFrom: value }); }}>
                <SelectTrigger id="quiet-from" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectGroup>
                    {hours.map((item) => (
                      <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="quiet-to">To</Label>
              <Select items={hours} value={prefs.quietTo} onValueChange={(value) => { if (value) commit({ ...prefs, quietTo: value }); }}>
                <SelectTrigger id="quiet-to" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectGroup>
                    {hours.map((item) => (
                      <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null}
      </SettingsSection>
      {channels.map((channel) => (
        <SettingsSection key={channel.key} title={channel.title} description={channel.description}>
          <div className="flex flex-col gap-1">
            {events.map((event) => {
              const id = `${channel.key}-${event.id}`;
              return (
                <Label key={event.id} htmlFor={id} className="flex items-center justify-between gap-4 rounded-lg px-2 py-2.5 hover:bg-accent/50">
                  <span className="space-y-0.5">
                    <span className="block text-sm font-medium">{event.label}</span>
                    <span className="block text-sm text-muted-foreground">{event.description}</span>
                  </span>
                  <Switch
                    id={id}
                    checked={prefs[channel.key][event.id]}
                    disabled={pending}
                    onCheckedChange={(value) => toggle(channel.key, event.id, value)}
                    className={switchClass}
                  />
                </Label>
              );
            })}
          </div>
        </SettingsSection>
      ))}
      <SettingsSection title="Recent in-app notices" description="Notices saved for the events you left on above.">
        {notices.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet. Assignments, mentions, and client messages show up here.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {notices.map((notice) => (
              <li key={notice.id} className="rounded-lg px-2 py-2">
                <p className="text-sm font-medium">{notice.subject}</p>
                <p className="text-sm text-muted-foreground">{new Date(notice.createdAt).toLocaleString("en-US", { timeZone: "America/Chicago" })}</p>
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>
    </div>
  );
}
