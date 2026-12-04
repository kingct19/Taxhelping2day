import type { SVGProps } from "react";

export function ResendLogo({ title = "Resend", className, ...props }: SVGProps<SVGSVGElement> & { title?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} role={title ? "img" : undefined} aria-label={title || undefined} aria-hidden={title ? undefined : true} {...props}>
      <path fill="currentColor" d="M2.5 5.2 12 12.4 21.5 5.2V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V5.2Z" />
      <path fill="white" d="M4.2 6.4 12 12.2l7.8-5.8" />
    </svg>
  );
}
