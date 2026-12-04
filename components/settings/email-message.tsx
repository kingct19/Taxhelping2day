"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { defaultEmailTemplates, fillTemplate, type EmailTemplateId } from "@/lib/email-templates";
import { firm } from "@/lib/firm";

const samples: Record<string, string> = {
  client_name: "Maria Ellis",
  firm_name: firm.name,
  portal_link: "a link to their portal",
  item: "their W-2",
  reason: "the photo was too blurry to read",
  year: "2025",
  entity: "Form 1040",
  link: "a link to the return",
  author: "a coworker",
  message: "Can you look at this return?",
  due: "April 15",
  date: "Monday",
  summary: "You have 4 open returns.",
  lines: "Maria Ellis, Form 1040, due April 15",
};

const subjectLimit = 200;
const bodyLimit = 4000;

type Token = { key: string; label: string };
type ChipHandle = { insert: (key: string) => void };

export function EmailMessage({
  id,
  subject,
  body,
  tokens,
}: {
  id: EmailTemplateId;
  subject: string;
  body: string;
  tokens: Token[];
}) {
  const defaults = defaultEmailTemplates()[id];
  const [mode, setMode] = useState<"compose" | "preview">("compose");
  const [subjectValue, setSubjectValue] = useState(subject);
  const [bodyValue, setBodyValue] = useState(body);
  const subjectRef = useRef<ChipHandle>(null);
  const bodyRef = useRef<ChipHandle>(null);

  return (
    <div className="mt-3 grid gap-3">
      <div className="flex justify-end">
        <div className="inline-flex overflow-hidden rounded-md border border-[#e4e1db] dark:border-border">
          <button type="button" className={modeButton(mode === "compose")} onClick={() => setMode("compose")}>Compose</button>
          <button type="button" className={modeButton(mode === "preview")} onClick={() => setMode("preview")}>Preview</button>
        </div>
      </div>
      <div className={mode === "compose" ? "grid gap-3" : "hidden"}>
        <VariableMenu tokens={tokens} onPick={(key) => subjectRef.current?.insert(key)} />
        <div className="grid gap-1">
          <p className="text-xs text-[#78716c] dark:text-muted-foreground">Subject line</p>
          <ChipField
            ref={subjectRef}
            label="Subject line"
            value={subjectValue}
            tokens={tokens}
            max={subjectLimit}
            multiline={false}
            onChange={setSubjectValue}
          />
        </div>
        <VariableMenu tokens={tokens} onPick={(key) => bodyRef.current?.insert(key)} />
        <ChipField
          ref={bodyRef}
          label="Message"
          value={bodyValue}
          tokens={tokens}
          max={bodyLimit}
          multiline
          onChange={setBodyValue}
        />
        <div className="flex justify-end">
          <button
            type="button"
            className="text-xs text-[#78716c] hover:text-[#1c1917] dark:text-muted-foreground dark:hover:text-foreground"
            onClick={() => {
              setSubjectValue(defaults.subject);
              setBodyValue(defaults.body);
            }}
          >
            Restore default message
          </button>
        </div>
      </div>
      <div className={mode === "preview" ? "rounded-lg border border-[#e4e1db] bg-white px-3 py-3 text-sm dark:border-border dark:bg-background" : "hidden"}>
        <p className="font-medium">{fillTemplate(subjectValue, samples) || "Add a subject"}</p>
        <p className="mt-3 whitespace-pre-wrap leading-6">{fillTemplate(bodyValue, samples) || "Add a message"}</p>
      </div>
      <input type="hidden" name={`subject_${id}`} value={subjectValue} />
      <input type="hidden" name={`body_${id}`} value={bodyValue} />
    </div>
  );
}

function VariableMenu({ tokens, onPick }: { tokens: Token[]; onPick: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function close(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        className="inline-flex items-center gap-1 text-sm font-medium text-blue-600"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Add variable
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {open ? (
        <ul className="absolute z-20 mt-1 min-w-44 rounded-lg border border-[#e4e1db] bg-white py-1 shadow-md dark:border-border dark:bg-card">
          {tokens.map((token) => (
            <li key={token.key}>
              <button
                type="button"
                className="block w-full px-3 py-1.5 text-left text-sm hover:bg-blue-50 dark:hover:bg-muted"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onPick(token.key);
                  setOpen(false);
                }}
              >
                {token.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ChipField({
  ref,
  label,
  value,
  tokens,
  max,
  multiline,
  onChange,
}: {
  ref: Ref<ChipHandle>;
  label: string;
  value: string;
  tokens: Token[];
  max: number;
  multiline: boolean;
  onChange: (value: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const written = useRef(value);
  const labels = useRef(new Map(tokens.map((token) => [token.key, token.label])));

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (written.current === value && root.childNodes.length > 0) return;
    paint(root, value, labels.current);
    written.current = value;
  }, [value]);

  useImperativeHandle(ref, () => ({
    insert(key: string) {
      const root = rootRef.current;
      if (!root) return;
      root.focus();
      insertChip(root, key, labels.current.get(key) ?? key);
      emit();
    },
  }));

  function emit() {
    const root = rootRef.current;
    if (!root) return;
    const next = serialize(root);
    written.current = next;
    onChange(next);
  }

  const count = visibleCount(value, labels.current);

  return (
    <div className="flex items-start gap-2 rounded-lg border border-[#e4e1db] bg-white px-2.5 py-2 dark:border-input dark:bg-background">
      <div
        ref={rootRef}
        role="textbox"
        aria-label={label}
        aria-multiline={multiline}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={label}
        className={`min-w-0 flex-1 text-sm leading-6 outline-none empty:before:text-[#a8a29e] empty:before:content-[attr(data-placeholder)] ${multiline ? "min-h-28 whitespace-pre-wrap" : "min-h-6"}`}
        onInput={emit}
        onClick={(event) => {
          const target = event.target;
          if (!(target instanceof HTMLElement) || !target.closest("[data-remove]")) return;
          target.closest("[data-token]")?.remove();
          emit();
        }}
        onKeyDown={(event) => {
          if (!multiline && event.key === "Enter") event.preventDefault();
        }}
        onPaste={(event) => {
          event.preventDefault();
          const root = rootRef.current;
          if (!root) return;
          insertText(root, event.clipboardData.getData("text/plain"));
          emit();
        }}
      />
      <span className={`shrink-0 text-[11px] tabular-nums ${count > max ? "text-rose-700" : "text-[#a8a29e]"}`}>{count}/{max}</span>
    </div>
  );
}

function modeButton(active: boolean): string {
  return active
    ? "bg-[#4b5563] px-3 py-1 text-xs font-medium text-white"
    : "bg-white px-3 py-1 text-xs font-medium text-[#44403c] dark:bg-card dark:text-foreground";
}

function paint(root: HTMLElement, source: string, labels: Map<string, string>) {
  root.replaceChildren();
  for (const part of messageParts(source)) {
    if (part.kind === "text") appendText(root, part.value);
    else root.append(chipElement(part.key, labels.get(part.key) ?? part.key));
  }
}

function messageParts(source: string): Array<{ kind: "text"; value: string } | { kind: "token"; key: string }> {
  const parts: Array<{ kind: "text"; value: string } | { kind: "token"; key: string }> = [];
  const pattern = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ kind: "text", value: source.slice(last, index) });
    parts.push({ kind: "token", key: match[1].toLowerCase() });
    last = index + match[0].length;
  }
  if (last < source.length) parts.push({ kind: "text", value: source.slice(last) });
  return parts;
}

function appendText(root: HTMLElement, value: string) {
  const lines = value.split("\n");
  lines.forEach((line, index) => {
    if (index > 0) root.append(document.createElement("br"));
    if (line) root.append(document.createTextNode(line));
  });
}

function chipElement(key: string, label: string): HTMLSpanElement {
  const chip = document.createElement("span");
  chip.dataset.token = key;
  chip.contentEditable = "false";
  chip.className = "mx-0.5 inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 align-baseline text-xs font-medium text-blue-700";
  chip.append(document.createTextNode(label));
  const remove = document.createElement("button");
  remove.type = "button";
  remove.dataset.remove = "true";
  remove.tabIndex = -1;
  remove.setAttribute("aria-label", `Remove ${label}`);
  remove.className = "text-sm leading-none text-blue-500";
  remove.textContent = "×";
  chip.append(remove);
  return chip;
}

function insertChip(root: HTMLElement, key: string, label: string) {
  const chip = chipElement(key, label);
  const selection = window.getSelection();
  if (selection && selection.rangeCount > 0 && selection.anchorNode && root.contains(selection.anchorNode)) {
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.insertNode(chip);
    range.setStartAfter(chip);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }
  root.append(chip);
}

function insertText(root: HTMLElement, value: string) {
  const node = document.createTextNode(value);
  const selection = window.getSelection();
  if (selection && selection.rangeCount > 0 && selection.anchorNode && root.contains(selection.anchorNode)) {
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }
  root.append(node);
}

function serialize(root: HTMLElement): string {
  let out = "";
  function walk(node: Node) {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        out += child.textContent ?? "";
        return;
      }
      if (!(child instanceof HTMLElement)) return;
      const token = child.dataset.token;
      if (token) {
        out += `{{${token}}}`;
        return;
      }
      if (child.tagName === "BR") {
        out += "\n";
        return;
      }
      if (child.tagName === "DIV" || child.tagName === "P") {
        if (out && !out.endsWith("\n")) out += "\n";
        walk(child);
        return;
      }
      walk(child);
    });
  }
  walk(root);
  return out.replace(/\u00a0/g, " ");
}

function visibleCount(source: string, labels: Map<string, string>): number {
  return source.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, key: string) => labels.get(key.toLowerCase()) ?? match).length;
}
