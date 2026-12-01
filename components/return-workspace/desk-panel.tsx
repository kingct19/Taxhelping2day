import { CheckIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveReturnDesk } from "@/lib/actions";
import type { CheckItem, DeskIssue, ReturnDesk } from "@/lib/return-desk";
import { returnFieldClass } from "@/lib/return-progress";

type Person = { id: string; name: string };

export function DeskChecklist({
  profileId,
  returnId,
  revision,
  area,
  items,
  saved,
}: {
  profileId: string;
  returnId: string;
  revision: number;
  area: "preparation" | "review";
  items: CheckItem[];
  saved: ReturnDesk["preparationChecks"];
}) {
  const action = saveReturnDesk.bind(null, profileId, returnId, revision);
  return (
    <ul className="grid gap-1.5">
      {items.map((item) => {
        const done = Boolean(saved[item.key]?.done);
        return (
          <li key={item.key}>
            <form action={action}>
              <input type="hidden" name="intent" value="check" />
              <input type="hidden" name="area" value={area} />
              <input type="hidden" name="key" value={item.key} />
              <input type="hidden" name="done" value={done ? "0" : "1"} />
              <button
                type="submit"
                aria-pressed={done}
                className={done
                  ? "flex w-full items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  : "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"}
              >
                <span
                  aria-hidden
                  className={done
                    ? "flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-primary bg-primary text-primary-foreground"
                    : "inline-block size-4 shrink-0 rounded-[4px] border border-input"}
                >
                  {done ? <CheckIcon className="size-3.5" /> : null}
                </span>
                <span className={done ? "min-w-0 flex-1 text-sm text-muted-foreground" : "min-w-0 flex-1 text-sm"}>{item.label}</span>
                {!done && item.required ? <Badge variant="warning">Needed</Badge> : null}
              </button>
            </form>
          </li>
        );
      })}
    </ul>
  );
}

export function DeskIssues({
  profileId,
  returnId,
  revision,
  area,
  issues,
  teammates,
}: {
  profileId: string;
  returnId: string;
  revision: number;
  area: "preparation" | "review";
  issues: DeskIssue[];
  teammates: Person[];
}) {
  const action = saveReturnDesk.bind(null, profileId, returnId, revision);
  const rows = issues.filter((issue) => issue.area === area);
  return (
    <div className="grid gap-3">
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Nothing to fix.</p> : (
        <ul className="grid gap-2">
          {rows.map((issue) => (
            <li key={issue.id} className="flex items-start justify-between gap-3 rounded-lg border px-3 py-3 text-sm">
              <div className="min-w-0">
                <p className={issue.status === "resolved" ? "text-muted-foreground" : "font-medium"}>{issue.title}</p>
                {issue.detail ? <p className="mt-0.5 line-clamp-2 text-muted-foreground">{issue.detail}</p> : null}
                {issue.status === "open" && (issue.blocking || issue.priority === "high") ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {issue.blocking ? "Stops the return" : "Do this first"}
                  </p>
                ) : null}
                {issue.status === "resolved" ? <p className="mt-1 text-xs text-muted-foreground">Done</p> : null}
              </div>
              <form action={action} className="shrink-0">
                <input type="hidden" name="intent" value={issue.status === "open" ? "resolve" : "reopen"} />
                <input type="hidden" name="id" value={issue.id} />
                <Button type="submit" size="sm" variant={issue.status === "open" ? "default" : "outline"}>{issue.status === "open" ? "Done" : "Undo"}</Button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form action={action} className="grid gap-2 border-t pt-3">
        <input type="hidden" name="intent" value="issue" />
        <input type="hidden" name="area" value={area} />
        <div className="flex items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1">
            <span className="text-xs font-medium text-muted-foreground">What needs attention?</span>
            <Input name="title" required maxLength={120} placeholder="Missing W-2, wrong dependent…" />
          </label>
          <Button type="submit" size="sm" className="shrink-0">Add</Button>
        </div>
        <details>
          <summary className="cursor-pointer text-xs text-muted-foreground">Add detail</summary>
          <div className="mt-2 grid gap-3">
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Description</span>
              <Textarea name="detail" maxLength={1000} rows={2} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Priority</span>
              <select className={returnFieldClass} name="priority" defaultValue="normal">
                <option value="high">Do this first</option>
                <option value="normal">Normal</option>
                <option value="low">When there is time</option>
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Assigned to</span>
              <select className={returnFieldClass} name="assignee" defaultValue="">
                <option value="">Unassigned</option>
                {teammates.map((person) => (
                  <option key={person.id} value={person.id}>{person.name}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="blocking" value="1" />
              This stops the return until it is fixed
            </label>
          </div>
        </details>
      </form>
    </div>
  );
}
