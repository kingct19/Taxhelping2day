"use client";

import { Great_Vibes } from "next/font/google";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";

const script = Great_Vibes({ weight: "400", subsets: ["latin"] });

export function SignaturePad({ allowType = false, defaultName = "" }: { allowType?: boolean; defaultName?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const typeCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasInk = useRef(false);
  const [value, setValue] = useState("");
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [typed, setTyped] = useState("");

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: 0, y: 0 };
    }
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      return;
    }
    drawing.current = true;
    canvas.setPointerCapture(event.pointerId);
    const { x, y } = point(event);
    context.strokeStyle = "#111111";
    context.lineWidth = 2.5;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(x, y);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) {
      return;
    }
    const context = canvasRef.current?.getContext("2d");
    if (!context) {
      return;
    }
    const { x, y } = point(event);
    context.lineTo(x, y);
    context.stroke();
    hasInk.current = true;
    commit();
  }

  function commit() {
    const canvas = canvasRef.current;
    if (canvas && hasInk.current) {
      setValue(canvas.toDataURL("image/png"));
    }
  }

  function end() {
    drawing.current = false;
    commit();
  }

  useEffect(() => {
    if (!allowType || mode !== "type") return;
    const canvas = typeCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let cancelled = false;
    const raw = script.style.fontFamily.split(",")[0]?.trim() || "cursive";
    const family = raw.startsWith("'") || raw.startsWith("\"") || !raw.includes(" ") ? raw : `"${raw}"`;
    void document.fonts.load(`72px ${family}`).catch(() => undefined).then(() => {
      if (cancelled) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      const trimmed = typed.trim().replace(/\s+/g, " ");
      if (!trimmed) {
        setValue("");
        return;
      }
      context.fillStyle = "#111111";
      context.textBaseline = "middle";
      context.textAlign = "center";
      let size = 72;
      context.font = `${size}px ${family}`;
      while (size > 28 && context.measureText(trimmed).width > canvas.width - 64) {
        size -= 2;
        context.font = `${size}px ${family}`;
      }
      context.fillText(trimmed, canvas.width / 2, canvas.height / 2);
      setValue(canvas.toDataURL("image/png"));
    });
    return () => {
      cancelled = true;
    };
  }, [allowType, mode, typed]);

  function chooseMode(next: "draw" | "type") {
    setMode(next);
    setValue("");
    if (next === "type") {
      setTyped((current) => current || defaultName.trim().replace(/\s+/g, " ").slice(0, 80));
    }
  }

  function clear() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    hasInk.current = false;
    setTyped("");
    setValue("");
  }

  return (
    <Field>
      <div className="flex items-center justify-between gap-3">
        <FieldLabel>Signature</FieldLabel>
        {allowType ? (
          <div className="flex gap-1" role="group" aria-label="How to sign">
            <Button type="button" size="sm" aria-pressed={mode === "draw"} variant={mode === "draw" ? "secondary" : "outline"} onClick={() => chooseMode("draw")}>Draw</Button>
            <Button type="button" size="sm" aria-pressed={mode === "type"} variant={mode === "type" ? "secondary" : "outline"} onClick={() => chooseMode("type")}>Type</Button>
          </div>
        ) : null}
      </div>
      {mode === "type" ? (
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value.slice(0, 80))}
          aria-label="Type your signature"
          placeholder={defaultName || "Type your name"}
          autoComplete="off"
          className={`${script.className} h-36 w-full rounded-lg border bg-card px-6 text-center text-5xl outline-none`}
        />
      ) : (
        <canvas
          ref={canvasRef}
          width={640}
          height={180}
          role="img"
          aria-label={allowType ? "Signature drawing area. To sign with the keyboard, choose Type." : "Signature drawing area"}
          className="h-36 w-full touch-none rounded-lg border bg-card"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerLeave={end}
        />
      )}
      <canvas ref={typeCanvasRef} width={640} height={180} className="hidden" aria-hidden="true" />
      <input type="hidden" name="signature" value={value} />
      <FieldDescription>
        {mode === "type"
          ? "Type the name as it should be stamped on the PDF."
          : "Draw your signature with a mouse or finger. It is stamped on the PDF."}
      </FieldDescription>
      <Button type="button" variant="outline" onClick={clear}>
        Clear
      </Button>
    </Field>
  );
}
