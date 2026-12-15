import type { SerializedEditorState } from "@payloadcms/richtext-lexical/lexical";
import { firm } from "@/lib/firm";
import { photoCredits, type PhotoCredit } from "@/lib/photo-credits";
import { richText } from "@/lib/rich-text";

export type LinkItem = { id?: string | null; label: string; href: string };
export type RichBody = SerializedEditorState | null;

export type FirmInfo = {
  name: string;
  legalName: string;
  phone: string;
  email: string;
  mailingAddress: string;
  city: string;
  region: string;
  postalCode: string;
  facebook: string;
  instagram: string;
};

export type HeaderCopy = { links: LinkItem[]; callLabel: string; portalLabel: string };
export type FooterCopy = { contactHeading: string; firmHeading: string; links: LinkItem[] };
export type SidebarCopy = { heading: string; buttonLabel: string };
export type ServiceTemplate = { includesHeading: string; closing: RichBody };
export type AreaTemplate = {
  titleTemplate: string;
  filingHeading: string;
  offerHeading: string;
  beginHeading: string;
  readyHeading: string;
  agencyIntro: string;
  closing: RichBody;
};

export type PageCopy = { eyebrow: string; title: string; lede: string; body: RichBody };

export type IntroCopy = { eyebrow: string; title: string; lede: string };
export type IntroWithLink = IntroCopy & { linkLabel: string };

export type HomePage = {
  hero: { eyebrow: string; title: string; lede: string; primaryLabel: string; callLabel: string; imageAlt: string };
  practice: IntroCopy & { buttonLabel: string; lauraName: string; lauraCaption: string };
  audienceSlugs: string[];
  servicesIntro: IntroWithLink & { moreLabel: string };
  featuredSlugs: string[];
  reasonsIntro: { eyebrow: string; title: string };
  reasons: { id?: string | null; title: string; body: string }[];
  areasIntro: IntroWithLink & { officeLabel: string };
  process: { eyebrow: string; title: string };
  closing: IntroCopy & { buttonLabel: string };
};

export type PageKey =
  | "aboutPage"
  | "lauraPage"
  | "contactPage"
  | "servicesPage"
  | "serviceAreasPage"
  | "faqPage"
  | "resourcesPage"
  | "taxCenterPage"
  | "securityPage"
  | "privacyPage"
  | "termsPage"
  | "disclaimerPage"
  | "photoCreditsPage"
  | "siteMapPage";

export type PageContent = {
  aboutPage: PageCopy & { intro: RichBody };
  lauraPage: PageCopy;
  contactPage: PageCopy & { callLabel: string; emailLabel: string; mailLabel: string };
  servicesPage: PageCopy;
  serviceAreasPage: PageCopy & { officeLabel: string };
  faqPage: PageCopy;
  resourcesPage: PageCopy & { stepsHeading: string };
  taxCenterPage: PageCopy & { federalHeading: string; federalLinks: (LinkItem & { note: string })[]; statesHeading: string };
  securityPage: PageCopy;
  privacyPage: PageCopy;
  termsPage: PageCopy;
  disclaimerPage: PageCopy;
  photoCreditsPage: PageCopy & { credits: (PhotoCredit & { id?: string | null })[] };
  siteMapPage: PageCopy & {
    firmHeading: string;
    firmLinks: LinkItem[];
    servicesHeading: string;
    allServicesLabel: string;
    areasHeading: string;
    allAreasLabel: string;
  };
};

export const pagePaths: Record<PageKey, string> = {
  aboutPage: "/about",
  lauraPage: "/about/laura-wallace",
  contactPage: "/contact",
  servicesPage: "/services",
  serviceAreasPage: "/service-areas",
  faqPage: "/faq",
  resourcesPage: "/resources",
  taxCenterPage: "/resources/tax-center",
  securityPage: "/security",
  privacyPage: "/privacy",
  termsPage: "/terms",
  disclaimerPage: "/disclaimer",
  photoCreditsPage: "/photo-credits",
  siteMapPage: "/site-map",
};

export const defaultFirmInfo: FirmInfo = {
  name: firm.name,
  legalName: firm.legalName,
  phone: firm.phone,
  email: firm.email,
  mailingAddress: firm.mailingAddress,
  city: firm.city,
  region: firm.region,
  postalCode: firm.postalCode,
  facebook: firm.facebook,
  instagram: firm.instagram,
};

const address = `${firm.mailingAddress}, ${firm.city}, ${firm.region} ${firm.postalCode}`;
const effective = "Effective November 19, 2026.";

export const defaultHeader: HeaderCopy = {
  links: [
    { label: "Home", href: "/" },
    { label: "About", href: "/about" },
    { label: "Services", href: "/services" },
    { label: "Service areas", href: "/service-areas" },
    { label: "Resources", href: "/resources" },
    { label: "Contact", href: "/contact" },
  ],
  callLabel: "Call",
  portalLabel: "Client portal",
};

export const defaultFooter: FooterCopy = {
  contactHeading: "Contact",
  firmHeading: "Firm",
  links: [
    { label: "About", href: "/about" },
    { label: "Services", href: "/services" },
    { label: "Resources", href: "/resources" },
    { label: "Contact", href: "/contact" },
    { label: "Privacy", href: "/privacy" },
    { label: "Terms", href: "/terms" },
    { label: "Disclaimer", href: "/disclaimer" },
    { label: "Photo credits", href: "/photo-credits" },
  ],
};

export const defaultSidebar: SidebarCopy = { heading: "Services", buttonLabel: "Get in contact" };

export const defaultServiceTemplate: ServiceTemplate = {
  includesHeading: "What this includes",
  closing: richText([
    {
      paragraph: [
        { text: "Call or email to schedule a conversation", href: "/contact" },
        ". Current clients can ",
        { text: "open the client portal", href: "/login" },
        ".",
      ],
    },
  ]),
};

export const defaultAreaTemplate: AreaTemplate = {
  titleTemplate: "Tax preparation in {state}",
  filingHeading: "How {state} filing works",
  offerHeading: "What we offer {state} clients",
  beginHeading: "How an engagement begins",
  readyHeading: "What to have ready",
  agencyIntro: "Forms and instructions for this state are published by the",
  closing: richText([
    {
      paragraph: [
        "Federal forms are published by the ",
        { text: "IRS", href: "https://www.irs.gov/forms-instructions" },
        ". We prepare the returns in your engagement and review them with you before filing.",
      ],
    },
    {
      paragraph: ["Call ", { text: firm.phone, href: firm.phoneHref }, " or ", { text: "write to us", href: "/contact" }, "."],
    },
  ]),
};

export function fillState(template: string, state: string): string {
  return template.replaceAll("{state}", state);
}

export const defaultHomePage: HomePage = {
  hero: {
    eyebrow: firm.serviceLine,
    title: "Trusted tax preparation in Hamilton, Texas",
    lede: "A private practice led by Laura Wallace, Enrolled Agent. We prepare returns, keep the books, and stand with you if the IRS has a question.",
    primaryLabel: "Get in contact",
    callLabel: "Call",
    imageAlt: "TaxHelping2Day desk with the firm name, phone, and website",
  },
  practice: {
    eyebrow: "Our practice",
    title: "Where personal care meets a careful return",
    lede: firm.mission,
    buttonLabel: "More about us",
    lauraName: "Laura Wallace, EA",
    lauraCaption: "Enrolled Agent, Hamilton, Texas",
  },
  audienceSlugs: ["individuals", "businesses", "nonprofits"],
  servicesIntro: {
    eyebrow: "Services",
    title: "Services tailored to your needs",
    lede: "Personal returns, business books, and planning through the year. Start with the work in front of you.",
    linkLabel: "View all services",
    moreLabel: "Learn more",
  },
  featuredSlugs: ["tax-preparation", "bookkeeping", "tax-planning"],
  reasonsIntro: { eyebrow: "Why clients stay", title: "Why families and businesses trust us" },
  reasons: [
    { title: "An enrolled agent", body: "Laura Wallace is licensed by the IRS to prepare returns and to represent you." },
    { title: "A written engagement", body: "You see the scope and the fee before any preparation begins." },
    { title: "A private portal", body: "Your records stay in a folder only you and our team can open." },
    { title: "One team", body: "Clients in eleven states work with the same practice in Hamilton." },
  ],
  areasIntro: {
    eyebrow: "Service area",
    title: "Where we work",
    lede: "Our office is in Hamilton. Clients across these states work with the same team.",
    linkLabel: "All service areas",
    officeLabel: "Office",
  },
  process: { eyebrow: "How we work", title: "From the first call to a filed return" },
  closing: {
    eyebrow: "Contact",
    title: "How can we help you?",
    lede: "Call or write. We will tell you whether we can take the work, and what it will cost, before anything begins.",
    buttonLabel: "Get in contact",
  },
};

export const defaultPages: PageContent = {
  aboutPage: {
    eyebrow: "Our firm",
    title: "A private tax practice in Hamilton, Texas",
    lede: firm.mission,
    intro: richText([
      {
        paragraph: [
          "The practice is led by ",
          { text: "Laura Wallace, EA", href: "/about/laura-wallace" },
          ". She is licensed by the IRS to prepare federal returns and to represent taxpayers. Clients know who is responsible for the work.",
        ],
      },
    ]),
    body: richText([
      { heading: "Who we serve" },
      {
        paragraph: [
          "Individuals, businesses, and non-profits. A personal return, a set of books, and a Form 990 are different engagements. Each one begins with a conversation, a written scope, and a fee you can accept before we start.",
        ],
      },
      { heading: "Where we serve" },
      {
        paragraph: [
          `From Hamilton, Texas, for clients in Texas, Oklahoma, Arkansas, Alabama, Tennessee, Kansas, Florida, Arizona, Virginia, New York, and California. You will reach the same team on ${firm.phone}, and your documents will live in one private portal.`,
        ],
      },
      { heading: "How to begin" },
      {
        paragraph: [
          "Call or write. We will tell you whether we can take the work and what it will cost. When you are ready, we invite you to the portal to complete your profile, sign the engagement, and send your records. You can also read how we ",
          { text: "protect client information", href: "/security" },
          ".",
        ],
      },
    ]),
  },
  lauraPage: {
    eyebrow: "Our firm",
    title: "Laura Wallace, EA",
    lede: "Laura Wallace leads TaxHelping2Day. She is an enrolled agent, licensed by the IRS, and she is the person responsible for the practice.",
    body: richText([
      {
        paragraph: [
          "Enrollment is a federal license. It authorizes Laura to prepare federal tax returns and to represent clients before the Internal Revenue Service. Clients of this practice work with her and her team, not with a rotating desk at a seasonal office.",
        ],
      },
      {
        paragraph: [
          "If the IRS sends a notice, representation can be part of the engagement. You sign Form 2848 in the client portal, and our team submits it so Laura can speak for you. The scope of that work is written down before it begins.",
        ],
      },
      {
        paragraph: [
          "To talk about a return, call ",
          { text: firm.phone, href: firm.phoneHref },
          " or email ",
          { text: firm.email, href: `mailto:${firm.email}` },
          ". More about the practice is on the ",
          { text: "firm page", href: "/about" },
          ".",
        ],
      },
    ]),
  },
  contactPage: {
    eyebrow: "Contact",
    title: "How can we help you?",
    lede: "Tell us what you need. We will follow up with a time to talk and, if we are the right practice, a clear fee and an invitation to the client portal.",
    callLabel: "Call",
    emailLabel: "Email",
    mailLabel: "Mail",
    body: richText([
      {
        paragraph: [
          "Current clients may ",
          { text: "sign in to the portal", href: "/login" },
          ". If you are new, tell us the service you need and the state where you live or operate.",
        ],
      },
    ]),
  },
  servicesPage: {
    eyebrow: "Our services",
    title: "Books and taxes, from start to finish",
    lede: "We prepare returns, keep books, and help you plan. Every engagement starts with a conversation, a written scope, and a fee agreed before the work begins.",
    body: null,
  },
  serviceAreasPage: {
    eyebrow: "Service areas",
    title: "Eleven states, one standard of care",
    lede: "Our office is in Hamilton, Texas. Clients in these states work with the same enrolled agent and the same team, by phone and through a private portal.",
    officeLabel: "Office",
    body: null,
  },
  faqPage: {
    eyebrow: "Resources",
    title: "Questions clients ask",
    lede: "A few answers before we talk. The written engagement is where the specific work and the fee are defined.",
    body: null,
  },
  resourcesPage: {
    eyebrow: "Resources",
    title: "What to gather before we start",
    lede: "A complete set of records lets us prepare the return carefully and review it with you. This is what we ask clients to gather.",
    stepsHeading: "Once we have agreed to work together",
    body: richText([
      {
        paragraph: [
          "Official dates, forms, and recordkeeping guidance are collected on the ",
          { text: "tax center", href: "/resources/tax-center" },
          ".",
        ],
      },
    ]),
  },
  taxCenterPage: {
    eyebrow: "Resources",
    title: "Tax center",
    lede: "These links open the IRS and the state tax agencies in our service area. They publish the current forms, the filing calendar, and the rules for keeping records.",
    federalHeading: "Internal Revenue Service",
    federalLinks: [
      { href: "https://www.irs.gov/filing", label: "Filing", note: "Where the IRS explains how to file." },
      { href: "https://www.irs.gov/refunds", label: "Where’s My Refund", note: "The IRS tool for the status of a federal refund." },
      { href: "https://www.irs.gov/filing/individuals/when-to-file", label: "When to file", note: "The IRS calendar for individual returns." },
      { href: "https://www.irs.gov/forms-instructions", label: "Forms and instructions", note: "Current federal forms." },
      {
        href: "https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records",
        label: "How long to keep records",
        note: "IRS guidance on how long to keep tax records.",
      },
      {
        href: "https://www.irs.gov/tax-professionals/submit-forms-2848-and-8821-online",
        label: "Submit Form 2848 online",
        note: "Where a signed power of attorney is submitted to the IRS.",
      },
    ],
    statesHeading: "State agencies we serve",
    body: null,
  },
  securityPage: {
    eyebrow: "Our firm",
    title: "Your records stay with us",
    lede: "A tax practice is trusted with Social Security numbers, identification, and the details of a household or a business. We treat that information as confidential.",
    body: richText([
      { heading: "A private sign-in" },
      {
        paragraph: [
          "Clients sign in with a one-time link sent to their email. There is no password to reuse. The link expires after it is used, and an email we do not have on file cannot open an account.",
        ],
      },
      { heading: "Encrypted identification numbers" },
      {
        paragraph: [
          "Social Security numbers and employer identification numbers are encrypted. The portal shows only the last four digits. Your profile, documents, signed letters, and messages are visible to you and to our team.",
        ],
      },
      { heading: "Not sold, and not used to train software" },
      {
        paragraph: [
          "We do not sell client information. Documents and identification numbers are not sent to an AI model. A message you send is read by the firm.",
        ],
      },
    ]),
  },
  privacyPage: {
    eyebrow: "Firm",
    title: "Privacy policy",
    lede: `${firm.legalName} keeps client information confidential. We use it to prepare a return, keep books, and speak with you. We do not sell it.`,
    body: richText([
      { paragraph: [effective] },
      { heading: "Who this covers" },
      {
        paragraph: [
          `This policy describes the public website at ${firm.domain} and the client portal. ${firm.legalName} is a private tax practice in ${firm.city}, ${firm.region}. Laura Wallace, Enrolled Agent, leads the practice. The written engagement for a particular return states the work we have accepted. This page states how we handle personal information.`,
        ],
      },
      { heading: "What we collect" },
      {
        paragraph: [
          "If you call or email us, we keep your name, your contact details, and what you wrote, so we can reply. This website does not add you to a mailing list.",
        ],
      },
      {
        paragraph: [
          "If we invite you to the portal, we keep the profile you save: legal name, phone, address, who we are helping, spouse name when you provide it, and the tax years you name. A Social Security number or employer identification number is encrypted. The portal shows only the last four digits.",
        ],
      },
      {
        paragraph: [
          "We also keep the files you upload, messages with the firm, the engagement letter and its signature when one is sent, a drawn signature on Form 2848, and a typed name when you authorize e-file of a specific version of a return. An email address we do not have on file cannot open an account.",
        ],
      },
      { heading: "How we use it" },
      {
        paragraph: [
          "We use this information to decide whether we can take the work, to prepare and review a return, to keep books, to send the engagement and Form 2848, to request documents, and to answer you. A message you send is read by the firm. We do not use your documents or identification numbers to train an AI model, and we do not send them to one.",
        ],
      },
      { heading: "Who can see it" },
      {
        paragraph: [
          "Your portal file is visible to you and to our team. We share a return, a form, or a record with the IRS or a state tax agency when you have asked us to file or to represent you, and when the law requires it. We do not sell personal information and we do not share it for advertising.",
        ],
      },
      {
        paragraph: [
          "A few companies process information so the portal can function. Clerk sends the sign-in code and keeps the session. Supabase stores the portal records. Resend delivers email from the firm. When we send an engagement letter for electronic signature, DocuSeal handles that signing step. Each one receives only what that step requires.",
        ],
      },
      { heading: "Cookies" },
      {
        paragraph: [
          "The public pages do not use advertising or analytics cookies. Signing in sets a session cookie so the portal knows it is you. That cookie is not used to follow you across other websites.",
        ],
      },
      { heading: "How long we keep it" },
      {
        paragraph: [
          "We keep a client file for the engagement and for the period the tax rules require a preparer to keep records. If you wrote before we accepted any work, we keep that message long enough to answer it and to know whether we spoke. You may ask what we still hold. Some records cannot be deleted while a return is open or while the retention period runs.",
        ],
      },
      { heading: "Security" },
      {
        paragraph: [
          "Clients sign in with a code sent to their email. Identification numbers are encrypted. Access to a file is limited to that client and our team. No method of storage is perfect. If we learn of unauthorized access to a client file, we will tell the people affected and take the steps the situation requires. A fuller description of the portal is on the ",
          { text: "security", href: "/security" },
          " page.",
        ],
      },
      { heading: "Children" },
      {
        paragraph: [
          "This site and the portal are for adults who need tax preparation, bookkeeping, or representation. We do not knowingly collect information from a child for the child’s own account.",
        ],
      },
      { heading: "Changes and questions" },
      {
        paragraph: [
          "If we change this policy, we will post the new version on this page and change the date above. Questions about your information can be sent to ",
          { text: firm.email, href: `mailto:${firm.email}` },
          ` or by mail to ${address}.`,
        ],
      },
    ]),
  },
  termsPage: {
    eyebrow: "Firm",
    title: "Terms of agreement",
    lede: "These terms cover the use of this website and the client portal. Preparing a return, keeping books, or representing you begins only when we accept that work in a written engagement.",
    body: richText([
      { paragraph: [effective] },
      { heading: "The practice" },
      {
        paragraph: [
          `${firm.legalName} is a private tax practice in ${firm.city}, ${firm.region}, led by Laura Wallace, Enrolled Agent. We are not a law firm and we are not an investment adviser. Pages on this site describe the practice in general. They are not advice for your facts, and they do not make you a client.`,
        ],
      },
      { heading: "When we are engaged" },
      {
        paragraph: [
          "A call, an email, or an account in the portal does not by itself start the work. We tell you whether we can take it, and the scope and the fee, before preparation begins. The engagement letter for that return is the agreement for the work. If that letter and these terms ever differ about the preparation itself, the letter controls.",
        ],
      },
      { heading: "The website" },
      {
        paragraph: [
          `You may read these pages for your own information. You may not copy the site for a competing practice, scrape it, or interfere with it. The name ${firm.name}, the logo, and the text we wrote belong to the firm. Photographs are credited on the `,
          { text: "photo credits", href: "/photo-credits" },
          " page and are used under the licenses named there.",
        ],
      },
      {
        paragraph: [
          "Links to IRS.gov and to state tax agencies leave this site. Those agencies publish the forms, the calendars, and their own rules. A description of a state on this site is general. Your return may differ, and we will say how when we have your records.",
        ],
      },
      { heading: "The portal" },
      {
        paragraph: [
          "The portal is for clients we have invited. You sign in with a code sent to the email on file. Keep that email to yourself, and do not forward a sign-in code. You are responsible for the accuracy of the profile and the files you send. Tell us if a record is wrong.",
        ],
      },
      {
        paragraph: [
          "Files you upload should be yours to share with a preparer. Do not upload a file that contains someone else’s information unless you are allowed to give it to us for the return.",
        ],
      },
      {
        paragraph: [
          "A drawn signature on Form 2848 is your signature on that form for the years in your profile. It authorizes the named representative before the IRS only after the firm submits the form the way the IRS requires. The portal itself does not transmit the form to the IRS. A typed name on an e-file authorization is your record that the firm may e-file that version of the return. It is not the engagement letter and it is not Form 2848. If the numbers change, we ask again.",
        ],
      },
      { heading: "Fees" },
      {
        paragraph: [
          "The website does not quote a fee for your return. The fee, and what it covers, is in the engagement letter before preparation begins.",
        ],
      },
      { heading: "Availability" },
      {
        paragraph: [
          "We intend the site and the portal to be available, and we protect the records as described in our ",
          { text: "privacy policy", href: "/privacy" },
          " and on the ",
          { text: "security", href: "/security" },
          " page. We may suspend a sign-in that we did not issue, or one that is being misused. We may also take the portal offline for a repair. We do not promise that the site will be uninterrupted.",
        ],
      },
      { heading: "Limits" },
      {
        paragraph: [
          `To the extent the law allows, ${firm.legalName} is not liable for a loss that comes from using the public pages, from a third-party site we link to, or from a delay outside our control. This limit does not reduce a duty we owe you under a signed engagement, under Treasury Circular 230, or under another rule that cannot be waived.`,
        ],
      },
      { heading: "Law" },
      {
        paragraph: [
          "These terms are governed by the law of the State of Texas, without regard to conflict-of-law rules. The federal rules that govern enrolled agents and tax return preparers still apply to the preparation and to any representation.",
        ],
      },
      { heading: "Changes and contact" },
      {
        paragraph: [
          "We may update these terms by posting a new version on this page and changing the date above. Continued use of the website after that date is acceptance of the new terms. An engagement already signed keeps the letter you signed.",
        ],
      },
      {
        paragraph: [
          "Questions can be sent to ",
          { text: firm.email, href: `mailto:${firm.email}` },
          ", by phone at ",
          { text: firm.phone, href: firm.phoneHref },
          `, or by mail to ${address}.`,
        ],
      },
    ]),
  },
  disclaimerPage: {
    eyebrow: "Firm",
    title: "Disclaimer",
    lede: "These pages introduce the practice. Advice for your return begins only after we have accepted the engagement in writing.",
    body: richText([
      {
        paragraph: [
          "Tax results depend on your facts and on the year. The descriptions of state filing on this site are general. Your return may differ, and we will tell you how when we have your records.",
        ],
      },
      {
        paragraph: [
          `${firm.legalName} is a private tax practice led by an enrolled agent. We are not a law firm and we are not an investment adviser. Links to IRS.gov and to state tax agencies leave this site. Those agencies publish the forms and the due dates.`,
        ],
      },
    ]),
  },
  photoCreditsPage: {
    eyebrow: "Firm",
    title: "Photo credits",
    lede: "These are photographs of real places and real work. They are not pictures of our clients or of our office.",
    credits: photoCredits,
    body: null,
  },
  siteMapPage: {
    eyebrow: "Firm",
    title: "Site map",
    lede: "Public pages. The inbox, contacts, and client checklist are behind a sign-in and are not listed here.",
    firmHeading: "Firm",
    firmLinks: [
      { label: "Home", href: "/" },
      { label: "Our firm", href: "/about" },
      { label: "Laura Wallace, EA", href: "/about/laura-wallace" },
      { label: "Security", href: "/security" },
      { label: "Contact", href: "/contact" },
      { label: "Resources", href: "/resources" },
      { label: "Tax center", href: "/resources/tax-center" },
      { label: "Questions", href: "/faq" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms of agreement", href: "/terms" },
      { label: "Disclaimer", href: "/disclaimer" },
      { label: "Photo credits", href: "/photo-credits" },
      { label: "Client portal", href: "/login" },
    ],
    servicesHeading: "Services",
    allServicesLabel: "All services",
    areasHeading: "Service areas",
    allAreasLabel: "All service areas",
    body: null,
  },
};
