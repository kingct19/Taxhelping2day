export function isReturnSignatureFile(filename: string) {
  return /^return-signature-(taxpayer|spouse)\.png$/.test(filename) || filename.startsWith("Form 8879 authorization, ");
}
