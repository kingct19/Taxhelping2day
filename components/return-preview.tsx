"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const frameHeight = "32rem";
const frameStyle = { colorScheme: "light" as const, backgroundColor: "#fff" };

export function ReturnPreview({ name, src, downloadHref }: { name: string; src: string; downloadHref?: string }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), 450);
    return () => window.clearTimeout(timer);
  }, [src]);
  const address = `${src}#view=FitH`;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={name}>
          <div className="flex h-[calc(100vh-1.5rem)] w-full max-w-6xl flex-col gap-3 rounded-xl bg-white p-3 text-foreground sm:h-[calc(100vh-3rem)] sm:p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="truncate text-sm font-medium">{name}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>Close</Button>
            </div>
            <iframe title={name} src={address} className="min-h-0 w-full flex-1 rounded-lg border bg-white" style={frameStyle} />
          </div>
        </div>
      ) : (
        <div className="relative w-full overflow-hidden rounded-lg border bg-white" style={{ height: frameHeight, ...frameStyle }}>
          {shown ? <iframe title={`Preview of ${name}`} src={address} className="absolute inset-0 block h-full w-full border-0 bg-white" style={frameStyle} /> : null}
        </div>
      )}
      {open ? null : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setOpen(true)}>Open in the portal</Button>
          {downloadHref ? (
            <Button nativeButton={false} variant="outline" size="sm" className="w-fit" render={<a href={downloadHref} download={name} />}>Download</Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
