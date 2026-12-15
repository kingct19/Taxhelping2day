import { corporateFilingType, type ServiceLine } from "@/lib/types";

export const auditRepresentationTerms = "Audit representation for returns prepared under this letter is included in the fee. Hourly billing applies only to court appearances and travel.";

export type LetterScope = { services: string[]; retainer: boolean; auditIncluded: boolean };

export function isBusinessFilingType(id: string): boolean {
  return id === "business" || id === corporateFilingType;
}

export function letterServices(lines: readonly ServiceLine[], filingTypeIds: readonly string[] = []): LetterScope {
  const services: string[] = [];
  const taxWork = lines.length === 0 || lines.includes("tax_return");
  if (taxWork) {
    const corporate = filingTypeIds.includes(corporateFilingType);
    if (!corporate || filingTypeIds.some((id) => id !== corporateFilingType)) services.push("Tax Filing Services");
    if (corporate) services.push("Corporate Tax Filing (Form 1120, 1120-S, or 1065)");
    services.push("Audit Representation");
  }
  if (lines.includes("bookkeeping")) {
    services.push("Business Bookkeeping", "Accounts Payable/Receivable", "Financial Statements", "Bank Reconciliation", "Retroactive Bookkeeping");
  }
  if (lines.includes("payroll")) services.push("Payroll Services");
  if (lines.includes("estimates")) services.push("Quarterly Estimated Tax Payments");
  if (lines.includes("planning") || lines.includes("estimates")) services.push("Financial Forecasting");
  return { services, retainer: lines.includes("bookkeeping") || lines.includes("planning"), auditIncluded: taxWork };
}

export function estimatesRecommended(lines: readonly ServiceLine[], filingTypeId: string): boolean {
  return lines.includes("tax_return") && !lines.includes("estimates") && isBusinessFilingType(filingTypeId);
}
