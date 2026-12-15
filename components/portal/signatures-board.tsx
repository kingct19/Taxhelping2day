"use client";

import { useState } from "react";
import { ChevronDownIcon, FolderIcon } from "lucide-react";
import { LiniqoEmpty, liniqo } from "@/components/liniqo-empty";
import { SmartdocThumb } from "@/components/smartdocs/smartdoc-thumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { copiesInFolder, type DocumentPhase, type SignedCopy } from "@/lib/signed-copies";
import { cn } from "@/lib/utils";

export type SignedReturn = { id: string; label: string };

function firstOpen(documents: SignedCopy[], returns: SignedReturn[]): string | null {
  return returns.find((item) => copiesInFolder(documents, item.id).length > 0)?.id ?? returns[0]?.id ?? null;
}

export function SignaturesBoard({ documents, returns }: { documents: SignedCopy[]; returns: SignedReturn[] }) {
  const [openId, setOpenId] = useState<string | null>(() => firstOpen(documents, returns));

  return (
    <div className="grid gap-5">
      <header className="grid gap-1">
        <h1 className="font-serif text-3xl">Documents</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Each return is a folder, and forms that cover your whole account are in the Account folder. Open a folder to sign what is waiting, and to look back at the forms you already signed.
        </p>
      </header>
      {documents.length === 0 && returns.length === 0 ? (
        <LiniqoEmpty id={liniqo.contract.id} title="No signed forms yet">
          Forms you sign on a return show up here.
        </LiniqoEmpty>
      ) : (
        <section className="grid gap-2">
          <h2 className="text-sm font-medium">Folders</h2>
          <ul className="grid gap-2">
            {returns.map((item) => {
              const rows = copiesInFolder(documents, item.id);
              const open = openId === item.id;
              return (
                <li key={item.id} className="overflow-hidden rounded-xl border bg-card">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : item.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  >
                    <FolderIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.label}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">{rows.length}</span>
                    <ChevronDownIcon className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
                  </button>
                  {open ? (
                    rows.length === 0 ? (
                      <p className="border-t px-4 py-3 text-sm text-muted-foreground">Nothing for this return yet.</p>
                    ) : (
                      <ul className="divide-y border-t">
                        {rows.map((document) => (
                          <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <SmartdocThumb src={document.preview} name={document.title} />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="truncate text-sm font-medium">{document.title}</p>
                                  <PhaseBadge phase={document.phase} />
                                </div>
                                <p className="truncate text-sm text-muted-foreground">{document.detail}</p>
                              </div>
                            </div>
                            {document.href && document.action ? (
                              <Button
                                nativeButton={false}
                                variant={document.action === "sign" ? "default" : "outline"}
                                size="sm"
                                className="w-fit"
                                render={<a href={document.href} {...(document.external ? { target: "_blank", rel: "noreferrer" } : {})} />}
                              >
                                {document.action === "sign" ? "Review and sign" : "Download"}
                              </Button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function phaseLabel(phase: DocumentPhase): { label: string; tone: "warning" | "progress" | "success" | "destructive" } {
  switch (phase) {
    case "needed":
      return { label: "Needs you", tone: "warning" };
    case "sent":
      return { label: "Sent", tone: "progress" };
    case "opened":
      return { label: "Opened", tone: "progress" };
    case "signed":
      return { label: "Signed", tone: "success" };
    case "declined":
      return { label: "Declined", tone: "destructive" };
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

function PhaseBadge({ phase }: { phase: DocumentPhase }) {
  const status = phaseLabel(phase);
  return <Badge variant={status.tone}>{status.label}</Badge>;
}
