import path from "node:path";
import config from "@payload-config";
import { getPayload, type Payload } from "payload";
import { areas, documentsToBring, faqs, lauraPhoto, practicePhoto, processPhoto, services, steps } from "@/lib/site-content";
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
  type PageKey,
} from "@/lib/site-pages";
import type { Service, ServiceArea } from "@/payload-types";

const context = { skipRevalidate: true };
const publicDir = path.resolve(process.cwd(), "public");

function plain(value: object): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
}

const mediaIds = new Map<string, number>();

async function mediaFor(payload: Payload, src: string, alt: string): Promise<number> {
  const known = mediaIds.get(src);
  if (known) return known;
  const filename = path.basename(src);
  const existing = await payload.find({ collection: "media", where: { filename: { equals: filename } }, limit: 1, depth: 0 });
  const id =
    existing.docs[0]?.id ??
    (await payload.create({ collection: "media", data: { alt }, filePath: path.join(publicDir, src), context })).id;
  mediaIds.set(src, id);
  payload.logger.info(`Photo ready: ${filename}`);
  return id;
}

type ServiceData = Omit<Service, "id" | "createdAt" | "updatedAt">;
type ServiceAreaData = Omit<ServiceArea, "id" | "createdAt" | "updatedAt">;

async function upsertService(payload: Payload, data: ServiceData): Promise<void> {
  const existing = await payload.find({ collection: "services", where: { slug: { equals: data.slug } }, limit: 1, depth: 0, draft: true });
  const doc = existing.docs[0];
  if (doc) await payload.update({ collection: "services", id: doc.id, data, context });
  else await payload.create({ collection: "services", data, context });
}

async function upsertServiceArea(payload: Payload, data: ServiceAreaData): Promise<void> {
  const existing = await payload.find({ collection: "serviceAreas", where: { slug: { equals: data.slug } }, limit: 1, depth: 0, draft: true });
  const doc = existing.docs[0];
  if (doc) await payload.update({ collection: "serviceAreas", id: doc.id, data, context });
  else await payload.create({ collection: "serviceAreas", data, context });
}

async function serviceIds(payload: Payload, slugs: string[]): Promise<number[]> {
  const found = await payload.find({ collection: "services", where: { slug: { in: slugs } }, limit: slugs.length, depth: 0, draft: true });
  return slugs.flatMap((slug) => found.docs.filter((doc) => doc.slug === slug).map((doc) => doc.id));
}

async function seed(): Promise<void> {
  const payload = await getPayload({ config });

  for (const [order, service] of services.entries()) {
    await upsertService(payload, {
      _status: "published",
      title: service.title,
      slug: service.slug,
      order,
      image: await mediaFor(payload, service.image, service.imageAlt),
      summary: service.summary,
      lede: service.lede,
      sections: service.sections.map((section) => ({
        heading: section.heading,
        paragraphs: section.paragraphs.map((text) => ({ text })),
      })),
      includes: service.includes,
    });
  }

  for (const [order, area] of areas.entries()) {
    await upsertServiceArea(payload, {
      _status: "published",
      name: area.name,
      slug: area.slug,
      abbr: area.abbr,
      home: area.home ?? false,
      order,
      image: await mediaFor(payload, area.image, area.imageAlt),
      summary: area.summary,
      filing: area.filing,
      focus: area.focus,
      local: area.local,
      agencyName: area.agencyName,
      agencyUrl: area.agencyUrl,
    });
  }

  await payload.updateGlobal({
    slug: "siteSettings",
    context,
    data: {
      _status: "published",
      firm: defaultFirmInfo,
      header: defaultHeader,
      footer: defaultFooter,
      sidebar: defaultSidebar,
      serviceTemplate: plain(defaultServiceTemplate),
      areaTemplate: plain(defaultAreaTemplate),
      steps,
      faqs,
      documentsToBring,
      processPhoto: await mediaFor(payload, processPhoto.src, processPhoto.alt),
      practicePhoto: await mediaFor(payload, practicePhoto.src, practicePhoto.alt),
      lauraPhoto: await mediaFor(payload, lauraPhoto.src, lauraPhoto.alt),
    },
  });

  const { audienceSlugs, featuredSlugs, ...home } = defaultHomePage;
  await payload.updateGlobal({
    slug: "homePage",
    context,
    data: {
      _status: "published",
      ...home,
      hero: { ...home.hero, image: await mediaFor(payload, "/brand/banner.jpg", home.hero.imageAlt) },
      audiences: await serviceIds(payload, audienceSlugs),
      featured: await serviceIds(payload, featuredSlugs),
    },
  });

  for (const key of Object.keys(pagePaths) as PageKey[]) {
    await payload.updateGlobal({ slug: key, context, data: { _status: "published", ...plain(defaultPages[key]) } });
  }

  payload.logger.info(`Seeded ${services.length} services, ${areas.length} service areas, shared content, the home page, and ${Object.keys(pagePaths).length} pages.`);
}

await seed();
process.exit(0);
