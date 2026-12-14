"use client";

import type { ReactNode } from "react";

type Person = { id: string; name: string };
type FormAction = (data: FormData) => Promise<void>;

const fieldClass = "h-7 rounded-md border border-input bg-background px-1.5 text-sm";

export function HeaderFacts({
  teammates,
  ownerId,
  reviewerId,
  due,
  nextAction,
  returnHref,
  revision,
  action,
  children,
}: {
  teammates: Person[];
  ownerId: string;
  reviewerId: string;
  due: string;
  nextAction: string;
  returnHref: string;
  revision: number;
  action: FormAction;
  children?: ReactNode;
}) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm leading-none">
    <form key={revision} action={action} className="contents">
      <input type="hidden" name="returnTo" value={returnHref} />
      <input type="hidden" name="nextAction" value={nextAction} />
      <label className="flex h-7 items-center gap-1.5">
        <span className="text-muted-foreground">Preparer</span>
        <select name="owner" aria-label="Preparer" defaultValue={ownerId} className={fieldClass} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
          <option value="">Unassigned</option>
          {teammates.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </label>
      <label className="flex h-7 items-center gap-1.5">
        <span className="text-muted-foreground">Reviewer</span>
        <select name="reviewer" aria-label="Reviewer" defaultValue={reviewerId} className={fieldClass} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
          <option value="">Unassigned</option>
          {teammates.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </label>
      <label className="flex h-7 items-center gap-1.5">
        <span className="text-muted-foreground">Due</span>
        <input type="date" name="due" aria-label="Due date" defaultValue={due} className={fieldClass} onChange={(event) => event.currentTarget.form?.requestSubmit()} />
      </label>
    </form>
    {children}
    </div>
  );
}
