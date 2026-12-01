import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function StageMoveForm({
  action,
  needsNote,
  label,
  optionalNote = true,
}: {
  action: (data: FormData) => Promise<void>;
  needsNote: boolean;
  label: string;
  optionalNote?: boolean;
}) {
  return (
    <form action={action} className="grid gap-2">
      {needsNote ? (
        <label className="grid gap-1">
          <span className="text-xs font-medium text-muted-foreground">What did you review?</span>
          <Textarea name="note" required maxLength={500} placeholder="What did the review confirm?" rows={2} />
        </label>
      ) : optionalNote ? (
        <label className="grid gap-1">
          <span className="text-xs font-medium text-muted-foreground">Note for the team</span>
          <Input name="note" maxLength={500} placeholder="Optional" />
        </label>
      ) : null}
      <Button className="w-fit" type="submit" size="sm">{label}</Button>
    </form>
  );
}
