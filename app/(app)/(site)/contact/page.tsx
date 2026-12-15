import type { Metadata } from "next";
import { PageBody, pageFrame, SiteFrame } from "@/components/site-frame";
import { getPage, getSiteSettings } from "@/lib/cms";

export const metadata: Metadata = {
  title: "Contact",
  description: "Call, email, or write TaxHelping2Day LLC at PO Box 30, Hamilton, Texas.",
  alternates: { canonical: "/contact" },
};

const label = "text-xs font-medium tracking-[0.16em] text-accent uppercase";

export default async function ContactPage() {
  const [page, { firm }] = await Promise.all([getPage("contactPage"), getSiteSettings()]);
  return (
    <SiteFrame {...pageFrame(page)}>
      <div className="grid gap-4 sm:grid-cols-3">
        <a href={firm.phoneHref} className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-5 text-foreground no-underline">
          <span className={label}>{page.callLabel}</span>
          <span className="font-serif text-2xl text-foreground">{firm.phone}</span>
        </a>
        <a href={`mailto:${firm.email}`} className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-5 no-underline">
          <span className={label}>{page.emailLabel}</span>
          <span className="font-serif text-lg leading-snug break-all text-foreground">{firm.email}</span>
        </a>
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-5">
          <span className={label}>{page.mailLabel}</span>
          <span className="font-serif text-xl">
            <span>{firm.mailingAddress}</span>
            <br />
            <span>{firm.city}</span>, <span>{firm.region}</span> <span>{firm.postalCode}</span>
          </span>
        </div>
      </div>
      <PageBody body={page.body} />
    </SiteFrame>
  );
}
