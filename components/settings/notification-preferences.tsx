"use client";

import { useState } from "react";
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

function startingPrefs(): Record<ChannelKey, Record<EventId, boolean>> {
  return {
    email: {
      assigned: true,
      reply: false,
      mention: true,
      review: true,
      due: false,
      digest: true,
    },
    push: {
      assigned: true,
      reply: true,
      mention: true,
      review: true,
      due: true,
      digest: false,
    },
  };
}

export function NotificationPreferences() {
  const [prefs, setPrefs] = useState(startingPrefs);
  const [quiet, setQuiet] = useState(false);
  const [from, setFrom] = useState("22:00");
  const [to, setTo] = useState("07:00");

  function toggle(channel: ChannelKey, event: EventId, value: boolean) {
    setPrefs((current) => ({ ...current, [channel]: { ...current[channel], [event]: value } }));
  }

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="Do not disturb" description="Pause notifications during set hours so you’re not pinged off the clock.">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="quiet-hours" className="text-sm font-medium">Enable quiet hours</Label>
            <p className="text-sm text-muted-foreground">Mute notifications between the times below.</p>
          </div>
          <Switch id="quiet-hours" checked={quiet} onCheckedChange={setQuiet} className={switchClass} />
        </div>
        {quiet ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="quiet-from">From</Label>
              <Select items={hours} value={from} onValueChange={(value) => { if (value) setFrom(value); }}>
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
              <Select items={hours} value={to} onValueChange={(value) => { if (value) setTo(value); }}>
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
                    onCheckedChange={(value) => toggle(channel.key, event.id, value)}
                    className={switchClass}
                  />
                </Label>
              );
            })}
          </div>
        </SettingsSection>
      ))}
    </div>
  );
}
