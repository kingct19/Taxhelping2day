"use client";

import { useState, useTransition } from "react";
import { RepresentativeSignatureForm } from "@/components/settings/representative-signature-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { saveAssignmentsAction } from "@/lib/assignment-actions";
import { assignmentsError, type PracticeAssignments } from "@/lib/assignments";

export type AssignmentTeammate = { id: string; name: string; email: string };
export type AssignmentDocument = { id: string; name: string };

const fieldClass = "h-9 w-full rounded-lg border border-input bg-background px-3 text-sm";

function sameList(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((item) => right.includes(item));
}

function same(left: PracticeAssignments, right: PracticeAssignments) {
  return left.signerName === right.signerName
    && left.signerEmail === right.signerEmail
    && left.preparerId === right.preparerId
    && left.reviewerId === right.reviewerId
    && sameList(left.autoSign, right.autoSign);
}

export function AssignmentsEditor({
  initial,
  teammates,
  owner,
  signatureSrc,
  documents,
}: {
  initial: PracticeAssignments;
  teammates: AssignmentTeammate[];
  owner: boolean;
  signatureSrc: string | null;
  documents: AssignmentDocument[];
}) {
  const [value, setValue] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [source, setSource] = useState(() => teammates.find((person) => person.email.toLowerCase() === initial.signerEmail.toLowerCase())?.id ?? "custom");
  const [documentQuery, setDocumentQuery] = useState("");
  const dirty = !same(value, baseline);
  const signerSource = source === "custom" || teammates.some((person) => person.id === source) ? source : "custom";
  const needle = documentQuery.trim().toLowerCase();
  const listed = documents
    .filter((document) => document.name.toLowerCase().includes(needle))
    .sort((a, b) => Number(value.autoSign.includes(b.id)) - Number(value.autoSign.includes(a.id)) || a.name.localeCompare(b.name));

  function patch(change: Partial<PracticeAssignments>) {
    setNotice(null);
    setError(null);
    setValue((current) => ({ ...current, ...change }));
  }

  function chooseSigner(next: string) {
    setSource(next);
    if (next === "custom") {
      patch({});
      return;
    }
    const person = teammates.find((item) => item.id === next);
    if (!person) return;
    patch({ signerName: person.name || person.email, signerEmail: person.email });
  }

  function toggleDocument(id: string, on: boolean) {
    patch({ autoSign: on ? [...value.autoSign, id] : value.autoSign.filter((item) => item !== id) });
  }

  function save() {
    const problem = assignmentsError(value, teammates.map((person) => person.id));
    if (problem) {
      setError(problem);
      setNotice(null);
      return;
    }
    startTransition(async () => {
      const result = await saveAssignmentsAction({
        ...value,
        signerName: value.signerName.trim(),
        signerEmail: value.signerEmail.trim().toLowerCase(),
      });
      setError(result.error);
      if (result.error) {
        setNotice(null);
        return;
      }
      const saved = { ...value, signerName: value.signerName.trim(), signerEmail: value.signerEmail.trim().toLowerCase() };
      setValue(saved);
      setBaseline(saved);
      setNotice(saved.autoSign.length > 0
        ? "Saved. Chosen documents are signed with the firm signature, and new files use this handoff."
        : "Saved. New documents go to this email, and new files use this handoff.");
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection
        title="Who signs for the firm"
        description="The client gets every document. The firm signer gets a copy, unless a document below is signed with the saved signature."
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="signer-source">Firm signer</Label>
          <select id="signer-source" className={fieldClass} value={signerSource} onChange={(event) => chooseSigner(event.target.value)}>
            {teammates.map((person) => (
              <option key={person.id} value={person.id}>{person.name || person.email}</option>
            ))}
            <option value="custom">Another email</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="signer-name">Name on the document</Label>
          <Input id="signer-name" value={value.signerName} onChange={(event) => patch({ signerName: event.target.value })} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="signer-email">Email</Label>
          <Input id="signer-email" type="email" value={value.signerEmail} onChange={(event) => { setSource("custom"); patch({ signerEmail: event.target.value }); }} />
          <p className="text-xs text-muted-foreground">DocuSeal sends the firm’s copy here when a document is not signed automatically. The client still gets their own email.</p>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">Firm signature</p>
            <p className="text-xs text-muted-foreground">
              {signatureSrc
                ? "Every document in Smartdocs is listed here, including ones added later. Turn one on to apply this signature. The document shows the date. The file keeps the exact time and a fingerprint of the signature."
                : "Draw or type a signature before a document can be signed automatically. Documents added in Smartdocs show up in this list."}
            </p>
          </div>
          {signatureSrc ? <img src={signatureSrc} alt="Saved firm signature" className="h-16 w-fit rounded-md border bg-white p-2" /> : null}
          {owner ? <RepresentativeSignatureForm saved={Boolean(signatureSrc)} defaultName={value.signerName} /> : <p className="text-sm text-muted-foreground">Only the practice owner can draw or replace this signature.</p>}
          {documents.length === 0 ? <p className="text-sm text-muted-foreground">No documents yet. Add one in Smartdocs and it will show up here.</p> : null}
          {documents.length > 6 ? (
            <Input
              value={documentQuery}
              onChange={(event) => setDocumentQuery(event.target.value)}
              placeholder="Search documents"
              aria-label="Search documents"
            />
          ) : null}
          {documents.length > 0 ? (
            <div className="overflow-hidden rounded-lg border">
              <div className="border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {value.autoSign.length === 0 ? "None signing automatically" : `${value.autoSign.length} signing automatically`}
              </div>
              <div className={documents.length > 6 ? "max-h-64 overflow-y-auto" : undefined}>
                {listed.length === 0 ? <p className="px-3 py-4 text-sm text-muted-foreground">No documents match that search.</p> : null}
                {listed.map((document) => {
                  const on = value.autoSign.includes(document.id);
                  return (
                    <div key={document.id} className="flex items-center justify-between gap-3 border-b px-3 py-2 last:border-b-0">
                      <Label htmlFor={`autosign-${document.id}`} className="min-w-0 truncate font-normal">{document.name}</Label>
                      <Switch
                        id={`autosign-${document.id}`}
                        className="shrink-0"
                        checked={on}
                        disabled={!signatureSrc && !on}
                        onCheckedChange={(checked) => toggleDocument(document.id, checked)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">Payment authorization stays an email. It has no firm signature. A new document needs one firm signature besides the client’s. Save assignments below to keep these choices.</p>
        </div>
      </SettingsSection>
      <SettingsSection
        title="Who works a new file"
        description="Applied when a return is opened. Files already on the desk stay with whoever has them."
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-3">
            {error ? <p role="alert" className="mr-auto text-sm text-destructive">{error}</p> : null}
            {!error && notice ? <p className="mr-auto text-sm text-muted-foreground">{notice}</p> : null}
            <Button type="button" onClick={save} disabled={pending || !dirty}>{pending ? "Saving" : "Save assignments"}</Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="default-preparer">Preparer</Label>
          <select
            id="default-preparer"
            className={fieldClass}
            value={value.preparerId ?? ""}
            onChange={(event) => patch({ preparerId: event.target.value || null })}
          >
            <option value="">Stays with the practice</option>
            {teammates.map((person) => (
              <option key={person.id} value={person.id}>{person.name || person.email}</option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            {value.preparerId ? "New returns open on this teammate’s desk." : "New returns stay unassigned. Open them from the inbox."}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="default-reviewer">Reviewer</Label>
          <select
            id="default-reviewer"
            className={fieldClass}
            value={value.reviewerId ?? ""}
            onChange={(event) => patch({ reviewerId: event.target.value || null })}
          >
            <option value="">No default reviewer</option>
            {teammates.map((person) => (
              <option key={person.id} value={person.id}>{person.name || person.email}</option>
            ))}
          </select>
        </div>
      </SettingsSection>
    </div>
  );
}
