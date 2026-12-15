"use client";

import { useRouter } from "next/navigation";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";

export function ReturnRow({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const router = useRouter();

  const open = () => router.push(href);

  const onClick = (event: MouseEvent<HTMLTableRowElement>) => {
    const target = event.target;
    // Menus and dialogs render outside the row, but their clicks still bubble here.
    if (!(target instanceof Node) || !event.currentTarget.contains(target)) return;
    if (target instanceof Element && target.closest("a, button, input, label, select")) return;
    open();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.key !== "Enter" || event.target !== event.currentTarget) return;
    open();
  };

  return (
    <tr tabIndex={0} onClick={onClick} onKeyDown={onKeyDown} className={className}>
      {children}
    </tr>
  );
}
