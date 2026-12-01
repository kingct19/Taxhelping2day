import { Button } from "@/components/ui/button";

export function PaymentDue({
  amount,
  title,
  detail,
  href,
  readOnly = false,
}: {
  amount: string;
  title: string;
  detail: string;
  href: string | null;
  readOnly?: boolean;
}) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/50 bg-amber-50 px-5 py-4 text-amber-950 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-50">
      <div className="grid gap-1">
        <p className="text-xs font-semibold tracking-[0.14em] uppercase">Payment due</p>
        <p className="font-serif text-4xl leading-none tabular-nums">{amount}</p>
        <p className="text-sm font-medium">{title}</p>
        <p className="max-w-xl text-sm text-amber-950/80 dark:text-amber-100/80">{detail}</p>
      </div>
      {href && !readOnly ? (
        <Button nativeButton={false} size="lg" render={<a href={href} target="_blank" rel="noreferrer" />}>Pay now</Button>
      ) : (
        <p className="text-sm font-medium">Pay from the QuickBooks email</p>
      )}
    </section>
  );
}
