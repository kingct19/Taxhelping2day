import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { firm } from "@/lib/firm";
import type { EfileSigner } from "@/lib/types";

export type EfileRecordInput = {
  signer: EfileSigner;
  signerName: string;
  taxpayerName: string;
  taxYear: number;
  entity: string;
  returnVersion: number;
  signed?: { at: Date; typedName: string; signaturePng: Buffer | null; evidence: string };
};

function signerLabel(signer: EfileSigner) {
  switch (signer) {
    case "taxpayer":
      return "Taxpayer";
    case "spouse":
      return "Spouse";
    default: {
      const unhandled: never = signer;
      return unhandled;
    }
  }
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function efileRecordName(input: Pick<EfileRecordInput, "signer" | "taxYear" | "returnVersion">) {
  return `Form 8879 authorization, ${input.taxYear}, ${signerLabel(input.signer).toLowerCase()}, version ${input.returnVersion}.pdf`;
}

/** Without `signed`, the page carries DocuSeal text tags so the signer fills the signature and date. */
export async function buildEfileRecord(input: EfileRecordInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const page = pdf.addPage([612, 792]);
  let y = 730;
  const draw = (text: string, size = 11, used = font) => {
    for (const line of wrap(text.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?"), 95)) {
      page.drawText(line, { x: 72, y, size, font: used, color: rgb(0, 0, 0) });
      y -= size + 5;
    }
    y -= 6;
  };
  const role = signerLabel(input.signer);
  draw("IRS e-file Signature Authorization (Form 8879)", 16, bold);
  draw(`${firm.legalName}, Electronic Return Originator`);
  draw(`Return: ${input.taxYear} ${input.entity || "individual"} return for ${input.taxpayerName || "the taxpayer"}, version ${input.returnVersion}.`);
  draw(`Signer: ${input.signerName || role} (${role.toLowerCase()}).`);
  draw(
    "Under penalties of perjury, I declare that I have examined a copy of the electronic income tax return for this version, including accompanying schedules and statements, and to the best of my knowledge and belief it is true, correct, and complete. I authorize the Electronic Return Originator to enter or generate my PIN as my signature on this return, and to transmit it to the IRS. If the return changes, the firm will ask me to sign again.",
  );
  draw(
    "This page records the authorization. The firm keeps Form 8879 with the return amounts from its tax software and gives a copy on request.",
    10,
  );
  y -= 12;
  if (input.signed) {
    const signed = input.signed;
    if (signed.signaturePng) {
      const png = await pdf.embedPng(signed.signaturePng);
      const scale = Math.min(200 / png.width, 60 / png.height, 1);
      page.drawImage(png, { x: 72, y: y - png.height * scale, width: png.width * scale, height: png.height * scale });
      y -= png.height * scale + 10;
    }
    if (signed.typedName) draw(`/s/ ${signed.typedName}`, 13, bold);
    draw(`${role} signature, signed ${signed.at.toISOString()}.`);
    draw(signed.evidence, 9);
  } else {
    draw(`{{${role} signature;role=${role};type=signature;width=220;height=60}}`);
    draw(`Date: {{${role} date;role=${role};type=date}}`);
  }
  return pdf.save();
}
