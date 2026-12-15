"use client";

import { DownloadIcon, UploadIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { bulkInviteClients } from "@/lib/actions";
import { clientImportLimit, clientImportTemplate, parseClientCsv, type ClientImportProblem, type ClientImportResult, type ClientImportRow } from "@/lib/client-import";
import { serviceLabel } from "@/lib/return-workflow";
import { taxpayerTypeLabel } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function statusTone(status: ClientImportResult["status"]) {
  switch (status) {
    case "invited":
      return "success" as const;
    case "skipped":
      return "neutral" as const;
    case "error":
      return "warning" as const;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

function statusLabel(status: ClientImportResult["status"]) {
  switch (status) {
    case "invited":
      return "Invited";
    case "skipped":
      return "Skipped";
    case "error":
      return "Needs a look";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(clientImportTemplate)}`;

export function ImportClientsDialog() {
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ClientImportRow[]>([]);
  const [problems, setProblems] = useState<ClientImportProblem[]>([]);
  const [results, setResults] = useState<ClientImportResult[] | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function reset() {
    setFileName("");
    setRows([]);
    setProblems([]);
    setResults(null);
    setError("");
  }

  async function choose(file: File | undefined) {
    reset();
    if (!file) return;
    setFileName(file.name);
    const parsed = parseClientCsv(await file.text());
    setRows(parsed.rows);
    setProblems(parsed.problems);
  }

  function send() {
    startTransition(async () => {
      const outcome = await bulkInviteClients(rows);
      if (outcome.error) {
        setError(outcome.error);
        return;
      }
      setError("");
      setResults(outcome.results);
    });
  }

  const byEmail = new Map((results ?? []).map((result) => [result.email, result]));
  const counts = results ? { invited: results.filter((item) => item.status === "invited").length, skipped: results.filter((item) => item.status === "skipped").length, failed: results.filter((item) => item.status === "error").length } : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button size="lg" variant="outline" />}>
        <UploadIcon />
        <span className="max-sm:hidden">Import clients</span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import clients</DialogTitle>
          <DialogDescription>
            Upload a CSV with name and email columns, up to {clientImportLimit} at a time. Taxpayer type and services are optional; listing services opens a service file for the current filing year. Everyone who is not already on the desk gets a portal invite.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="file" accept=".csv,text/csv" className="w-full sm:w-auto sm:flex-1" disabled={pending} onChange={(event) => void choose(event.target.files?.[0])} aria-label="CSV file" />
          <Button variant="ghost" size="sm" nativeButton={false} render={<a href={templateHref} download="client-import-template.csv" />}>
            <DownloadIcon />
            Template
          </Button>
        </div>
        {problems.length ? (
          <div role="alert" className="flex max-h-32 flex-col gap-1 overflow-auto rounded-md border border-destructive/30 p-3 text-sm text-destructive">
            {problems.map((problem) => (
              <p key={`${problem.line}-${problem.message}`}>
                {problem.line > 1 ? `Line ${problem.line}: ` : ""}
                {problem.message}
              </p>
            ))}
            {rows.length ? <p className="text-muted-foreground">Those lines will be left out. Fix the file and choose it again to include them.</p> : null}
          </div>
        ) : null}
        {rows.length ? (
          <div className="max-h-80 overflow-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Services</TableHead>
                  {results ? <TableHead>Result</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const result = byEmail.get(row.email);
                  return (
                    <TableRow key={row.email}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell className="text-muted-foreground">{row.email}</TableCell>
                      <TableCell>{row.taxpayerType ? taxpayerTypeLabel(row.taxpayerType) : "—"}</TableCell>
                      <TableCell>{row.services.length ? row.services.map(serviceLabel).join(", ") : "—"}</TableCell>
                      {results ? (
                        <TableCell>
                          {result ? (
                            <div className="flex flex-col items-start gap-1">
                              <Badge variant={statusTone(result.status)}>{statusLabel(result.status)}</Badge>
                              {result.status === "invited" ? null : <span className="text-xs text-muted-foreground">{result.message}</span>}
                            </div>
                          ) : null}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        {counts ? (
          <p className="text-sm" aria-live="polite">
            {counts.invited} invited, {counts.skipped} skipped{counts.failed ? `, ${counts.failed} need a look` : ""}.
          </p>
        ) : null}
        <DialogFooter>
          {results ? (
            <Button onClick={() => setOpen(false)}>Done</Button>
          ) : (
            <Button onClick={send} disabled={pending || rows.length === 0}>
              {pending ? "Sending invites…" : rows.length ? `Invite ${rows.length} ${rows.length === 1 ? "client" : "clients"}` : "Invite clients"}
            </Button>
          )}
        </DialogFooter>
        {fileName && !rows.length && !problems.length ? <p className="text-sm text-muted-foreground">No clients found in {fileName}.</p> : null}
      </DialogContent>
    </Dialog>
  );
}
