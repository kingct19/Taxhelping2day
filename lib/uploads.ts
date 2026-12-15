import { maxUploadBytes, sniffFile, uploadRejection } from "@/lib/file-types";
import { getStore } from "@/lib/store";

export type ReceivedUpload = { name: string; contentType: string; size: number; bytes: Buffer };

export type StagedUploadRef = { staged: string; name: string };

function stagedRef(value: string): StagedUploadRef | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { staged, name } = parsed as Record<string, unknown>;
    return typeof staged === "string" && typeof name === "string" ? { staged, name } : null;
  } catch {
    return null;
  }
}

export function checkUpload(name: string, bytes: Buffer): ReceivedUpload {
  if (bytes.length === 0) throw new Error("That file is empty.");
  if (bytes.length > maxUploadBytes) throw new Error("Each file must be 15 MB or smaller.");
  const sniffed = sniffFile(name, bytes);
  if (!sniffed) throw new Error(uploadRejection);
  return { name: name.slice(0, 240) || "upload", contentType: sniffed.contentType, size: bytes.length, bytes };
}

async function receive(value: FormDataEntryValue, uploaderId: string): Promise<ReceivedUpload | null> {
  if (value instanceof File) {
    if (value.size === 0) return null;
    if (value.size > maxUploadBytes) throw new Error("Each file must be 15 MB or smaller.");
    return checkUpload(value.name, Buffer.from(await value.arrayBuffer()));
  }
  const ref = stagedRef(value);
  if (!ref) return null;
  if (!ref.staged.startsWith(`staging/${uploaderId}/`) || ref.staged.includes("..")) throw new Error("That upload is not yours.");
  const bytes = await getStore().takeStagedUpload(ref.staged);
  if (!bytes) throw new Error("The upload did not finish. Try again.");
  return checkUpload(ref.name, bytes);
}

export async function readUploads(form: FormData, field: string, uploaderId: string): Promise<ReceivedUpload[]> {
  const received: ReceivedUpload[] = [];
  for (const value of form.getAll(field)) {
    const upload = await receive(value, uploaderId);
    if (upload) received.push(upload);
  }
  return received;
}

export async function readUpload(form: FormData, field: string, uploaderId: string): Promise<ReceivedUpload | null> {
  const value = form.get(field);
  return value === null ? null : receive(value, uploaderId);
}
