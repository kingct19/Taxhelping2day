import { z } from "zod";
import { serviceLines, taxpayerTypes, type ServiceLine } from "@/lib/types";

export const clientImportLimit = 200;

export const clientImportTemplate = [
  "name,email,taxpayer_type,services",
  "Jordan Lee,jordan@example.com,individual,tax_return",
  "Lee Holdings LLC,books@leeholdings.example,business,bookkeeping;payroll",
  "",
].join("\n");

export const clientImportRow = z.object({
  name: z.string().trim().min(1, "Add a name.").max(150, "Keep the name under 150 characters."),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email.")),
  taxpayerType: z.enum(taxpayerTypes).nullable(),
  services: z.array(z.enum(serviceLines)),
});

export type ClientImportRow = z.infer<typeof clientImportRow>;

export const clientImportRows = z.array(clientImportRow).min(1, "Add at least one client.").max(clientImportLimit, `Import up to ${clientImportLimit} clients at a time.`);

export type ClientImportProblem = { line: number; message: string };

export type ClientImportResult = { email: string; name: string; status: "invited" | "skipped" | "error"; message: string };

const serviceAliases: Record<string, ServiceLine> = {
  tax: "tax_return",
  tax_return: "tax_return",
  tax_preparation: "tax_return",
  bookkeeping: "bookkeeping",
  payroll: "payroll",
  estimates: "estimates",
  quarterly_estimates: "estimates",
  planning: "planning",
  tax_planning: "planning",
};

function key(value: string) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim()));
}

export function parseClientCsv(text: string): { rows: ClientImportRow[]; problems: ClientImportProblem[] } {
  const [header, ...body] = parseCsv(text);
  if (!header) return { rows: [], problems: [{ line: 1, message: "The file is empty." }] };
  const columns = header.map(key);
  const nameAt = columns.indexOf("name");
  const emailAt = columns.indexOf("email");
  const typeAt = columns.findIndex((column) => column === "taxpayer_type" || column === "type");
  const servicesAt = columns.indexOf("services");
  if (nameAt < 0 || emailAt < 0) return { rows: [], problems: [{ line: 1, message: "The first row needs name and email columns." }] };
  if (body.length > clientImportLimit) return { rows: [], problems: [{ line: 1, message: `Import up to ${clientImportLimit} clients at a time.` }] };
  const rows: ClientImportRow[] = [];
  const problems: ClientImportProblem[] = [];
  const seen = new Set<string>();
  body.forEach((cells, index) => {
    const line = index + 2;
    const rawType = typeAt >= 0 ? key(cells[typeAt] ?? "") : "";
    const rawServices = servicesAt >= 0 ? (cells[servicesAt] ?? "").split(/[;|,]/).map(key).filter(Boolean) : [];
    const unknown = rawServices.filter((value) => !serviceAliases[value]);
    if (unknown.length) {
      problems.push({ line, message: `Unknown service: ${unknown.join(", ")}. Use ${serviceLines.join(", ")}.` });
      return;
    }
    const parsed = clientImportRow.safeParse({
      name: cells[nameAt] ?? "",
      email: cells[emailAt] ?? "",
      taxpayerType: rawType || null,
      services: [...new Set(rawServices.map((value) => serviceAliases[value]))],
    });
    if (!parsed.success) {
      problems.push({ line, message: parsed.error.issues.map((issue) => issue.path[0] === "taxpayerType" ? `Taxpayer type must be ${taxpayerTypes.join(", ")}.` : issue.message).join(" ") });
      return;
    }
    if (seen.has(parsed.data.email)) {
      problems.push({ line, message: `${parsed.data.email} is listed more than once.` });
      return;
    }
    seen.add(parsed.data.email);
    rows.push(parsed.data);
  });
  return { rows, problems };
}
