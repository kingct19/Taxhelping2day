import { maxUploadBytes } from "@/lib/file-types";
import { prepareUploads } from "@/lib/upload-actions";

export async function stageFormFiles(form: FormData): Promise<FormData> {
  const files = [...form.entries()].filter((entry): entry is [string, File] => entry[1] instanceof File && entry[1].size > 0);
  if (files.length === 0) return form;
  if (files.some(([, file]) => file.size > maxUploadBytes)) throw new Error("Each file must be 15 MB or smaller.");
  const slots = await prepareUploads(files.length);
  if (!slots) return form;
  const staged = new Map<File, string>();
  await Promise.all(
    files.map(async ([, file], index) => {
      const slot = slots[index];
      const response = await fetch(slot.url, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream", "x-upsert": "false" },
        body: file,
      });
      if (!response.ok) throw new Error("The upload did not finish. Check your connection and try again.");
      staged.set(file, JSON.stringify({ staged: slot.path, name: file.name }));
    }),
  );
  const next = new FormData();
  for (const [key, value] of form.entries()) {
    if (value instanceof File) {
      const ref = staged.get(value);
      if (ref) next.append(key, ref);
    } else {
      next.append(key, value);
    }
  }
  return next;
}
