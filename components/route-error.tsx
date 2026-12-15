"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonVariants } from "@/components/ui/button";

export function RouteError({
  error,
  reset,
  home,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  home: { href: string; label: string };
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6 py-16">
      <div className="flex max-w-md flex-col gap-4">
        <h1 className="font-serif text-3xl">Something went wrong</h1>
        <p className="text-muted-foreground">
          This page did not load. Nothing you entered was lost. Try again, and if it keeps happening, tell the firm.
        </p>
        {error.digest ? <p className="text-xs text-muted-foreground">Reference {error.digest}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={reset}>Try again</Button>
          <Link href={home.href} className={buttonVariants({ variant: "outline" })}>{home.label}</Link>
        </div>
      </div>
    </div>
  );
}
