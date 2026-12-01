import { clerkClient } from "@clerk/nextjs/server";
import { avatarUrl } from "@/lib/avatar";

const batchSize = 100;

export type ClerkPhotoUser = {
  imageUrl: string;
  firstName: string | null;
  lastName: string | null;
  emailAddresses: { emailAddress: string }[];
};

export function clerkPersonName(user: { firstName: string | null; lastName: string | null }): string {
  return [user.firstName, user.lastName].map((part) => part?.trim() ?? "").filter(Boolean).join(" ");
}

export function photosFromClerkUsers(emails: string[], users: ClerkPhotoUser[]): Map<string, string> {
  const wanted = new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean));
  const photos = new Map<string, string>();
  for (const user of users) {
    if (!user.imageUrl) continue;
    for (const address of user.emailAddresses) {
      const email = address.emailAddress.trim().toLowerCase();
      if (wanted.has(email)) photos.set(email, user.imageUrl);
    }
  }
  return photos;
}

export function shownAvatar(
  profileId: string,
  avatarPath: string | null | undefined,
  email: string | null | undefined,
  clerkPhotos: ReadonlyMap<string, string>,
): string | null {
  const uploaded = avatarUrl(profileId, avatarPath);
  if (uploaded) return uploaded;
  if (!email) return null;
  return clerkPhotos.get(email.trim().toLowerCase()) ?? null;
}

export async function clerkDirectoryByEmail(emails: string[]): Promise<{ photos: Map<string, string>; names: Map<string, string> }> {
  const wanted = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))];
  if (wanted.length === 0) return { photos: new Map(), names: new Map() };
  try {
    const clerk = await clerkClient();
    const users: ClerkPhotoUser[] = [];
    for (let start = 0; start < wanted.length; start += batchSize) {
      const batch = wanted.slice(start, start + batchSize);
      let offset = 0;
      for (let pageNumber = 0; pageNumber < 5; pageNumber += 1) {
        const page = await clerk.users.getUserList({ emailAddress: batch, limit: batchSize, offset });
        users.push(...page.data);
        offset += page.data.length;
        if (page.data.length === 0 || offset >= page.totalCount) break;
      }
    }
    const names = new Map<string, string>();
    for (const user of users) {
      const name = clerkPersonName(user);
      if (!name) continue;
      for (const address of user.emailAddresses) {
        const email = address.emailAddress.trim().toLowerCase();
        if (wanted.includes(email)) names.set(email, name);
      }
    }
    return { photos: photosFromClerkUsers(wanted, users), names };
  } catch {
    return { photos: new Map(), names: new Map() };
  }
}

export async function clerkPhotosByEmail(emails: string[]): Promise<Map<string, string>> {
  const { photos } = await clerkDirectoryByEmail(emails);
  return photos;
}
