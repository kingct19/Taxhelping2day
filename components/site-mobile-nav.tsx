"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { buttonPrimary } from "@/components/site-ui";
const itemClass = "flex min-h-11 items-center rounded-lg px-3 text-base hover:bg-secondary";

export function SiteMobileNav({
  links,
  services,
  phone,
  phoneHref,
  portalLabel,
}: {
  links: { label: string; href: string }[];
  services: { slug: string; title: string }[];
  phone: string;
  phoneHref: string;
  portalLabel: string;
}) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const setOpen = (next: boolean) => setOpenPath(next ? pathname : null);

  function close() {
    setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="inline-flex h-11 shrink-0 items-center rounded-md border border-border px-3 text-sm">Menu</SheetTrigger>
      <SheetContent side="right" className="w-full max-w-none gap-0 p-0 sm:max-w-none">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle className="font-serif text-lg">Menu</SheetTitle>
        </SheetHeader>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" aria-label="Mobile">
          {links.map((link) => (
            <Fragment key={link.href}>
              <Link href={link.href} className={itemClass} onClick={close}>
                {link.label}
              </Link>
              {link.href === "/services"
                ? services.map((service) => (
                    <Link key={service.slug} href={`/services/${service.slug}`} className={`${itemClass} pl-8 text-sm text-muted-foreground`} onClick={close}>
                      {service.title}
                    </Link>
                  ))
                : null}
            </Fragment>
          ))}
          <a href={phoneHref} className={itemClass} onClick={close}>
            {phone}
          </a>
          <Link href="/sign-in" className={`${buttonPrimary} mt-2 min-h-11`} onClick={close}>
            {portalLabel}
          </Link>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
