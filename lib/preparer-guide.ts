export const preparerIdentity = {
  ero: "TaxHelping2Day",
  efin: "803900",
  eroPin: "01269",
  representative: "Laura Wallace",
  phone: "254-784-9272",
} as const;

export const taxSlayerSteps = [
  "Start the return in TaxSlayer. Confirm the Social Security number against the card. For a joint return, enter the husband first unless Laura or Kendall says otherwise.",
  "For a returning client, pull last year's information forward.",
  "Finish filing status, personal information, dependents, and the identity protection PIN.",
  "Enter income, deductions, the EIC due diligence checklist, other taxes, payments, and health insurance. A 1095-A is yes only when they have one.",
  "On the e-file screens, use the client's email. Taxpayer and spouse PINs are 1 plus the year of birth. The ERO PIN is 01269.",
  "Enter the fee from the portal estimate. Confirm the bank routing and account numbers.",
  "Mark the return ready for review and stop. Do not transmit it to the IRS.",
] as const;
