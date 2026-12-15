"use client";

import { stageFormFiles } from "@/lib/upload-client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileIcon, UploadIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function ReturnDrop({ action, compact = false }: { action: (formData: FormData) => Promise<void>; compact?: boolean }) {
  const router = useRouter();
  const [drag, setDrag] = useState(false);
  const [pending, setPending] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(next: File) {
    if (pending) return;
    const pdf = next.type === "application/pdf" || next.name.toLowerCase().endsWith(".pdf");
    if (!pdf) {
      setError("Drop the finished return as a PDF.");
      return;
    }
    if (next.size > 15 * 1024 * 1024) {
      setError("Choose a file up to 15 MB.");
      return;
    }
    setError(null);
    setFile(next.name);
    setPending(true);
    const data = new FormData();
    data.set("file", next);
    try {
      await action(await stageFormFiles(data));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload did not finish.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-2">
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors",
          compact ? "min-h-24" : "min-h-40",
          drag ? "border-primary bg-primary/5" : "border-border",
          pending && "pointer-events-none opacity-70",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDrag(false);
          const next = event.dataTransfer.files[0];
          if (next) void send(next);
        }}
      >
        <UploadIcon className="size-5 text-muted-foreground" />
        <p className="text-sm font-medium">{pending ? "Sending the return…" : compact ? "Drop a new PDF to replace it" : "Drop the finished return here"}</p>
        <p className="text-xs text-muted-foreground">PDF, up to 15 MB. Or choose a file.</p>
        <label className="inline-flex h-8 cursor-pointer items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground">
          Choose PDF
          <input
            className="sr-only"
            type="file"
            accept="application/pdf,.pdf"
            disabled={pending}
            onChange={(event) => {
              const next = event.target.files?.[0];
              if (next) void send(next);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      {pending ? (
        <div className="h-1 overflow-hidden rounded-full bg-muted" role="status" aria-label="Sending the return">
          <div className="h-full w-1/2 animate-pulse bg-primary" />
        </div>
      ) : null}
      {file && !pending && !error ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FileIcon className="size-3.5 shrink-0" />
          <span className="truncate">{file} sent to the client</span>
        </p>
      ) : null}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
