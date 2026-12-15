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

const cacheMs = 5 * 60_000;
type DirectoryEntry = { photo: string | null; name: string | null; joined: boolean; at: number };
const directory = new Map<string, DirectoryEntry>();

async function fetchClerkUsers(emails: string[]): Promise<ClerkPhotoUser[]> {
  const clerk = await clerkClient();
  const users: ClerkPhotoUser[] = [];
  for (let start = 0; start < emails.length; start += batchSize) {
    const batch = emails.slice(start, start + batchSize);
    let offset = 0;
    for (let pageNumber = 0; pageNumber < 5; pageNumber += 1) {
      const page = await clerk.users.getUserList({ emailAddress: batch, limit: batchSize, offset });
      users.push(...page.data);
      offset += page.data.length;
      if (page.data.length === 0 || offset >= page.totalCount) break;
    }
  }
  return users;
}

export async function clerkDirectoryByEmail(emails: string[]): Promise<{ photos: Map<string, string>; names: Map<string, string>; joined: Set<string> | null }> {
  const wanted = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))];
  const now = Date.now();
  const stale = wanted.filter((email) => (directory.get(email)?.at ?? 0) + cacheMs < now);
  let failed = false;
  if (stale.length > 0) {
    try {
      const users = await fetchClerkUsers(stale);
      const photos = photosFromClerkUsers(stale, users);
      const entries = new Map<string, DirectoryEntry>(stale.map((email) => [email, { photo: photos.get(email) ?? null, name: null, joined: false, at: now }]));
      for (const user of users) {
        const name = clerkPersonName(user) || null;
        for (const address of user.emailAddresses) {
          const entry = entries.get(address.emailAddress.trim().toLowerCase());
          if (!entry) continue;
          entry.joined = true;
          entry.name = name ?? entry.name;
        }
      }
      for (const [email, entry] of entries) directory.set(email, entry);
    } catch {
      failed = true;
    }
  }
  const photos = new Map<string, string>();
  const names = new Map<string, string>();
  const joined = new Set<string>();
  for (const email of wanted) {
    const entry = directory.get(email);
    if (!entry) continue;
    if (entry.photo) photos.set(email, entry.photo);
    if (entry.name) names.set(email, entry.name);
    if (entry.joined) joined.add(email);
  }
  return { photos, names, joined: failed ? null : joined };
}

export async function clerkPhotosByEmail(emails: string[]): Promise<Map<string, string>> {
  const { photos } = await clerkDirectoryByEmail(emails);
  return photos;
}
