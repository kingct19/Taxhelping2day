import { readFile } from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { firm } from "@/lib/firm";
import type { BankMethod, PoaParty } from "@/lib/intake-forms";
import { auditRepresentationTerms } from "@/lib/letter-services";
import { taxFormFor, type Profile, type SignatureKind } from "@/lib/types";

const prefix = "topmostSubform[0]";

function fill(form: ReturnType<PDFDocument["getForm"]>, name: string, value: string) {
  try {
    form.getTextField(name).setText(value.slice(0, 80));
  } catch {
    return;
  }
}

export type FeePermission = {
  amount: string;
  service: string;
  interval: string;
  cardLast4: string | null;
};

export async function buildSignedPdf(input: {
  kind: SignatureKind;
  profile: Profile;
  taxId: string | null;
  signaturePng: Buffer;
  signedAt: Date;
  ip: string;
  userAgent: string;
  poaParty?: PoaParty;
  spouseTaxId?: string | null;
  bank?: { method: BankMethod; bankName: string; routing: string; account: string; accountType: "checking" | "savings" };
  services?: string[];
  retainerRequired?: boolean;
  auditIncluded?: boolean;
  businessName?: string;
  fee?: FeePermission;
  representativeSignature?: Buffer | null;
}): Promise<Uint8Array> {
  switch (input.kind) {
    case "poa":
    case "poa_spouse":
    case "poa_business":
      return buildPoa(input);
    case "bank":
      return buildBank(input);
    case "engagement":
      return buildEngagement(input);
    default: {
      const exhaustive: never = input.kind;
      return exhaustive;
    }
  }
}

function wrap(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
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

async function buildEngagement(input: {
  profile: Profile;
  signaturePng: Buffer;
  signedAt: Date;
  ip: string;
  userAgent: string;
  services?: string[];
  retainerRequired?: boolean;
  auditIncluded?: boolean;
  businessName?: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const png = await pdf.embedPng(input.signaturePng);
  const address = [input.profile.address, input.profile.city, input.profile.state, input.profile.zip].filter(Boolean).join(", ");
  const services = input.services?.length ? input.services : ["Tax Filing Services"];
  const business = input.businessName?.trim() ?? "";
  const title = business ? "Business Engagement Letter" : "Tax Client Engagement Letter";
  const retainer = input.retainerRequired
    ? "A retainer or a monthly payment is required before bookkeeping, tax advisory, or QuickBooks work begins. The retainer is applied to those services. A new letter is sent before any service outside this list is billed."
    : "No retainer is required unless the client and TaxHelping2Day LLC agree to one in writing.";
  const paragraphs = [
    `${firm.legalName}, ${firm.mailingAddress}, ${firm.city}, ${firm.region} ${firm.postalCode}.`,
    `This agreement is made on ${input.signedAt.toLocaleDateString("en-US")} between ${firm.legalName} ("Tax Accountant") and ${input.profile.name || "the client"} ("Client")${business ? `, ${business}` : ""}, ${address || "address on file"}.`,
    "The parties agree to the following terms for bookkeeping and tax accounting services. TaxHelping2Day LLC provides the services as an independent contractor, in exchange for fees.",
    `Services: ${services.join(", ")}.`,
    ...(input.auditIncluded ? [auditRepresentationTerms] : []),
    `${firm.legalName} will follow generally accepted bookkeeping and accounting practices and applicable federal and state law while performing these services.`,
    "Payment or a payment arrangement is due when services are engaged.",
    retainer,
    "The arrangement continues from the date of this letter until the client ends it with 30 days' written notice. If the firm has performed the services, the client pays any remaining balance after termination.",
    "The client is solely responsible for the financial information, materials, and documents needed for the services. The client is responsible for the accuracy of that information. TaxHelping2Day LLC is not liable for errors that come from inaccurate information the client supplied.",
    `${firm.legalName} is an independent contractor, not an employee, agent, or broker of the client. The firm is responsible for taxes on its own fees. The client does not withhold taxes from those fees.`,
    "The firm may see confidential information about the client's business, finances, and records. The firm will hold that information in confidence and will not disclose it to a third party, or use it for another purpose, without the client's prior written permission, except as the services or the law require. This duty survives the end of the agreement.",
    "The firm will not assign this agreement or delegate its duties without the client's prior written consent.",
    "Notices, bills, invoices, and reports are received on the day they are delivered by hand, mail, or email during business hours.",
    "This agreement is governed by federal law and the laws of the State of Texas.",
    "Disputes are settled by arbitration in Texas before a single arbitrator under the commercial rules of the American Arbitration Association. The award is final and binding.",
    "If a provision is held illegal or unenforceable, the rest of the agreement remains in effect.",
  ];
  let page = pdf.addPage([612, 792]);
  let y = 740;
  const drawLine = (line: string, size: number, used: Awaited<ReturnType<PDFDocument["embedFont"]>>) => {
    if (y < 72) {
      page = pdf.addPage([612, 792]);
      y = 740;
    }
    page.drawText(line, { x: 54, y, size, font: used, color: rgb(0.1, 0.1, 0.1) });
    y -= size + 4;
  };
  drawLine(title, 16, bold);
  y -= 6;
  for (const paragraph of paragraphs) {
    for (const line of wrap(paragraph, 92)) drawLine(line, 10, font);
    y -= 6;
  }
  drawLine("Client signature", 11, bold);
  if (y < 140) {
    page = pdf.addPage([612, 792]);
    y = 740;
  }
  page.drawImage(png, { x: 54, y: y - 56, width: 180, height: 48 });
  page.drawText(input.signedAt.toLocaleDateString("en-US"), { x: 260, y: y - 24, size: 10, font });
  drawAudit(page, font, input, Math.max(72, y - 120));
  return pdf.save();
}

function bankMethodLabel(method: BankMethod): string {
  switch (method) {
    case "direct_deposit":
      return "Direct deposit of a refund";
    case "paper_check":
      return "Refund by check";
    case "balance_draft":
      return "Draft a balance due from the account below";
    default: {
      const exhaustive: never = method;
      return exhaustive;
    }
  }
}

async function buildBank(input: {
  profile: Profile;
  signaturePng: Buffer;
  signedAt: Date;
  ip: string;
  userAgent: string;
  bank?: { method: BankMethod; bankName: string; routing: string; account: string; accountType: "checking" | "savings" };
  fee?: FeePermission;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const png = await pdf.embedPng(input.signaturePng);
  const bank = input.bank;
  page.drawText("CREDIT AND BANK AUTHORIZATION", { x: 54, y: 740, size: 16, font: bold });
  const lines = [
    firm.legalName,
    "",
    `Client: ${input.profile.name || input.profile.email}`,
    `Handling: ${bank ? bankMethodLabel(bank.method) : "Not recorded"}`,
    bank?.bankName ? `Bank: ${bank.bankName}` : "",
    bank?.routing ? `Routing number: ${bank.routing}` : "",
    bank?.account ? `Account: ${bank.accountType} ${bank.account}` : "",
    "",
    "The client authorizes the firm to use these instructions on the tax return.",
    input.fee
      ? `${input.profile.name || "The client"} gives ${firm.legalName} permission to charge the card or bank account on file for approved services. Amount authorized: ${input.fee.amount || "as invoiced"}. Service: ${input.fee.service || "tax preparation"}. Schedule: ${input.fee.interval || "as billed"}.${input.fee.cardLast4 ? ` Card ending ${input.fee.cardLast4}.` : " The card number is collected by Stripe and is not stored here."}`
      : "Fee charges use the card saved in Stripe. The full card number and CVV are not stored in this portal.",
  ].filter((line) => line !== "");
  let y = 700;
  for (const line of lines) {
    page.drawText(line, { x: 54, y, size: 12, font, color: rgb(0.1, 0.1, 0.1) });
    y -= 18;
  }
  page.drawText("Signature", { x: 54, y: y - 12, size: 11, font: bold });
  page.drawImage(png, { x: 54, y: y - 80, width: 180, height: 48 });
  drawAudit(page, font, input, 160);
  return pdf.save();
}

async function buildPoa(input: {
  kind: SignatureKind;
  profile: Profile;
  taxId: string | null;
  spouseTaxId?: string | null;
  signaturePng: Buffer;
  signedAt: Date;
  ip: string;
  userAgent: string;
  representativeSignature?: Buffer | null;
}): Promise<Uint8Array> {
  const bytes = await readFile(path.join(process.cwd(), "assets/forms/f2848.pdf"));
  const pdf = await PDFDocument.load(bytes);
  const form = pdf.getForm();
  const party = input.kind === "poa_spouse" ? "spouse" : input.kind === "poa_business" ? "business" : "taxpayer";
  const name = party === "spouse" ? input.profile.spouseName || input.profile.name : input.profile.name;
  const taxId = party === "spouse" ? input.spouseTaxId ?? null : input.taxId;
  const address = [input.profile.address, input.profile.city, input.profile.state, input.profile.zip]
    .filter(Boolean)
    .join(", ");
  fill(form, `${prefix}.Page1[0].TaxpayerName[0]`, name);
  fill(form, `${prefix}.Page1[0].TaxpayerAddress[0]`, address);
  fill(form, `${prefix}.Page1[0].TaxpayerTelephone[0]`, input.profile.phone);
  const businessId = party === "business" || input.profile.taxpayerType !== "individual";
  if (!businessId && taxId) {
    fill(form, `${prefix}.Page1[0].TaxpayerIDSSN[0]`, taxId);
  }
  if (businessId && taxId) {
    fill(form, `${prefix}.Page1[0].TaxpayerIDEIN[0]`, taxId);
  }
  fill(form, `${prefix}.Page1[0].RepresentativesName1[0]`, firm.representative);
  fill(form, `${prefix}.Page1[0].RepresentativesAddress1[0]`, `${firm.legalName}, ${firm.representativeAddress}`);
  fill(form, `${prefix}.Page1[0].TelephoneNo1[0]`, firm.phone);
  fill(form, `${prefix}.Page1[0].Table_Line3[0].BodyRow1[0].Description1[0]`, "Income tax");
  fill(form, `${prefix}.Page1[0].Table_Line3[0].BodyRow1[0].TaxForm1[0]`, taxFormFor(input.profile.taxpayerType));
  fill(form, `${prefix}.Page1[0].Table_Line3[0].BodyRow1[0].Years1[0]`, input.profile.taxYears);
  fill(form, `${prefix}.Page2[0].PrintNameTaxpayer[0]`, name);
  fill(form, `${prefix}.Page2[0].Table_PartII[0].BodyRow1[0].Designation1[0]`, firm.designation);
  fill(form, `${prefix}.Page2[0].Table_PartII[0].BodyRow1[0].Jurisdiction1[0]`, "IRS");
  try {
    form.flatten();
  } catch {
    // The IRS file mixes XFA and AcroForm data. Keep the filled fields if flatten fails.
  }
  const png = await pdf.embedPng(input.signaturePng);
  const page = pdf.getPages()[1];
  page.drawImage(png, { x: 36, y: 548, width: 170, height: 36 });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  if (input.representativeSignature) {
    const representative = await pdf.embedPng(input.representativeSignature);
    page.drawImage(representative, { x: 50, y: 118, width: 160, height: 28 });
    page.drawText(input.signedAt.toLocaleDateString("en-US"), { x: 220, y: 126, size: 9, font });
  }
  page.drawText(input.signedAt.toLocaleDateString("en-US"), {
    x: 220,
    y: 558,
    size: 9,
    font,
  });
  const audit = pdf.addPage([612, 792]);
  audit.drawText("Electronic signature record", { x: 54, y: 740, size: 16, font });
  drawAudit(audit, font, input, 700);
  audit.drawText("Staff uploads this file at IRS.gov/Submit2848. The portal does not submit it.", {
    x: 54,
    y: 560,
    size: 11,
    font,
  });
  audit.drawText("Representative address uses the public Hamilton listing until the firm confirms it.", {
    x: 54,
    y: 540,
    size: 11,
    font,
  });
  if (!input.representativeSignature) {
    audit.drawText("The representative signature for Part II is not on file yet.", { x: 54, y: 520, size: 11, font });
  }
  return pdf.save();
}

function drawAudit(
  page: ReturnType<PDFDocument["getPages"]>[number],
  font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
  input: { profile: Profile; signedAt: Date; ip: string; userAgent: string },
  startY: number,
) {
  const lines = [
    `Signer email: ${input.profile.email}`,
    `Signed at: ${input.signedAt.toISOString()}`,
    `IP address: ${input.ip}`,
    `Browser: ${input.userAgent.slice(0, 140)}`,
  ];
  let y = startY;
  for (const line of lines) {
    page.drawText(line, { x: 54, y, size: 10, font, color: rgb(0.15, 0.15, 0.15) });
    y -= 16;
  }
}
