"use client";

import { useId, useRef, useState } from "react";
import {
  SignaturePad,
  SignaturePadArea,
  SignaturePadClear,
  SignaturePadControls,
  SignaturePadGuide,
  SignaturePadPlaceholder,
  type SignaturePadApi,
  type SignaturePadStroke,
} from "@/components/reui/signature-pad";
import { attestEfile } from "@/lib/actions";
import type { EfileSigner } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function isRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}

function typedSignature(name: string) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return Promise.reject(new Error("Sign the return."));
  const size = 64;
  const font = `italic 500 ${size}px "Playfair Display", serif`;
  context.font = font;
  const width = Math.ceil(context.measureText(name).width) + 32;
  canvas.width = width * 2;
  canvas.height = 192;
  context.scale(2, 2);
  context.font = font;
  context.fillStyle = "#151515";
  context.fillText(name, 16, 72);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Sign the return."))), "image/png");
  });
}

export function ReturnSignForm({
  returnId,
  signer,
  returnVersion,
  defaultName,
}: {
  returnId: string;
  signer: EfileSigner;
  returnVersion: number;
  defaultName: string;
}) {
  const id = useId();
  const pad = useRef<SignaturePadApi>(null);
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [strokes, setStrokes] = useState<SignaturePadStroke[]>([]);
  const [typed, setTyped] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const ready = mode === "draw" ? strokes.length > 0 : typed.trim().length > 1;

  async function submit(formData: FormData) {
    if (!ready) {
      setError("Sign the return.");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const blob = mode === "draw" ? await pad.current?.toBlob({ type: "image/png" }) : await typedSignature(typed.trim());
      if (!blob) {
        setError("Sign the return.");
        setPending(false);
        return;
      }
      formData.set("signature", new File([blob], "signature.png", { type: "image/png" }));
      if (mode === "type") formData.set("name", typed.trim());
      const result = await attestEfile(returnId, formData);
      if (result?.error) {
        setError(result.error);
        setPending(false);
      }
    } catch (reason) {
      if (isRedirect(reason)) throw reason;
      setError("Sign the return.");
      setPending(false);
    }
  }

  return (
    <form action={submit} className="flex flex-col gap-3 border-t pt-3">
      <input type="hidden" name="signer" value={signer} />
      <Tabs value={mode} onValueChange={(value) => setMode(value === "type" ? "type" : "draw")}>
        <TabsList>
          <TabsTrigger value="draw">Draw</TabsTrigger>
          <TabsTrigger value="type">Type</TabsTrigger>
        </TabsList>
        <TabsContent value="draw">
          <SignaturePad apiRef={pad} value={strokes} onValueChange={setStrokes}>
            <SignaturePadArea className="h-40" aria-label={signer === "spouse" ? "Spouse signature" : "Your signature"}>
              <SignaturePadGuide />
              <SignaturePadPlaceholder />
              <SignaturePadControls position="top-end">
                <SignaturePadClear variant="ghost" />
              </SignaturePadControls>
            </SignaturePadArea>
          </SignaturePad>
        </TabsContent>
        <TabsContent value="type">
          <div className="flex flex-col gap-3">
            <Field>
              <FieldLabel htmlFor={`${id}-typed`}>Full name</FieldLabel>
              <Input
                id={`${id}-typed`}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="name"
                placeholder={signer === "spouse" ? "Spouse name, as it appears on the return" : "Your name, as it appears on the return"}
              />
            </Field>
            <p aria-hidden="true" className="flex h-20 items-center justify-center border-b border-dashed px-4">
              {typed.trim() ? (
                <span className="truncate font-serif text-3xl italic">{typed.trim()}</span>
              ) : (
                <span className="text-sm text-muted-foreground">Your typed signature appears here</span>
              )}
            </p>
          </div>
        </TabsContent>
      </Tabs>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1" type="checkbox" name="confirm" value="yes" required />
        I authorize the firm to e-file version {returnVersion} of this return.
      </label>
      <Button className="w-fit" type="submit" disabled={pending || !ready}>Approve and sign</Button>
    </form>
  );
}
