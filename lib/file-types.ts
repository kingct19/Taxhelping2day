export const maxUploadBytes = 15 * 1024 * 1024;

export type SniffedFile = { contentType: string; inline: boolean };

const extension = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function ascii(bytes: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...bytes.subarray(from, Math.min(to, bytes.length)));
}

function looksLikeText(bytes: Uint8Array): boolean {
  const sample = bytes.subarray(0, 4096);
  for (const value of sample) {
    if (value === 0) return false;
    if (value < 9 || (value > 13 && value < 32)) return false;
  }
  const head = ascii(sample, 0, 512).trimStart().toLowerCase();
  return !(head.startsWith("<") || head.includes("<script") || head.includes("<svg") || head.includes("<html"));
}

const officeTypes: Record<string, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  doc: "application/msword",
};

export function sniffFile(name: string, bytes: Uint8Array): SniffedFile | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { contentType: "application/pdf", inline: true };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { contentType: "image/jpeg", inline: true };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { contentType: "image/png", inline: true };
  if (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a") return { contentType: "image/gif", inline: true };
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return { contentType: "image/webp", inline: true };
  if (ascii(bytes, 4, 8) === "ftyp" && /^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(ascii(bytes, 8, 12))) {
    return { contentType: "image/heic", inline: false };
  }
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])) return { contentType: "image/tiff", inline: false };
  const ext = extension(name);
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) && (ext === "xlsx" || ext === "docx")) return { contentType: officeTypes[ext], inline: false };
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) && (ext === "xls" || ext === "doc")) return { contentType: officeTypes[ext], inline: false };
  if ((ext === "csv" || ext === "txt") && looksLikeText(bytes)) return { contentType: ext === "csv" ? "text/csv" : "text/plain", inline: false };
  return null;
}

export const uploadAccept = "application/pdf,.pdf,image/*,.heic,.heif,.xlsx,.xls,.docx,.doc,.csv,.txt";

export const uploadRejection = "Upload a PDF, a photo (JPG, PNG, HEIC), or an Excel, Word, or CSV file.";

export function isImageType(contentType: string): boolean {
  return contentType.startsWith("image/");
}

function asciiName(name: string): string {
  const cleaned = name.replace(/[\r\n"\\]/g, "").replace(/[^\x20-\x7e]/g, "_").trim();
  return cleaned || "download";
}

export function fileHeaders(input: { name: string; bytes: Uint8Array; preview: boolean; fallbackType?: string }): Record<string, string> {
  const sniffed = sniffFile(input.name, input.bytes);
  const inline = input.preview && Boolean(sniffed?.inline);
  const contentType = inline && sniffed ? sniffed.contentType : sniffed?.contentType ?? input.fallbackType ?? "application/octet-stream";
  const safeType = contentType.startsWith("text/") || contentType.includes("html") || contentType.includes("svg") || contentType.includes("xml")
    ? "application/octet-stream"
    : contentType;
  const headers: Record<string, string> = {
    "Content-Type": safeType,
    "Content-Length": String(input.bytes.length),
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName(input.name)}"; filename*=UTF-8''${encodeURIComponent(input.name.replace(/[\r\n]/g, ""))}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  // Chrome's PDF viewer refuses to render inside a sandboxed document.
  if (!(inline && safeType === "application/pdf")) headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'";
  return headers;
}
