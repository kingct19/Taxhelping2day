"use client";

import Link from "next/link";
import { useClerk } from "@clerk/nextjs";
import { LogOutIcon, SettingsIcon, UserIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type DeskAccountInfo = {
  name: string;
  avatarUrl: string | null;
  workspace: string;
  profileHref: string;
  settingsHref: string;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0] ?? "").join("");
  return letters.toUpperCase() || "?";
}

export function DeskAccount({ account, side = "right" }: { account: DeskAccountInfo; side?: "right" | "top" }) {
  const { signOut } = useClerk();
  const mark = initials(account.name);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open profile menu"
        className="relative inline-flex size-9 items-center justify-center rounded-full outline-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Avatar className="size-8">
          {account.avatarUrl ? <AvatarImage src={account.avatarUrl} alt="" /> : null}
          <AvatarFallback>{mark}</AvatarFallback>
        </Avatar>
        <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-green-500 ring-2 ring-sidebar" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="end" sideOffset={8} className="w-60">
        <div className="flex items-center gap-2 p-2">
          <div className="relative shrink-0">
            <Avatar className="size-9">
              {account.avatarUrl ? <AvatarImage src={account.avatarUrl} alt="" /> : null}
              <AvatarFallback>{mark}</AvatarFallback>
            </Avatar>
            <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-green-500 ring-2 ring-popover" />
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{account.name}</span>
            <span className="truncate text-xs text-muted-foreground">Online</span>
          </div>
        </div>
        <DropdownMenuSeparator />
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <span className="text-xs text-muted-foreground">Workspace</span>
          <span className="max-w-[60%] truncate text-xs font-medium">{account.workspace}</span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem nativeButton={false} render={<Link href={account.profileHref} />}>
            <UserIcon />
            Profile
          </DropdownMenuItem>
          <DropdownMenuItem nativeButton={false} render={<Link href={account.settingsHref} />}>
            <SettingsIcon />
            Settings
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut({ redirectUrl: "/sign-in" })}>
          <LogOutIcon />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
