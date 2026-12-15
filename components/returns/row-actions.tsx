"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { returnFieldClass } from "@/lib/return-progress";

type Person = { id: string; name: string };
type FormAction = (data: FormData) => Promise<void>;
type FileAction = () => Promise<void>;

export function RowActions({
  href,
  assignAction,
  closeAction,
  reopenAction,
  teammates,
  owner,
  due,
  nextAction,
  closed,
}: {
  href: string;
  assignAction: FormAction;
  closeAction: FileAction;
  reopenAction: FileAction;
  teammates: Person[];
  owner: string;
  due: string;
  nextAction: string;
  closed: boolean;
}) {
  const [assignOpen, setAssignOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [reopening, startReopen] = useTransition();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" size="sm" className="w-fit" />}>
          Actions
          <ChevronDownIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setAssignOpen(true)}>Assign</DropdownMenuItem>
            <DropdownMenuItem nativeButton={false} render={<Link href={href} />}>Open</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {closed ? (
            <DropdownMenuItem disabled={reopening} onClick={() => startReopen(() => reopenAction())}>{reopening ? "Reopening…" : "Reopen"}</DropdownMenuItem>
          ) : (
            <DropdownMenuItem variant="destructive" onClick={() => setCloseOpen(true)}>Close file</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign this file</DialogTitle>
            <DialogDescription>Who is preparing it, and when it is due.</DialogDescription>
          </DialogHeader>
          <form
            key={`${owner}\0${due}\0${nextAction}`}
            action={async (data) => {
              await assignAction(data);
              setAssignOpen(false);
            }}
            className="grid gap-3"
          >
            <label className="grid gap-1 text-sm">
              Preparer
              <select className={returnFieldClass} name="owner" defaultValue={owner}>
                <option value="">Unassigned</option>
                {teammates.map((person) => (
                  <option key={person.id} value={person.id}>{person.name}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Due date
              <Input type="date" name="due" defaultValue={due} />
            </label>
            <label className="grid gap-1 text-sm">
              Note for the team
              <Input name="nextAction" maxLength={500} defaultValue={nextAction} placeholder="What should the next preparer know?" />
            </label>
            <DialogFooter>
              <Button type="submit" size="sm">Save assignment</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Close this file</DialogTitle>
            <DialogDescription>The file is marked Canceled. Nothing is deleted. It stays on the list, and you can reopen it from Actions.</DialogDescription>
          </DialogHeader>
          <form action={closeAction}>
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setCloseOpen(false)}>Keep it open</Button>
              <Button type="submit" size="sm" variant="destructive">Close file</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
