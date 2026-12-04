import { describe, expect, it } from "vitest";
import { inQuietHours, mentionedStaff, parseNotificationPrefs } from "@/lib/notification-prefs";
import type { Profile } from "@/lib/types";

function person(patch: Partial<Profile> & Pick<Profile, "id" | "name" | "email">): Profile {
  return {
    role: "staff",
    staffRank: "staff",
    staffStatus: "active",
    phone: "",
    address: "",
    city: "",
    state: "",
    zip: "",
    taxpayerType: "individual",
    taxIdLast4: null,
    spouseName: "",
    taxYears: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    starred: false,
    snoozedUntil: null,
    avatarPath: null,
    portalAcceptedAt: null,
    ...patch,
  };
}

describe("notification preferences", () => {
  it("keeps a saved email switch and fills the rest from the defaults", () => {
    const prefs = parseNotificationPrefs({ email: { reply: true }, quiet: true, quietFrom: "21:00" });
    expect(prefs.email.reply).toBe(true);
    expect(prefs.email.assigned).toBe(true);
    expect(prefs.email.digest).toBe(true);
    expect(prefs.quiet).toBe(true);
    expect(prefs.quietFrom).toBe("21:00");
    expect(prefs.quietTo).toBe("07:00");
  });

  it("treats overnight quiet hours as one span", () => {
    const prefs = parseNotificationPrefs({ quiet: true, quietFrom: "22:00", quietTo: "07:00" });
    expect(inQuietHours(prefs, new Date("2026-03-15T04:30:00.000Z"))).toBe(true);
    expect(inQuietHours(prefs, new Date("2026-03-15T15:00:00.000Z"))).toBe(false);
    expect(inQuietHours(parseNotificationPrefs({ quiet: false }), new Date("2026-03-15T04:30:00.000Z"))).toBe(false);
  });

  it("matches an @mention to an active teammate", () => {
    const laura = person({ id: "laura", name: "Laura Wallace", email: "taxhelping2day@gmail.com" });
    const former = person({ id: "old", name: "Old Hand", email: "old@example.com", staffStatus: "inactive" });
    const hits = mentionedStaff("Please look, @Laura Wallace.", [laura, former], "author");
    expect(hits.map((item) => item.id)).toEqual(["laura"]);
    expect(mentionedStaff("@Laura Wallace", [laura], "laura")).toEqual([]);
  });
});
