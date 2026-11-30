import { clerkClient } from "@clerk/nextjs/server";
import { avatarUrl } from "@/lib/avatar";

const batchSize = 100;

export type ClerkPhotoUser = {
  imageUrl: string;
  emailAddresses: { emailAddress: string }[];
};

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

export async function clerkPhotosByEmail(emails: string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))];
  if (wanted.length === 0) return new Map();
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
    return photosFromClerkUsers(wanted, users);
  } catch {
    return new Map();
  }
}
