import Image from "next/image";
import { FileTextIcon } from "lucide-react";

export function SmartdocThumb({ src, name }: { src: string | null; name: string }) {
  if (!src) {
    return (
      <span className="flex h-14 w-10 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
        <FileTextIcon className="size-4" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="relative block h-14 w-10 shrink-0 overflow-hidden rounded-md border bg-white">
      <Image alt={`Preview of ${name}`} src={src} fill unoptimized sizes="40px" className="object-cover object-top" />
    </span>
  );
}
