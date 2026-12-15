import type { Field, GlobalConfig } from "payload";
import { pagePaths, type PageKey } from "../../lib/site-pages";
import { draftVersions, previewUrl } from "../preview";
import { revalidateGlobal } from "../revalidate";

export const linkFields: Field[] = [
  { name: "label", type: "text", required: true },
  {
    name: "href",
    type: "text",
    required: true,
    admin: {
      description: "A page on this site, such as /contact, or a full web address.",
    },
  },
];

export const websiteGroup = "Website pages";

function pageGlobal(slug: PageKey, label: string, fields: Field[] = []): GlobalConfig {
  return {
    slug,
    label,
    admin: {
      group: websiteGroup,
      description: `The page at ${pagePaths[slug]}.`,
      livePreview: { url: previewUrl(pagePaths[slug]) },
    },
    versions: draftVersions,
    hooks: { afterChange: [revalidateGlobal] },
    fields: [
      {
        name: "eyebrow",
        type: "text",
        label: "Small label",
        admin: { description: "The short label above the heading." },
      },
      { name: "title", type: "text", label: "Heading" },
      { name: "lede", type: "textarea", label: "Opening paragraph" },
      ...fields,
      {
        name: "body",
        type: "richText",
        admin: { description: "Text shown after the rest of the page." },
      },
    ],
  };
}

export const pageGlobals: GlobalConfig[] = [
  pageGlobal("aboutPage", "Our firm page", [
    {
      name: "intro",
      type: "richText",
      admin: { description: "The paragraph beside Laura's photo." },
    },
  ]),
  pageGlobal("lauraPage", "Laura Wallace page"),
  pageGlobal("contactPage", "Contact page", [
    { name: "callLabel", type: "text" },
    { name: "emailLabel", type: "text" },
    { name: "mailLabel", type: "text" },
  ]),
  pageGlobal("servicesPage", "Services page"),
  pageGlobal("serviceAreasPage", "Service areas page", [
    {
      name: "officeLabel",
      type: "text",
      admin: { description: "The badge on the firm's home state." },
    },
  ]),
  pageGlobal("faqPage", "Questions page"),
  pageGlobal("resourcesPage", "Resources page", [{ name: "stepsHeading", type: "text" }]),
  pageGlobal("taxCenterPage", "Tax center page", [
    { name: "federalHeading", type: "text" },
    {
      name: "federalLinks",
      type: "array",
      labels: { singular: "IRS link", plural: "IRS links" },
      fields: [...linkFields, { name: "note", type: "text" }],
    },
    { name: "statesHeading", type: "text" },
  ]),
  pageGlobal("securityPage", "Security page"),
  pageGlobal("privacyPage", "Privacy page"),
  pageGlobal("termsPage", "Terms page"),
  pageGlobal("disclaimerPage", "Disclaimer page"),
  pageGlobal("photoCreditsPage", "Photo credits page", [
    {
      name: "credits",
      type: "array",
      labels: { singular: "Credit", plural: "Credits" },
      fields: [
        { name: "label", type: "text", required: true },
        { name: "creator", type: "text", required: true },
        { name: "license", type: "text", required: true },
        { name: "licenseUrl", type: "text", required: true },
        { name: "sourceLabel", type: "text", required: true },
        { name: "sourceUrl", type: "text", required: true },
      ],
    },
  ]),
  pageGlobal("siteMapPage", "Site map page", [
    { name: "firmHeading", type: "text" },
    {
      name: "firmLinks",
      type: "array",
      labels: { singular: "Link", plural: "Firm links" },
      fields: linkFields,
    },
    { name: "servicesHeading", type: "text" },
    { name: "allServicesLabel", type: "text" },
    { name: "areasHeading", type: "text" },
    { name: "allAreasLabel", type: "text" },
  ]),
];
