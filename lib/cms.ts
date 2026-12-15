import config from "@payload-config";
import { unstable_cache } from "next/cache";
import { headers } from "next/headers";
import { getPayload, type Payload, type TypedUser } from "payload";
import { cache } from "react";
import * as Sentry from "@sentry/nextjs";
import { withDefaults } from "@/lib/cms-defaults";
import { cmsConfigured, siteContentTag } from "@/lib/cms-env";
import { previewing } from "@/lib/cms-preview";
import { firm, phoneCallHref } from "@/lib/firm";
import {
  areas as defaultAreas,
  documentsToBring as defaultDocumentsToBring,
  faqs as defaultFaqs,
  lauraPhoto as defaultLauraPhoto,
  practicePhoto as defaultPracticePhoto,
  processPhoto as defaultProcessPhoto,
  services as defaultServices,
  steps as defaultSteps,
  type Service,
  type ServiceArea,
} from "@/lib/site-content";
import {
  defaultAreaTemplate,
  defaultFirmInfo,
  defaultFooter,
  defaultHeader,
  defaultHomePage,
  defaultPages,
  defaultServiceTemplate,
  defaultSidebar,
  pagePaths,
  type AreaTemplate,
  type FirmInfo,
  type FooterCopy,
  type HeaderCopy,
  type HomePage,
  type PageContent,
  type PageKey,
  type ServiceTemplate,
  type SidebarCopy,
} from "@/lib/site-pages";
import type { Media, Service as CmsService, ServiceArea as CmsServiceArea, SiteSetting } from "@/payload-types";

export type Photo = { src: string; alt: string };

type Row = { id?: string | null };

export type SiteSettings = {
  firm: FirmInfo & { phoneHref: string };
  header: HeaderCopy;
  footer: FooterCopy;
  sidebar: SidebarCopy;
  steps: (Row & { title: string; body: string })[];
  faqs: (Row & { question: string; answer: string })[];
  documentsToBring: (Row & { name: string; detail: string })[];
  processPhoto: Photo;
  practicePhoto: Photo;
  lauraPhoto: Photo;
  serviceTemplate: ServiceTemplate;
  areaTemplate: AreaTemplate;
};

export type HomeContent = HomePage & { heroImage: Photo };

type SiteContent = {
  services: Service[];
  areas: ServiceArea[];
  settings: SiteSettings;
  home: HomeContent;
  pages: PageContent;
};

const pageKeys = Object.keys(pagePaths) as PageKey[];

const defaultHeroImage: Photo = {
  src: "/brand/banner.jpg",
  alt: defaultHomePage.hero.imageAlt,
};

function withPhoneHref(info: FirmInfo): SiteSettings["firm"] {
  return { ...info, phoneHref: phoneCallHref(info.phone) ?? firm.phoneHref };
}

const defaultSettings: SiteSettings = {
  firm: withPhoneHref(defaultFirmInfo),
  header: defaultHeader,
  footer: defaultFooter,
  sidebar: defaultSidebar,
  steps: defaultSteps,
  faqs: defaultFaqs,
  documentsToBring: defaultDocumentsToBring,
  processPhoto: defaultProcessPhoto,
  practicePhoto: defaultPracticePhoto,
  lauraPhoto: defaultLauraPhoto,
  serviceTemplate: defaultServiceTemplate,
  areaTemplate: defaultAreaTemplate,
};

const defaultContent: SiteContent = {
  services: defaultServices,
  areas: defaultAreas,
  settings: defaultSettings,
  home: { ...defaultHomePage, heroImage: defaultHeroImage },
  pages: defaultPages,
};

function mediaPhoto(value: number | Media | null | undefined, fallback: Photo): Photo {
  if (value && typeof value === "object" && value.url) return { src: value.url, alt: value.alt };
  return fallback;
}

function toService(doc: CmsService): Service {
  const fallback = defaultServices.find((service) => service.slug === doc.slug);
  const photo = mediaPhoto(doc.image, {
    src: fallback?.image ?? defaultProcessPhoto.src,
    alt: fallback?.imageAlt ?? "",
  });
  return {
    cmsId: doc.id,
    slug: doc.slug,
    image: photo.src,
    imageAlt: photo.alt,
    title: doc.title,
    summary: doc.summary,
    lede: doc.lede,
    sections: (doc.sections ?? []).map((section) => ({
      id: section.id,
      heading: section.heading,
      paragraphs: (section.paragraphs ?? []).map((paragraph) => paragraph.text),
    })),
    includes: (doc.includes ?? []).map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body,
    })),
  };
}

function toArea(doc: CmsServiceArea): ServiceArea {
  const fallback = defaultAreas.find((area) => area.slug === doc.slug);
  const photo = mediaPhoto(doc.image, {
    src: fallback?.image ?? defaultPracticePhoto.src,
    alt: fallback?.imageAlt ?? "",
  });
  return {
    cmsId: doc.id,
    slug: doc.slug,
    image: photo.src,
    imageAlt: photo.alt,
    name: doc.name,
    abbr: doc.abbr,
    home: doc.home ?? false,
    summary: doc.summary,
    filing: doc.filing,
    focus: doc.focus,
    local: doc.local,
    agencyName: doc.agencyName,
    agencyUrl: doc.agencyUrl,
  };
}

function toSettings(doc: SiteSetting): SiteSettings {
  const steps = (doc.steps ?? []).map(({ id, title, body }) => ({
    id,
    title,
    body,
  }));
  const faqs = (doc.faqs ?? []).map(({ id, question, answer }) => ({
    id,
    question,
    answer,
  }));
  const documentsToBring = (doc.documentsToBring ?? []).map(({ id, name, detail }) => ({ id, name, detail }));
  return {
    firm: withPhoneHref(withDefaults(defaultFirmInfo, doc.firm)),
    header: withDefaults(defaultHeader, doc.header),
    footer: withDefaults(defaultFooter, doc.footer),
    sidebar: withDefaults(defaultSidebar, doc.sidebar),
    steps: steps.length ? steps : defaultSteps,
    faqs: faqs.length ? faqs : defaultFaqs,
    documentsToBring: documentsToBring.length ? documentsToBring : defaultDocumentsToBring,
    processPhoto: mediaPhoto(doc.processPhoto, defaultProcessPhoto),
    practicePhoto: mediaPhoto(doc.practicePhoto, defaultPracticePhoto),
    lauraPhoto: mediaPhoto(doc.lauraPhoto, defaultLauraPhoto),
    serviceTemplate: withDefaults(defaultServiceTemplate, doc.serviceTemplate),
    areaTemplate: withDefaults(defaultAreaTemplate, doc.areaTemplate),
  };
}

function serviceSlugs(value: (number | CmsService)[] | null | undefined, fallback: string[]): string[] {
  const slugs = (value ?? []).flatMap((item) => (typeof item === "object" ? [item.slug] : []));
  return slugs.length ? slugs : fallback;
}

type ReadOptions =
  | { draft: false }
  | {
      draft: true;
      overrideAccess: false;
      user: TypedUser;
      context: { visualEditing: true };
    };

const publishedRead: ReadOptions = { draft: false };

function editorRead(user: TypedUser): ReadOptions {
  return {
    draft: true,
    overrideAccess: false,
    user,
    context: { visualEditing: true },
  };
}

async function loadHome(payload: Payload, read: ReadOptions): Promise<HomeContent> {
  const doc = await payload.findGlobal({ slug: "homePage", ...read, depth: 1 });
  return {
    ...withDefaults(defaultHomePage, doc),
    audienceSlugs: serviceSlugs(doc.audiences, defaultHomePage.audienceSlugs),
    featuredSlugs: serviceSlugs(doc.featured, defaultHomePage.featuredSlugs),
    heroImage: mediaPhoto(doc.hero?.image, {
      ...defaultHeroImage,
      alt: doc.hero?.imageAlt || defaultHeroImage.alt,
    }),
  };
}

async function loadPages(payload: Payload, read: ReadOptions): Promise<PageContent> {
  const docs = await Promise.all(pageKeys.map((slug) => payload.findGlobal({ slug, ...read, depth: 0 })));
  return Object.fromEntries(pageKeys.map((key, index) => [key, withDefaults(defaultPages[key], docs[index])])) as PageContent;
}

async function loadContent(payload: Payload, read: ReadOptions): Promise<SiteContent> {
  const where = read.draft ? undefined : ({ _status: { equals: "published" } } as const);
  const [services, areas, settings, home, pages] = await Promise.all([
    payload.find({
      collection: "services",
      where,
      ...read,
      sort: "order",
      depth: 1,
      limit: 100,
      pagination: false,
    }),
    payload.find({
      collection: "serviceAreas",
      where,
      ...read,
      sort: "order",
      depth: 1,
      limit: 100,
      pagination: false,
    }),
    payload.findGlobal({ slug: "siteSettings", ...read, depth: 1 }),
    loadHome(payload, read),
    loadPages(payload, read),
  ]);
  return {
    services: services.docs.length ? services.docs.map(toService) : defaultServices,
    areas: areas.docs.length ? areas.docs.map(toArea) : defaultAreas,
    settings: toSettings(settings),
    home,
    pages,
  };
}

// Bump when the shape of SiteContent changes so cached entries from older code are never read.
const contentShape = "3";

// Errors must escape the cached function so a CMS outage is never stored as the published content.
const cachedPublished = unstable_cache(async () => loadContent(await getPayload({ config }), publishedRead), [siteContentTag, contentShape], {
  tags: [siteContentTag],
  revalidate: 3600,
});

async function publishedContent(): Promise<SiteContent> {
  if (!cmsConfigured()) return defaultContent;
  try {
    return await cachedPublished();
  } catch (error) {
    Sentry.captureException(error);
    return defaultContent;
  }
}

const draftContent = cache(async (): Promise<SiteContent> => {
  if (!cmsConfigured()) return defaultContent;
  try {
    const payload = await getPayload({ config });
    const { user } = await payload.auth({ headers: await headers() });
    if (user) return await loadContent(payload, editorRead(user));
  } catch (error) {
    Sentry.captureException(error);
  }
  return publishedContent();
});

async function siteContent(): Promise<SiteContent> {
  return (await previewing()) ? draftContent() : publishedContent();
}

export async function getServices(): Promise<Service[]> {
  return (await siteContent()).services;
}

export async function getService(slug: string): Promise<Service | undefined> {
  return (await getServices()).find((service) => service.slug === slug);
}

export async function getAreas(): Promise<ServiceArea[]> {
  return (await siteContent()).areas;
}

export async function getArea(slug: string): Promise<ServiceArea | undefined> {
  return (await getAreas()).find((area) => area.slug === slug);
}

export async function getSiteSettings(): Promise<SiteSettings> {
  return (await siteContent()).settings;
}

export async function getHomePage(): Promise<HomeContent> {
  return (await siteContent()).home;
}

export async function getPage<K extends PageKey>(key: K): Promise<PageContent[K]> {
  return (await siteContent()).pages[key];
}
