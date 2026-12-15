export const serviceCardIds = ["tax_return", "bookkeeping", "payroll", "estimates", "planning", "audit"] as const;

export type ServiceCardId = (typeof serviceCardIds)[number];

export type ServiceCard = {
  id: ServiceCardId;
  title: string;
  detail: string;
  image: string;
  imageAlt: string;
};

type CardRates = {
  bookkeepingBasic: number;
  bookkeepingMid: number;
  planning: number;
  quarterlyEstimates: number;
  auditHourly: number;
};

export function isServiceCardId(value: string): value is ServiceCardId {
  return serviceCardIds.some((id) => id === value);
}

export function defaultServiceCards(): ServiceCard[] {
  return [
    {
      id: "tax_return",
      title: "Tax return",
      detail: "Federal and state returns for individuals, businesses, and non-profits, prepared with care and reviewed before filing.",
      image: "/photos/stock/services/tax-preparation.jpg",
      imageAlt: "An open notebook, a pen, and a calculator on a desk",
    },
    {
      id: "bookkeeping",
      title: "Bookkeeping",
      detail: "Books kept current through the year, so the tax return is a closing and not a reconstruction.",
      image: "/photos/stock/services/bookkeeping.jpg",
      imageAlt: "A desk with a calculator, an open notebook, and a laptop",
    },
    {
      id: "payroll",
      title: "Payroll",
      detail: "W-2 and 1099 filing, priced from how many forms are included.",
      image: "/photos/stock/services/businesses.jpg",
      imageAlt: "A cafe counter during a busy morning",
    },
    {
      id: "estimates",
      title: "Quarterly estimates",
      detail: "Clear financial guidance for people, companies, and non-profits who want the numbers and the tax return to agree.",
      image: "/photos/stock/services/financial-management.jpg",
      imageAlt: "People working through notes around a table",
    },
    {
      id: "planning",
      title: "Tax planning",
      detail: "A thoughtful look at the year while there is still time to act, not only a signature on last year’s forms.",
      image: "/photos/stock/services/tax-planning.jpg",
      imageAlt: "A calendar on a tablet beside a laptop showing charts",
    },
    {
      id: "audit",
      title: "Audit representation",
      detail: "Representation with the IRS for returns we prepare, included in the fee. Court appearances and travel are billed by the hour.",
      image: "/photos/stock/practice.jpg",
      imageAlt: "Downtown Hamilton, Texas",
    },
  ];
}

export function serviceCardStorageKey(id: ServiceCardId, extension: "jpg" | "png" | "webp"): string {
  return `service-cards/${id}.${extension}`;
}

export function storedServiceCardPath(value: string): string | null {
  return /^service-cards\/(tax_return|bookkeeping|payroll|estimates|planning|audit)\.(jpg|png|webp)$/.test(value) ? value : null;
}

function stockServiceCardPath(value: string): string | null {
  if (!value.startsWith("/photos/stock/") || value.includes("..") || !/^\/photos\/stock\/[a-z0-9./-]+$/.test(value)) return null;
  return value;
}

export function serviceCardImageSrc(card: Pick<ServiceCard, "id" | "image">): string {
  const stored = storedServiceCardPath(card.image);
  if (!stored) return stockServiceCardPath(card.image) ?? defaultServiceCards().find((item) => item.id === card.id)?.image ?? "";
  return `/files/service-cards/${card.id}?v=${encodeURIComponent(stored)}`;
}

function money(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export type PresentedServiceCard = ServiceCard & { imageSrc: string; price: string };

export function presentServiceCards(cards: ServiceCard[], rates: CardRates): PresentedServiceCard[] {
  return cards.map((card) => ({
    ...card,
    imageSrc: serviceCardImageSrc(card),
    price: serviceCardPrice(card.id, rates),
  }));
}

export function serviceCardPrice(id: ServiceCardId, rates: CardRates): string {
  switch (id) {
    case "tax_return":
      return "Priced from the data form";
    case "bookkeeping":
      return `${money(rates.bookkeepingBasic)} or ${money(rates.bookkeepingMid)} a month. Full service is quoted.`;
    case "payroll":
      return "Priced from the number of W-2 and 1099 forms";
    case "estimates":
      return money(rates.quarterlyEstimates);
    case "planning":
      return money(rates.planning);
    case "audit":
      return `Included with returns we prepare. ${money(rates.auditHourly)} an hour for court and travel`;
    default: {
      const exhaustive: never = id;
      return exhaustive;
    }
  }
}

export function parseServiceCards(value: unknown): ServiceCard[] {
  const defaults = defaultServiceCards();
  const rows = Array.isArray(value) ? value : [];
  return defaults.map((fallback) => {
    const saved = rows.find((row) => row && typeof row === "object" && (row as { id?: unknown }).id === fallback.id) as Partial<ServiceCard> | undefined;
    if (!saved) return fallback;
    const title = String(saved.title ?? "").trim().slice(0, 80);
    const detail = String(saved.detail ?? "").trim().slice(0, 240);
    const imageAlt = String(saved.imageAlt ?? "").trim().slice(0, 140);
    const image = stockServiceCardPath(String(saved.image ?? "")) ?? storedServiceCardPath(String(saved.image ?? ""));
    return {
      id: fallback.id,
      title: title || fallback.title,
      detail: detail || fallback.detail,
      image: image ?? fallback.image,
      imageAlt: imageAlt || fallback.imageAlt,
    };
  });
}
