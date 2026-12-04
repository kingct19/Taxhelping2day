import { describe, expect, it } from "vitest";
import { photosFromClerkUsers, shownAvatar, type ClerkPhotoUser } from "@/lib/clerk-photos";

function user(overrides: Partial<ClerkPhotoUser> = {}): ClerkPhotoUser {
  return {
    imageUrl: "https://img.clerk.com/ada.png",
    emailAddresses: [{ emailAddress: "Ada@Example.com" }],
    ...overrides,
    firstName: overrides.firstName ?? null,
    lastName: overrides.lastName ?? null,
  };
}

describe("photosFromClerkUsers", () => {
  it("uses Clerk's avatar, including the generated one, for the exact email", () => {
    const photos = photosFromClerkUsers(
      ["ada@example.com", "ann@firm.com"],
      [
        user(),
        user({ imageUrl: "https://img.clerk.com/default.png", emailAddresses: [{ emailAddress: "ann@firm.com" }] }),
        user({ imageUrl: "https://img.clerk.com/other.png", emailAddresses: [{ emailAddress: "not-ada@example.com" }] }),
      ],
    );
    expect(photos.get("ada@example.com")).toBe("https://img.clerk.com/ada.png");
    expect(photos.get("ann@firm.com")).toBe("https://img.clerk.com/default.png");
    expect(photos.has("not-ada@example.com")).toBe(false);
  });
});

describe("shownAvatar", () => {
  const photos = new Map([["ada@example.com", "https://img.clerk.com/ada.png"]]);

  it("uses an uploaded photo before the Clerk profile image", () => {
    expect(shownAvatar("profile-1", "avatars/profile-1.jpg", "ada@example.com", photos)).toBe("/files/avatars/profile-1?v=avatars%2Fprofile-1.jpg");
  });

  it("uses the Clerk profile image when no photo is on file", () => {
    expect(shownAvatar("profile-1", null, "ADA@example.com", photos)).toBe("https://img.clerk.com/ada.png");
    expect(shownAvatar("profile-1", null, "missing@example.com", photos)).toBeNull();
  });
});
