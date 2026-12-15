import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonLight, buttonPrimary, CoverImage, SectionIntro, TextLink } from "@/components/site-ui";
import { getStaffProfile } from "@/lib/auth";
import { getAreas, getHomePage, getServices, getSiteSettings } from "@/lib/cms";
import { previewing } from "@/lib/cms-preview";
import type { Service } from "@/lib/site-content";

export const metadata: Metadata = {
  title: {
    absolute: "TaxHelping2Day | Tax preparation and books, Hamilton, Texas",
  },
  description:
    "TaxHelping2Day is a private tax practice in Hamilton, Texas, led by Laura Wallace, Enrolled Agent. We prepare returns, keep books, and represent clients before the IRS.",
  alternates: { canonical: "/" },
};

function bySlug(services: Service[], slugs: string[]): Service[] {
  return slugs.flatMap((slug) => {
    const service = services.find((item) => item.slug === slug);
    return service ? [service] : [];
  });
}

export default async function HomePage() {
  const [staff, draft] = await Promise.all([getStaffProfile(), previewing()]);
  if (staff && !draft) redirect("/dashboard");
  const [services, areas, { firm, lauraPhoto, processPhoto, steps }, home] = await Promise.all([getServices(), getAreas(), getSiteSettings(), getHomePage()]);
  const featured = bySlug(services, home.featuredSlugs);
  const audiences = bySlug(services, home.audienceSlugs);

  return (
    <div>
      <section className="bg-foreground text-background">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 lg:py-20">
          <div className="flex max-w-3xl flex-col gap-6">
            <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">{home.hero.eyebrow}</p>
            <h1 className="font-serif text-4xl leading-[1.08] text-balance md:text-6xl">{home.hero.title}</h1>
            <p className="max-w-xl text-lg leading-8 text-pretty text-background/75">{home.hero.lede}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/contact" className={buttonPrimary}>
                {home.hero.primaryLabel}
              </Link>
              <a href={firm.phoneHref} className={buttonLight}>
                <span>{home.hero.callLabel}</span> <span>{firm.phone}</span>
              </a>
            </div>
          </div>
          <div className="relative aspect-video w-full overflow-hidden rounded-3xl">
            <Image src={home.heroImage.src} alt={home.heroImage.alt} fill priority className="object-contain" sizes="(min-width: 1152px) 72rem, 100vw" />
          </div>
        </div>
      </section>

      <section className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-16 sm:px-6 md:py-24">
        <div className="grid items-center gap-10 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-16">
          <Link href="/about/laura-wallace" className="group flex flex-col gap-4">
            <span>
              <CoverImage src={lauraPhoto.src} alt={lauraPhoto.alt} sizes="18rem" className="aspect-square rounded-3xl" />
            </span>
            <span className="flex flex-col gap-1">
              <span className="font-serif text-2xl text-foreground">{home.practice.lauraName}</span>
              <span className="text-sm text-muted-foreground">{home.practice.lauraCaption}</span>
            </span>
          </Link>
          <SectionIntro
            eyebrow={home.practice.eyebrow}
            title={home.practice.title}
            lede={home.practice.lede}
            action={
              <Link href="/about" className={`${buttonPrimary} whitespace-nowrap`}>
                {home.practice.buttonLabel}
              </Link>
            }
          />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {audiences.map((service) => (
            <Link
              key={service.slug}
              href={`/services/${service.slug}`}
              className="group overflow-hidden rounded-2xl border border-border bg-white hover:border-accent"
            >
              <span className="block">
                <CoverImage src={service.image} alt="" sizes="(min-width: 768px) 30vw, 100vw" className="aspect-[16/10]" />
              </span>
              <div className="flex flex-col gap-3 p-6">
                <h3 className="font-serif text-2xl">{service.title}</h3>
                <p className="text-sm leading-6 text-muted-foreground">{service.summary}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 md:py-24">
          <SectionIntro
            eyebrow={home.servicesIntro.eyebrow}
            title={home.servicesIntro.title}
            lede={home.servicesIntro.lede}
            action={
              <TextLink href="/services">
                <span>{home.servicesIntro.linkLabel}</span>
              </TextLink>
            }
          />
          <div className="grid gap-4 md:grid-cols-3">
            {featured.map((service, index) => (
              <Link
                key={service.slug}
                href={`/services/${service.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-background hover:border-accent"
              >
                <div className="relative">
                  <CoverImage src={service.image} alt="" sizes="(min-width: 768px) 30vw, 100vw" className="aspect-[16/10]" />
                  <span className="absolute top-4 left-4 rounded-full bg-background/90 px-3 py-1 font-serif text-sm text-primary">0{index + 1}</span>
                </div>
                <div className="flex h-full flex-col gap-4 p-6">
                  <h3 className="font-serif text-2xl">{service.title}</h3>
                  <p className="text-sm leading-6 text-muted-foreground">{service.summary}</p>
                  <span className="mt-auto text-sm font-medium text-accent">{home.servicesIntro.moreLabel}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 md:py-24">
        <SectionIntro eyebrow={home.reasonsIntro.eyebrow} title={home.reasonsIntro.title} />
        <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {home.reasons.map((reason, index) => (
            <div key={reason.id ?? reason.title} className="flex flex-col gap-3 bg-background p-6">
              <span className="font-serif text-sm text-primary">0{index + 1}</span>
              <h3 className="font-serif text-xl">{reason.title}</h3>
              <p className="text-sm leading-6 text-muted-foreground">{reason.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 md:py-20">
          <SectionIntro
            eyebrow={home.areasIntro.eyebrow}
            title={home.areasIntro.title}
            lede={home.areasIntro.lede}
            action={
              <TextLink href="/service-areas">
                <span>{home.areasIntro.linkLabel}</span>
              </TextLink>
            }
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {areas.map((area) => (
              <Link key={area.slug} href={`/service-areas/${area.slug}`} className="group relative overflow-hidden rounded-2xl">
                <span className="block">
                  <CoverImage src={area.image} alt="" sizes="(min-width: 1024px) 22vw, 50vw" className="aspect-[4/3]" />
                </span>
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-3 text-white sm:p-4">
                  <span className="font-serif text-lg leading-tight text-balance sm:text-xl">{area.name}</span>
                  {area.home ? <span className="text-xs tracking-[0.16em] text-primary uppercase">{home.areasIntro.officeLabel}</span> : null}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="lg:sticky lg:top-24">
          <CoverImage
            src={processPhoto.src}
            alt={processPhoto.alt}
            sizes="(min-width: 1024px) 32rem, 100vw"
            className="aspect-[16/10] rounded-3xl lg:aspect-[4/5]"
          />
        </div>
        <div className="flex flex-col gap-10">
          <SectionIntro eyebrow={home.process.eyebrow} title={home.process.title} />
          <ol className="grid gap-8 sm:grid-cols-2">
            {steps.map((step, index) => (
              <li key={step.id ?? step.title} className="flex flex-col gap-3 border-t-2 border-primary pt-4">
                <span className="font-serif text-sm text-primary">0{index + 1}</span>
                <h3 className="font-serif text-xl">{step.title}</h3>
                <p className="text-sm leading-6 text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-foreground text-background">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:py-20">
          <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">{home.closing.eyebrow}</p>
          <h2 className="font-serif text-4xl text-balance md:text-5xl">{home.closing.title}</h2>
          <p className="max-w-xl text-lg leading-8 text-background/75">{home.closing.lede}</p>
          <div className="flex flex-wrap items-center gap-4">
            <a href={firm.phoneHref} className="max-w-full font-serif text-2xl break-words text-primary sm:text-3xl">
              {firm.phone}
            </a>
            <Link href="/contact" className={buttonPrimary}>
              {home.closing.buttonLabel}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
