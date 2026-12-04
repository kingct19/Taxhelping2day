"use client";

import { useState } from "react";
import { signDocument } from "@/lib/actions";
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

export function BankPanel({ signed }: { signed: SignatureRecord | null }) {
  const [method, setMethod] = useState<BankMethod>("direct_deposit");
  const needsAccount = method !== "paper_check";
  return (
    <section id="bank" className="grid gap-3 rounded-lg border border-border bg-card px-3 py-3">
      <div>
        <h2 className="text-sm font-medium">Credit and bank authorization</h2>
        <p className="mt-1 text-sm text-muted-foreground">This tells the firm how a refund or a balance due should be handled. It does not pay the firm’s invoice.</p>
      </div>
      {signed ? (
        <a className="text-sm underline" href={`/files/signatures/${signed.id}`}>
          Download signed authorization
        </a>
      ) : (
        <form action={signDocument} className="grid gap-3">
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
          <SignaturePad />
          <Button type="submit" className="w-fit">Sign authorization</Button>
        </form>
      )}
    </section>
  );
}