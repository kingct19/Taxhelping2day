import { last4 } from "@/lib/crypto";
import type { Profile, TaxpayerType } from "@/lib/types";

export const filingStatusChoices = ["single", "mfj", "mfs", "hoh"] as const;
export type FilingStatusChoice = (typeof filingStatusChoices)[number];

export const entityTypes = ["sole_prop", "partnership", "llp", "smllc", "mmllc", "s_corp", "c_corp"] as const;
export type EntityType = (typeof entityTypes)[number];

export const scheduleClasses = ["c", "e", "f"] as const;
export type ScheduleClass = (typeof scheduleClasses)[number];

export const yesNo = ["yes", "no"] as const;
export type YesNo = (typeof yesNo)[number];

export const feeIntervals = ["once", "weekly", "monthly", "quarterly"] as const;
export type FeeInterval = (typeof feeIntervals)[number];

export type Dependent = {
  name: string;
  dob: string;
  relationship: string;
  taxIdLast4: string | null;
};

export type BusinessOwner = {
  name: string;
  dob: string;
  position: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  taxIdLast4: string | null;
};

export type BusinessVehicle = {
  make: string;
  model: string;
  year: string;
  vin: string;
};

export type ClientIntake = {
  dob: string;
  occupation: string;
  licenseLast4: string | null;
  filingStatus: FilingStatusChoice | "";
  spouseDob: string;
  spouseOccupation: string;
  spousePhone: string;
  spouseEmail: string;
  spouseLicenseLast4: string | null;
  spouseTaxIdLast4: string | null;
  dependents: Dependent[];
  disability: string;
  alimonyDirection: "" | "paid" | "received";
  alimonyAmount: string;
  alimonyDate: string;
  alimonyTaxIdLast4: string | null;
  marketplace: boolean;
  inHomeServices: string;
  energyHome: boolean;
  energyVehicle: string;
  militaryBranch: string;
  militaryState: string;
  foreignCountry: string;
  propertySold: string;
  propertyPurchase: string;
  propertyPurchaseDate: string;
  propertySalePrice: string;
  propertySaleDate: string;
  legalName: string;
  established: string;
  county: string;
  naics: string;
  webFile: string;
  stateId: string;
  franchiseId: string;
  fileNumber: string;
  taxSchedule: string;
  services: string;
  invoiceDelivery: "" | "email" | "mail";
  hasAssets: boolean;
  vehicles: BusinessVehicle[];
  entityType: EntityType | "";
  scheduleClass: ScheduleClass | "";
  owners: BusinessOwner[];
  w2Count: number;
  scheduleCount: number;
  stateCount: number;
  returningClient: boolean;
  returningConfirmed: boolean;
  addressCurrent: YesNo | "";
  licenseMatchesSsn: YesNo | "";
  dependentChanges: YesNo | "";
  trumpAccount: YesNo | "";
  received1095a: YesNo | "";
  feeAmount: string;
  feeService: string;
  feeInterval: FeeInterval | "";
  cardLast4: string | null;
  stripeCustomerId: string | null;
};

export type IntakeSecrets = {
  license: string | null;
  spouseLicense: string | null;
  spouseTaxId: string | null;
  dependentTaxIds: (string | null)[];
  ownerTaxIds: (string | null)[];
  alimonyTaxId: string | null;
};

export type IntakeSecretInput = {
  license?: string;
  spouseLicense?: string;
  spouseTaxId?: string;
  dependentTaxIds?: string[];
  ownerTaxIds?: string[];
  alimonyTaxId?: string;
};

export function emptySecrets(): IntakeSecrets {
  return {
    license: null,
    spouseLicense: null,
    spouseTaxId: null,
    dependentTaxIds: [],
    ownerTaxIds: [],
    alimonyTaxId: null,
  };
}

export function emptyClientIntake(): ClientIntake {
  return {
    dob: "",
    occupation: "",
    licenseLast4: null,
    filingStatus: "",
    spouseDob: "",
    spouseOccupation: "",
    spousePhone: "",
    spouseEmail: "",
    spouseLicenseLast4: null,
    spouseTaxIdLast4: null,
    dependents: [],
    disability: "",
    alimonyDirection: "",
    alimonyAmount: "",
    alimonyDate: "",
    alimonyTaxIdLast4: null,
    marketplace: false,
    inHomeServices: "",
    energyHome: false,
    energyVehicle: "",
    militaryBranch: "",
    militaryState: "",
    foreignCountry: "",
    propertySold: "",
    propertyPurchase: "",
    propertyPurchaseDate: "",
    propertySalePrice: "",
    propertySaleDate: "",
    legalName: "",
    established: "",
    county: "",
    naics: "",
    webFile: "",
    stateId: "",
    franchiseId: "",
    fileNumber: "",
    taxSchedule: "",
    services: "",
    invoiceDelivery: "",
    hasAssets: false,
    vehicles: [],
    entityType: "",
    scheduleClass: "",
    owners: [],
    w2Count: 0,
    scheduleCount: 0,
    stateCount: 0,
    returningClient: false,
    returningConfirmed: false,
    addressCurrent: "",
    licenseMatchesSsn: "",
    dependentChanges: "",
    trumpAccount: "",
    received1095a: "",
    feeAmount: "",
    feeService: "",
    feeInterval: "",
    cardLast4: null,
    stripeCustomerId: null,
  };
}

export type Household = { spouseName: string; intake?: Pick<ClientIntake, "filingStatus"> | null };

export function filesJointly(household: Household): boolean {
  const status = household.intake?.filingStatus;
  return status ? status === "mfj" : household.spouseName.trim().length > 0;
}

export function clientIntake(profile: Pick<Profile, "intake"> | null | undefined): ClientIntake {
  return profile?.intake ?? emptyClientIntake();
}

export function filingStatusLabel(status: FilingStatusChoice): string {
  switch (status) {
    case "single":
      return "Single";
    case "mfj":
      return "Married filing jointly";
    case "mfs":
      return "Married filing separately";
    case "hoh":
      return "Head of household";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function entityTypeLabel(type: EntityType): string {
  switch (type) {
    case "sole_prop":
      return "Sole proprietor";
    case "partnership":
      return "Partnership";
    case "llp":
      return "Limited liability partnership";
    case "smllc":
      return "Single-member LLC";
    case "mmllc":
      return "Multi-member LLC";
    case "s_corp":
      return "S corporation";
    case "c_corp":
      return "C corporation";
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

export function scheduleClassLabel(value: ScheduleClass): string {
  switch (value) {
    case "c":
      return "Schedule C, business";
    case "e":
      return "Schedule E, rental";
    case "f":
      return "Schedule F, farm";
    default: {
      const exhaustive: never = value;
      return exhaustive;
    }
  }
}

function text(value: unknown, max = 120): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function count(value: unknown, max: number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < 0) return 0;
  return Math.min(number, max);
}

function choice<T extends string>(value: unknown, options: readonly T[]): T | "" {
  return options.find((item) => item === value) ?? "";
}

function yes(value: unknown): boolean {
  return value === true;
}

function last4orNull(value: unknown): string | null {
  const digits = text(value, 4).replace(/\D/g, "");
  return digits.length === 4 ? digits : null;
}

function dependents(value: unknown): Dependent[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Partial<Dependent>;
    const name = text(item.name, 80);
    if (!name) return [];
    return [{
      name,
      dob: text(item.dob, 10),
      relationship: text(item.relationship, 40),
      taxIdLast4: last4orNull(item.taxIdLast4),
    }];
  }).slice(0, 4);
}

function owners(value: unknown): BusinessOwner[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Partial<BusinessOwner>;
    const name = text(item.name, 80);
    if (!name) return [];
    return [{
      name,
      dob: text(item.dob, 10),
      position: text(item.position, 80),
      phone: text(item.phone, 20),
      email: text(item.email, 120),
      address: text(item.address, 120),
      city: text(item.city, 60),
      state: text(item.state, 2).toUpperCase(),
      zip: text(item.zip, 10),
      taxIdLast4: last4orNull(item.taxIdLast4),
    }];
  }).slice(0, 2);
}

function vehicles(value: unknown): BusinessVehicle[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Partial<BusinessVehicle>;
    const make = text(item.make, 40);
    if (!make) return [];
    return [{
      make,
      model: text(item.model, 40),
      year: text(item.year, 4),
      vin: text(item.vin, 17).toUpperCase(),
    }];
  }).slice(0, 2);
}

export function publicIntake(value: unknown): ClientIntake {
  const blank = emptyClientIntake();
  if (!value || typeof value !== "object") return blank;
  const row = value as Partial<ClientIntake> & { secrets?: unknown };
  return {
    ...blank,
    dob: text(row.dob, 10),
    occupation: text(row.occupation, 80),
    licenseLast4: last4orNull(row.licenseLast4),
    filingStatus: choice(row.filingStatus, filingStatusChoices),
    spouseDob: text(row.spouseDob, 10),
    spouseOccupation: text(row.spouseOccupation, 80),
    spousePhone: text(row.spousePhone, 20),
    spouseEmail: text(row.spouseEmail, 120),
    spouseLicenseLast4: last4orNull(row.spouseLicenseLast4),
    spouseTaxIdLast4: last4orNull(row.spouseTaxIdLast4),
    dependents: dependents(row.dependents),
    disability: text(row.disability, 200),
    alimonyDirection: row.alimonyDirection === "paid" || row.alimonyDirection === "received" ? row.alimonyDirection : "",
    alimonyAmount: text(row.alimonyAmount, 20),
    alimonyDate: text(row.alimonyDate, 10),
    alimonyTaxIdLast4: last4orNull(row.alimonyTaxIdLast4),
    marketplace: yes(row.marketplace),
    inHomeServices: text(row.inHomeServices, 200),
    energyHome: yes(row.energyHome),
    energyVehicle: text(row.energyVehicle, 80),
    militaryBranch: text(row.militaryBranch, 40),
    militaryState: text(row.militaryState, 2).toUpperCase(),
    foreignCountry: text(row.foreignCountry, 60),
    propertySold: text(row.propertySold, 120),
    propertyPurchase: text(row.propertyPurchase, 20),
    propertyPurchaseDate: text(row.propertyPurchaseDate, 10),
    propertySalePrice: text(row.propertySalePrice, 20),
    propertySaleDate: text(row.propertySaleDate, 10),
    legalName: text(row.legalName, 120),
    established: text(row.established, 10),
    county: text(row.county, 60),
    naics: text(row.naics, 10),
    webFile: text(row.webFile, 40),
    stateId: text(row.stateId, 40),
    franchiseId: text(row.franchiseId, 40),
    fileNumber: text(row.fileNumber, 40),
    taxSchedule: text(row.taxSchedule, 40),
    services: text(row.services, 240),
    invoiceDelivery: row.invoiceDelivery === "email" || row.invoiceDelivery === "mail" ? row.invoiceDelivery : "",
    hasAssets: yes(row.hasAssets),
    vehicles: vehicles(row.vehicles),
    entityType: choice(row.entityType, entityTypes),
    scheduleClass: choice(row.scheduleClass, scheduleClasses),
    owners: owners(row.owners),
    w2Count: count(row.w2Count, 50),
    scheduleCount: count(row.scheduleCount, 20),
    stateCount: count(row.stateCount, 20),
    returningClient: row.returningClient === true,
    returningConfirmed: row.returningConfirmed === true,
    addressCurrent: choice(row.addressCurrent, yesNo),
    licenseMatchesSsn: choice(row.licenseMatchesSsn, yesNo),
    dependentChanges: choice(row.dependentChanges, yesNo),
    trumpAccount: choice(row.trumpAccount, yesNo),
    received1095a: choice(row.received1095a, yesNo),
    feeAmount: text(row.feeAmount, 20),
    feeService: text(row.feeService, 80),
    feeInterval: choice(row.feeInterval, feeIntervals),
    cardLast4: last4orNull(row.cardLast4),
    stripeCustomerId: text(row.stripeCustomerId, 80) || null,
  };
}

export function secretsFromUnknown(value: unknown): IntakeSecrets {
  const blank = emptySecrets();
  if (!value || typeof value !== "object") return blank;
  const secrets = (value as { secrets?: Partial<IntakeSecrets> }).secrets;
  if (!secrets || typeof secrets !== "object") return blank;
  return {
    license: typeof secrets.license === "string" ? secrets.license : null,
    spouseLicense: typeof secrets.spouseLicense === "string" ? secrets.spouseLicense : null,
    spouseTaxId: typeof secrets.spouseTaxId === "string" ? secrets.spouseTaxId : null,
    dependentTaxIds: Array.isArray(secrets.dependentTaxIds) ? secrets.dependentTaxIds.slice(0, 4).map((item) => typeof item === "string" ? item : null) : [],
    ownerTaxIds: Array.isArray(secrets.ownerTaxIds) ? secrets.ownerTaxIds.slice(0, 2).map((item) => typeof item === "string" ? item : null) : [],
    alimonyTaxId: typeof secrets.alimonyTaxId === "string" ? secrets.alimonyTaxId : null,
  };
}

function digitsOf(value: string | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

function keepOrReplace(previous: string | null, incoming: string | undefined, encrypt: (plain: string) => string): string | null {
  const digits = digitsOf(incoming);
  if (!digits) return previous;
  if (digits.length < 4) return previous;
  return encrypt(digits);
}

export function mergeSecrets(
  previous: IntakeSecrets | null | undefined,
  input: IntakeSecretInput | undefined,
  encrypt: (plain: string) => string,
): IntakeSecrets {
  const current = previous ?? emptySecrets();
  if (!input) return current;
  const dependentTaxIds = input.dependentTaxIds === undefined
    ? current.dependentTaxIds
    : input.dependentTaxIds.slice(0, 4).map((value, index) => keepOrReplace(current.dependentTaxIds[index] ?? null, value, encrypt));
  const ownerTaxIds = input.ownerTaxIds === undefined
    ? current.ownerTaxIds
    : input.ownerTaxIds.slice(0, 2).map((value, index) => keepOrReplace(current.ownerTaxIds[index] ?? null, value, encrypt));
  return {
    license: keepOrReplace(current.license, input.license, encrypt),
    spouseLicense: keepOrReplace(current.spouseLicense, input.spouseLicense, encrypt),
    spouseTaxId: keepOrReplace(current.spouseTaxId, input.spouseTaxId, encrypt),
    dependentTaxIds,
    ownerTaxIds,
    alimonyTaxId: keepOrReplace(current.alimonyTaxId, input.alimonyTaxId, encrypt),
  };
}

export function sealIntake(intake: ClientIntake, secrets: IntakeSecrets): ClientIntake & { secrets: IntakeSecrets } {
  return { ...publicIntake(intake), secrets };
}

function field(formData: FormData, name: string, max = 120): string {
  return String(formData.get(name) ?? "").trim().slice(0, max);
}

export function intakeFromForm(formData: FormData, current: ClientIntake): { intake: ClientIntake; secretInput: IntakeSecretInput } {
  const present = (name: string) => formData.has(name);
  const textOr = (name: string, max: number, fallback: string) => present(name) ? field(formData, name, max) : fallback;
  const filingStatus = present("filingStatus") ? choice(field(formData, "filingStatus", 8), filingStatusChoices) : current.filingStatus;
  const dependents: Dependent[] = [];
  const dependentTaxIds: string[] = [];
  const dependentsPresent = present("dependentName0");
  if (dependentsPresent) {
    for (let index = 0; index < 4; index += 1) {
      const name = field(formData, `dependentName${index}`, 80);
      if (!name) continue;
      const rawId = field(formData, `dependentTaxId${index}`, 11);
      dependents.push({
        name,
        dob: field(formData, `dependentDob${index}`, 10),
        relationship: field(formData, `dependentRelationship${index}`, 40),
        taxIdLast4: digitsOf(rawId).length >= 4 ? last4(rawId) : current.dependents[dependents.length]?.taxIdLast4 ?? null,
      });
      dependentTaxIds.push(rawId);
    }
  }
  const owners: BusinessOwner[] = [];
  const ownerTaxIds: string[] = [];
  const ownersPresent = present("ownerName0");
  if (ownersPresent) {
    for (let index = 0; index < 2; index += 1) {
      const name = field(formData, `ownerName${index}`, 80);
      if (!name) continue;
      const rawId = field(formData, `ownerTaxId${index}`, 11);
      owners.push({
        name,
        dob: field(formData, `ownerDob${index}`, 10),
        position: field(formData, `ownerPosition${index}`, 80),
        phone: field(formData, `ownerPhone${index}`, 20),
        email: field(formData, `ownerEmail${index}`, 120),
        address: field(formData, `ownerAddress${index}`, 120),
        city: field(formData, `ownerCity${index}`, 60),
        state: field(formData, `ownerState${index}`, 2).toUpperCase(),
        zip: field(formData, `ownerZip${index}`, 10),
        taxIdLast4: digitsOf(rawId).length >= 4 ? last4(rawId) : current.owners[owners.length]?.taxIdLast4 ?? null,
      });
      ownerTaxIds.push(rawId);
    }
  }
  const vehicles: BusinessVehicle[] = [];
  const vehiclesPresent = present("vehicleMake0");
  if (vehiclesPresent) {
    for (let index = 0; index < 2; index += 1) {
      const make = field(formData, `vehicleMake${index}`, 40);
      if (!make) continue;
      vehicles.push({
        make,
        model: field(formData, `vehicleModel${index}`, 40),
        year: field(formData, `vehicleYear${index}`, 4),
        vin: field(formData, `vehicleVin${index}`, 17).toUpperCase(),
      });
    }
  }
  const license = present("licenseNumber") ? field(formData, "licenseNumber", 20) : undefined;
  const spouseLicense = present("spouseLicenseNumber") ? field(formData, "spouseLicenseNumber", 20) : undefined;
  const spouseTaxId = present("spouseTaxId") ? field(formData, "spouseTaxId", 11) : undefined;
  const alimonyTaxId = present("alimonyTaxId") ? field(formData, "alimonyTaxId", 11) : undefined;
  const returningClient = field(formData, "returningClient", 1) === "1" || current.returningClient;
  const intake = publicIntake({
    ...current,
    dob: textOr("dob", 10, current.dob),
    occupation: textOr("occupation", 80, current.occupation),
    licenseLast4: digitsOf(license).length >= 4 ? last4(license ?? "") : current.licenseLast4,
    filingStatus,
    spouseDob: textOr("spouseDob", 10, current.spouseDob),
    spouseOccupation: textOr("spouseOccupation", 80, current.spouseOccupation),
    spousePhone: textOr("spousePhone", 20, current.spousePhone),
    spouseEmail: textOr("spouseEmail", 120, current.spouseEmail),
    spouseLicenseLast4: digitsOf(spouseLicense).length >= 4 ? last4(spouseLicense ?? "") : current.spouseLicenseLast4,
    spouseTaxIdLast4: digitsOf(spouseTaxId).length >= 4 ? last4(spouseTaxId ?? "") : current.spouseTaxIdLast4,
    dependents: dependentsPresent ? dependents : current.dependents,
    disability: textOr("disability", 200, current.disability),
    alimonyDirection: textOr("alimonyDirection", 10, current.alimonyDirection),
    alimonyAmount: textOr("alimonyAmount", 20, current.alimonyAmount),
    alimonyDate: textOr("alimonyDate", 10, current.alimonyDate),
    alimonyTaxIdLast4: digitsOf(alimonyTaxId).length >= 4 ? last4(alimonyTaxId ?? "") : current.alimonyTaxIdLast4,
    marketplace: present("marketplace") ? field(formData, "marketplace", 3) === "yes" : current.marketplace,
    inHomeServices: textOr("inHomeServices", 200, current.inHomeServices),
    energyHome: present("energyHome") ? field(formData, "energyHome", 3) === "yes" : current.energyHome,
    energyVehicle: textOr("energyVehicle", 80, current.energyVehicle),
    militaryBranch: textOr("militaryBranch", 40, current.militaryBranch),
    militaryState: present("militaryState") ? field(formData, "militaryState", 2).toUpperCase() : current.militaryState,
    foreignCountry: textOr("foreignCountry", 60, current.foreignCountry),
    propertySold: textOr("propertySold", 120, current.propertySold),
    propertyPurchase: textOr("propertyPurchase", 20, current.propertyPurchase),
    propertyPurchaseDate: textOr("propertyPurchaseDate", 10, current.propertyPurchaseDate),
    propertySalePrice: textOr("propertySalePrice", 20, current.propertySalePrice),
    propertySaleDate: textOr("propertySaleDate", 10, current.propertySaleDate),
    legalName: textOr("legalName", 120, current.legalName),
    established: textOr("established", 10, current.established),
    county: textOr("county", 60, current.county),
    naics: textOr("naics", 10, current.naics),
    webFile: textOr("webFile", 40, current.webFile),
    stateId: textOr("stateId", 40, current.stateId),
    franchiseId: textOr("franchiseId", 40, current.franchiseId),
    fileNumber: textOr("fileNumber", 40, current.fileNumber),
    taxSchedule: textOr("taxSchedule", 40, current.taxSchedule),
    services: textOr("businessServices", 240, current.services),
    invoiceDelivery: textOr("invoiceDelivery", 8, current.invoiceDelivery),
    hasAssets: present("hasAssets") ? field(formData, "hasAssets", 3) === "yes" : current.hasAssets,
    vehicles: vehiclesPresent ? vehicles : current.vehicles,
    entityType: textOr("entityType", 20, current.entityType),
    scheduleClass: textOr("scheduleClass", 4, current.scheduleClass),
    owners: ownersPresent ? owners : current.owners,
    w2Count: present("w2Count") ? count(field(formData, "w2Count", 3), 50) : current.w2Count,
    scheduleCount: present("scheduleCount") ? count(field(formData, "scheduleCount", 3), 20) : current.scheduleCount,
    stateCount: present("stateCount") ? count(field(formData, "stateCount", 3), 20) : current.stateCount,
    returningClient,
    returningConfirmed: present("addressCurrent") ? field(formData, "returningConfirmed", 3) === "yes" : current.returningConfirmed,
    addressCurrent: textOr("addressCurrent", 3, current.addressCurrent),
    licenseMatchesSsn: textOr("licenseMatchesSsn", 3, current.licenseMatchesSsn),
    dependentChanges: textOr("dependentChanges", 3, current.dependentChanges),
    trumpAccount: textOr("trumpAccount", 3, current.trumpAccount),
    received1095a: textOr("received1095a", 3, current.received1095a),
    feeAmount: current.feeAmount,
    feeService: current.feeService,
    feeInterval: current.feeInterval,
    cardLast4: current.cardLast4,
    stripeCustomerId: current.stripeCustomerId,
  });
  return {
    intake,
    secretInput: {
      license,
      spouseLicense,
      spouseTaxId,
      dependentTaxIds: dependentsPresent ? dependentTaxIds : undefined,
      ownerTaxIds: ownersPresent ? ownerTaxIds : undefined,
      alimonyTaxId,
    },
  };
}

export function intakeError(intake: ClientIntake, taxpayerType: TaxpayerType): string | null {
  const individual = taxpayerType !== "business";
  if (individual && intake.dob && !/^\d{4}-\d{2}-\d{2}$/.test(intake.dob)) return "Enter the date of birth as YYYY-MM-DD.";
  if (intake.w2Count > 50 || intake.scheduleCount > 20 || intake.stateCount > 20) return "Check the form counts.";
  return null;
}

type ReadyProfile = Pick<Profile, "name" | "email" | "phone" | "address" | "taxpayerType" | "spouseName" | "filingTypes"> & { intake?: ClientIntake };

export function dataFormReady(profile: ReadyProfile): boolean {
  if (!profile.name.trim() || !profile.email.includes("@") || !profile.phone.trim() || !profile.address.trim()) return false;
  const intake = clientIntake(profile);
  const types = profile.filingTypes ?? [profile.taxpayerType];
  const individual = profile.taxpayerType === "individual" || types.includes("individual");
  const business = profile.taxpayerType === "business" || types.includes("business");
  if (individual && profile.taxpayerType !== "nonprofit") {
    if (!intake.dob || !intake.filingStatus) return false;
    if (intake.filingStatus === "mfj" && !profile.spouseName.trim()) return false;
  }
  if (business) {
    if (!intake.legalName.trim() || !intake.entityType) return false;
  }
  if (intake.returningClient) {
    if (!intake.returningConfirmed) return false;
    if (!intake.addressCurrent || !intake.licenseMatchesSsn || !intake.dependentChanges || !intake.received1095a) return false;
  }
  return true;
}
