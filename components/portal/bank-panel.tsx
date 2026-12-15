"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { signDocumentForm } from "@/lib/actions";
import { emptyClientIntake, feeIntervals, type ClientIntake } from "@/lib/client-intake";
import { bankMethods, type BankMethod } from "@/lib/intake-forms";
import type { SignatureRecord } from "@/lib/types";
import { SignaturePad } from "@/components/signature-pad";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

function methodLabel(method: BankMethod): string {
  switch (method) {
    case "direct_deposit":
      return "Deposit a refund";
    case "paper_check":
      return "Refund by check";
    case "balance_draft":
      return "Pay a balance from my account";
    default: {
      const exhaustive: never = method;
      return exhaustive;
    }
  }
}

export function BankPanel({
  signed,
  intake = emptyClientIntake(),
  cardSetup,
  cardUnavailable = false,
}: {
  signed: SignatureRecord | null;
  intake?: ClientIntake;
  cardSetup: boolean;
  cardUnavailable?: boolean;
}) {
  const [method, setMethod] = useState<BankMethod>("direct_deposit");
  const needsAccount = method !== "paper_check";
  return (
    <section id="bank" className="grid gap-3 rounded-lg border border-border bg-card px-3 py-3">
      <div>
        <h2 className="text-sm font-medium">Credit and bank authorization</h2>
        <p className="mt-1 text-sm text-muted-foreground">Refund instructions stay on this form. Card numbers and CVVs are entered in Stripe and are not stored here. Do not send a bank username or password.</p>
      </div>
      {signed ? (
        <a className="text-sm underline" href={`/files/signatures/${signed.id}`}>
          Download signed authorization
        </a>
      ) : (
        <ActionForm action={signDocumentForm} className="grid gap-3">
          <input type="hidden" name="kind" value="bank" />
          <label className="grid gap-1 text-sm">
            How should the return handle the money?
            <select className="h-9 rounded-lg border bg-background px-2" name="method" value={method} onChange={(event) => {
              const next = bankMethods.find((item) => item === event.target.value);
              if (next) setMethod(next);
            }}>
              {bankMethods.map((item) => <option key={item} value={item}>{methodLabel(item)}</option>)}
            </select>
          </label>
          {needsAccount ? (
            <>
              <label className="grid gap-1 text-sm">
                Bank name
                <Input name="bankName" required maxLength={80} />
              </label>
              <label className="grid gap-1 text-sm">
                Routing number
                <Input name="routing" required inputMode="numeric" minLength={9} maxLength={9} />
              </label>
              <label className="grid gap-1 text-sm">
                Account number
                <Input name="account" required inputMode="numeric" minLength={4} maxLength={17} autoComplete="off" />
              </label>
              <label className="grid gap-1 text-sm">
                Account type
                <select className="h-9 rounded-lg border bg-background px-2" name="accountType" defaultValue="checking">
                  <option value="checking">Checking</option>
                  <option value="savings">Savings</option>
                </select>
              </label>
            </>
          ) : null}
          <label className="grid gap-1 text-sm">
            Amount authorized for firm fees
            <Input name="feeAmount" defaultValue={intake.feeAmount} placeholder="As invoiced" maxLength={20} />
          </label>
          <label className="grid gap-1 text-sm">
            Service
            <Input name="feeService" defaultValue={intake.feeService} placeholder="Tax preparation" maxLength={80} />
          </label>
          <label className="grid gap-1 text-sm">
            Charge schedule
            <select className="h-9 rounded-lg border bg-background px-2" name="feeInterval" defaultValue={intake.feeInterval}>
              <option value="">As billed</option>
              {feeIntervals.map((interval) => <option key={interval} value={interval}>{interval}</option>)}
            </select>
          </label>
          <p className="text-sm text-muted-foreground">
            {intake.cardLast4 ? `Card on file ends in ${intake.cardLast4}.` : cardSetup ? "No card is on file yet. Add one in Stripe before the firm charges a fee." : "No card is on file. The firm will send an invoice."}
          </p>
          <SignaturePad allowType defaultName={intake.legalName} />
          <SubmitButton className="w-fit" pendingLabel="Signing…">Sign authorization</SubmitButton>
        </ActionForm>
      )}
      {cardSetup ? (
        <form action="/api/stripe/setup" method="post">
          <Button type="submit" variant="outline" className="w-fit">Save a card in Stripe</Button>
        </form>
      ) : null}
      {cardUnavailable ? <p role="alert" className="text-sm text-destructive">Stripe could not start saving a card. Try again later, or message the firm.</p> : null}
    </section>
  );
}