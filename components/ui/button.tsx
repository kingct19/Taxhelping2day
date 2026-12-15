"use client"

import { useLinkStatus } from "next/link"
import { useFormStatus } from "react-dom"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button-variants"
import { Spinner } from "@/components/ui/spinner"

function LinkPendingMark() {
  const { pending } = useLinkStatus()
  if (!pending) return null
  return <Spinner data-pending="" data-icon="inline-start" />
}

function Button({
  className,
  variant = "default",
  size = "default",
  type,
  disabled,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  const { pending } = useFormStatus()
  const busy = pending && type !== "button" && type !== "reset"

  return (
    <ButtonPrimitive
      data-slot="button"
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {busy ? <Spinner data-icon="inline-start" /> : <LinkPendingMark />}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, LinkPendingMark, buttonVariants }
