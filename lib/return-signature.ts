import type { EfileSigner } from "@/lib/types";

export function returnSignatureFilename(signer: EfileSigner) {
  return `return-signature-${signer}.png`;
}

export function isReturnSignatureFile(filename: string) {
  return filename === returnSignatureFilename("taxpayer") || filename === returnSignatureFilename("spouse");
}
