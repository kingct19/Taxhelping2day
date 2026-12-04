"use client";

import { useState } from "react";
import { EmailMessage } from "@/components/settings/email-message";
import { Button } from "@/components/ui/button";
import { emailTemplateFields, emailTokenList, type EmailTemplateId, type EmailTemplates } from "@/lib/email-templates";
import { saveEmailMessages } from "@/lib/integration-actions";

const audiences = ["Clients", "Team"] as const;

export function EmailMessages({ owner, templates }: { owner: boolean; templates: EmailTemplates }) {
  const [selected, setSelected] = useState<EmailTemplateId>("reminder");
  const current = emailTemplateFields.find((field) => field.id === selected) ?? emailTemplateFields[0];

  const pane = (
    <div className="grid md:grid-cols-[14.5rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-4 border-b border-[#f0eeea] p-3 md:border-r md:border-b-0 dark:border-border">
        {audiences.map((audience) => (
          <div key={audience} className="grid gap-1">
            <h2 className="px-2.5 text-[11px] font-medium tracking-wide text-[#a8a29e] uppercase">{audience}</h2>
            {emailTemplateFields.filter((field) => field.audience === audience).map((field) => (
              <button
                key={field.id}
                type="button"
                aria-current={field.id === current.id ? "true" : undefined}
                className={field.id === current.id
                  ? "rounded-lg bg-[#f3f1ec] px-2.5 py-2 text-left text-sm font-medium leading-5 text-[#1c1917] dark:bg-muted dark:text-foreground"
                  : "rounded-lg px-2.5 py-2 text-left text-sm leading-5 text-[#44403c] hover:bg-[#fafaf8] dark:text-foreground dark:hover:bg-muted"}
                onClick={() => setSelected(field.id)}
              >
                {field.label}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="min-w-0 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold leading-5 text-[#1c1917] dark:text-foreground">{current.label}</h2>
            <p className="mt-1 text-xs text-[#78716c] dark:text-muted-foreground">{current.audience === "Clients" ? "Sent to a client" : "Sent to the team"}</p>
          </div>
        </div>
        {emailTemplateFields.map((field) => (
          <div key={field.id} hidden={field.id !== current.id}>
            <EmailMessage
              id={field.id}
              subject={templates[field.id].subject}
              body={templates[field.id].body}
              tokens={emailTokenList(field.tokens)}
            />
          </div>
        ))}
        {owner ? (
          <Button type="submit" size="sm" className="mt-4 bg-[#5f6652] text-white hover:bg-[#545b48]">Save</Button>
        ) : (
          <p className="mt-4 text-sm text-[#78716c] dark:text-muted-foreground">An owner can change these emails.</p>
        )}
      </div>
    </div>
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-[#eceae4] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04)] dark:border-border dark:bg-card">
      {owner ? <form action={saveEmailMessages}>{pane}</form> : pane}
    </section>
  );
}
