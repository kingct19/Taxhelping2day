"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { SettingsNav } from "@/components/settings/settings-nav";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export function SettingsMobileNav({ full }: { full: boolean }) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const setOpen = (next: boolean) => setOpenPath(next ? pathname : null);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="inline-flex h-11 w-full items-center rounded-lg border border-border px-3 text-sm">
        Settings sections
      </SheetTrigger>
      <SheetContent side="left" className="w-72">
        <SheetHeader className="border-b">
          <SheetTitle>Settings</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SettingsNav full={full} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
