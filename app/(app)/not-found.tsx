"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="site flex min-h-full items-center justify-center bg-background px-6 py-16 text-foreground">
      <div className="flex max-w-md flex-col gap-4">
        <h1 className="font-serif text-3xl">Page not found</h1>
        <p className="text-muted-foreground">
          This link is old or mistyped. Clients can find everything from their portal. The team works from the desk.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/portal" className={buttonVariants()}>Client portal</Link>
          <Link href="/" className={buttonVariants({ variant: "outline" })}>Home page</Link>
        </div>
      </div>
    </main>
  );
}
