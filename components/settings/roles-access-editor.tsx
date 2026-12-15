"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { accessAreaCopy, accessAreas, type AccessArea, type StaffAccess } from "@/lib/access";
import { saveDefaultStaffAccessAction, saveStaffAccessAction } from "@/lib/access-actions";
import { rankLabel, staffRanks, type StaffRank } from "@/lib/teammates";

export type StaffAccessPerson = {
  id: string;
  name: string;
  email: string;
  staffRank: StaffRank;
  access: StaffAccess;
};

type Grant = boolean | "default";

type RoleRow = { id: string; label: string; hint: string; grants: Record<StaffRank, Grant> };

const fixed = (owner: boolean, admin: boolean, staff: boolean): Record<StaffRank, Grant> => ({ owner, admin, staff });

const roleRows: RoleRow[] = [
  { id: "desk", label: "Desk and client basics", hint: "Dashboard, inbox, contacts, returns, tasks, and messages on every file.", grants: fixed(true, true, true) },
  ...accessAreas.map((area) => ({ id: area, label: accessAreaCopy(area).label, hint: accessAreaCopy(area).hint, grants: { owner: true, admin: true, staff: "default" as const } })),
  { id: "settings", label: "Practice settings", hint: "Every settings page except the person's own profile and notifications.", grants: fixed(true, true, false) },
  { id: "staff-access", label: "Change Staff access", hint: "Turn sensitive areas on or off for each Staff teammate.", grants: fixed(true, true, false) },
  { id: "teammates", label: "Invite teammates and change roles", hint: "Only an owner adds teammates or changes someone's role or status.", grants: fixed(true, false, false) },
  { id: "integrations", label: "Integrations", hint: "Connect or disconnect QuickBooks, Stripe, Monday, Google, and Resend.", grants: fixed(true, false, false) },
];

const defaultRowId = "default";

function isAccessArea(id: string): id is AccessArea {
  return accessAreas.some((area) => area === id);
}

function sameAccess(left: StaffAccess, right: StaffAccess): boolean {
  return accessAreas.every((area) => left[area] === right[area]);
}

function Person({ name, email }: { name: string; email: string }) {
  return (
    <TableCell className="max-w-64">
      <p className="truncate font-medium">{name || email}</p>
      <p className="truncate text-xs text-muted-foreground">{email}</p>
    </TableCell>
  );
}

export function RolesAccessEditor({ people, defaults }: { people: StaffAccessPerson[]; defaults: StaffAccess }) {
  const configurable = people.filter((person) => person.staffRank === "staff");
  const full = people.filter((person) => person.staffRank !== "staff");
  const initial: Record<string, StaffAccess> = {
    [defaultRowId]: defaults,
    ...Object.fromEntries(configurable.map((person) => [person.id, person.access])),
  };
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const changed = Object.keys(values).filter((id) => !sameAccess(values[id], baseline[id]));

  function toggle(id: string, area: AccessArea, checked: boolean) {
    setNotice(null);
    setError(null);
    setValues((current) => ({ ...current, [id]: { ...current[id], [area]: checked } }));
  }

  function reset() {
    setValues(baseline);
    setNotice(null);
    setError(null);
  }

  function save() {
    startTransition(async () => {
      for (const id of changed) {
        const result = id === defaultRowId
          ? await saveDefaultStaffAccessAction(values[id])
          : await saveStaffAccessAction({ id, access: values[id] });
        if (result.error) {
          setError(result.error);
          setNotice(null);
          return;
        }
        setBaseline((current) => ({ ...current, [id]: values[id] }));
      }
      setError(null);
      setNotice("Saved. Staff see only the areas turned on for them.");
    });
  }

  function roleCell(row: RoleRow, rank: StaffRank) {
    const grant = row.grants[rank];
    if (grant === "default" && isAccessArea(row.id)) {
      const area = row.id;
      return (
        <Switch
          aria-label={`${row.label} for new Staff`}
          checked={values[defaultRowId][area]}
          disabled={pending}
          onCheckedChange={(checked) => toggle(defaultRowId, area, checked)}
        />
      );
    }
    return <Switch aria-label={`${row.label} for ${rankLabel(rank)}`} checked={grant === true} disabled />;
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-8">
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold">Roles</h2>
            <p className="text-sm text-muted-foreground">
              What each role can do. Owner and Admin are fixed. The Staff column for sensitive areas is the starting point for each newly invited Staff teammate.
            </p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Permission</TableHead>
                {staffRanks.map((rank) => <TableHead key={rank} className="w-28 text-center">{rankLabel(rank)}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {roleRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="max-w-80">
                    <p className="font-medium">{row.label}</p>
                    <p className="truncate text-xs text-muted-foreground" title={row.hint}>{row.hint}</p>
                  </TableCell>
                  {staffRanks.map((rank) => <TableCell key={rank} className="text-center">{roleCell(row, rank)}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold">Teammates</h2>
            <p className="text-sm text-muted-foreground">Turn on the sensitive areas each Staff teammate needs. Owners and admins always see everything.</p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Teammate</TableHead>
                {accessAreas.map((area) => (
                  <TableHead key={area} className="w-28 text-center" title={accessAreaCopy(area).hint}>{accessAreaCopy(area).label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {configurable.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={accessAreas.length + 1} className="text-muted-foreground">No Staff teammates yet. New ones start with the Staff column above.</TableCell>
                </TableRow>
              ) : null}
              {configurable.map((person) => (
                <TableRow key={person.id}>
                  <Person name={person.name} email={person.email} />
                  {accessAreas.map((area) => (
                    <TableCell key={area} className="text-center">
                      <Switch
                        aria-label={`${accessAreaCopy(area).label} for ${person.name || person.email}`}
                        checked={values[person.id][area]}
                        disabled={pending}
                        onCheckedChange={(checked) => toggle(person.id, area, checked)}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              {full.map((person) => (
                <TableRow key={person.id}>
                  <Person name={person.name} email={person.email} />
                  <TableCell colSpan={accessAreas.length} className="text-center">
                    <Badge variant="info">{rankLabel(person.staffRank)} · Full access</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </CardContent>
      <CardFooter className="justify-end border-t">
        <div className="flex w-full flex-wrap items-center justify-end gap-3">
          {error ? <p role="alert" className="mr-auto text-sm text-destructive">{error}</p> : null}
          {!error && notice ? <p className="mr-auto text-sm text-muted-foreground">{notice}</p> : null}
          {changed.length > 0 && !pending ? <p className="mr-auto text-sm text-muted-foreground">{changed.length === 1 ? "1 unsaved change" : `${changed.length} unsaved changes`}</p> : null}
          <Button type="button" variant="outline" onClick={reset} disabled={pending || changed.length === 0}>Discard</Button>
          <Button type="button" onClick={save} disabled={pending || changed.length === 0}>
            {pending ? "Saving" : "Save access"}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
