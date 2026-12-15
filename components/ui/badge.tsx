import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        info: "bg-blue-500/15 text-blue-800 dark:bg-blue-500/25 dark:text-blue-200",
        progress: "bg-amber-300/70 text-amber-950 dark:bg-amber-400/35 dark:text-amber-100",
        warning: "bg-orange-500/30 text-orange-950 dark:bg-orange-400/35 dark:text-orange-100",
        attention: "bg-violet-500/15 text-violet-900 dark:bg-violet-400/25 dark:text-violet-200",
        accent: "bg-cyan-500/15 text-cyan-900 dark:bg-cyan-400/25 dark:text-cyan-200",
        success: "bg-emerald-500/15 text-emerald-900 dark:bg-emerald-400/25 dark:text-emerald-200",
        neutral: "bg-zinc-500/15 text-zinc-700 dark:bg-zinc-400/20 dark:text-zinc-300",
        destructive:
          "bg-rose-600/20 text-rose-900 focus-visible:ring-destructive/20 dark:bg-rose-400/30 dark:text-rose-100 dark:focus-visible:ring-destructive/40 [a]:hover:bg-rose-600/30",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
