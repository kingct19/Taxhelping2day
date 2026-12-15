import type { Field, GlobalConfig } from "payload";
import { draftVersions, previewUrl } from "../preview";
import { revalidateGlobal } from "../revalidate";
import { websiteGroup } from "./page-globals";

const intro: Field[] = [
  { name: "eyebrow", type: "text", label: "Small label" },
  { name: "title", type: "text", label: "Heading" },
];

function section(name: string, label: string, fields: Field[]): Field {
  return { name, label, type: "group", fields };
}

export const HomePage: GlobalConfig = {
  slug: "homePage",
  label: "Home page",
  admin: {
    group: websiteGroup,
    description: "The page at /.",
    livePreview: { url: previewUrl("/") },
  },
  versions: draftVersions,
  hooks: { afterChange: [revalidateGlobal] },
  fields: [
    section("hero", "Top of the page", [
      ...intro,
      { name: "lede", type: "textarea", label: "Opening paragraph" },
      { name: "primaryLabel", type: "text", label: "Button" },
      {
        name: "callLabel",
        type: "text",
        label: "Call button",
        admin: { description: "The phone number is added after this word." },
      },
      { name: "image", type: "upload", relationTo: "media" },
      { name: "imageAlt", type: "text", label: "Image description" },
    ]),
    section("practice", "Our practice", [
      ...intro,
      { name: "lede", type: "textarea", label: "Paragraph" },
      { name: "buttonLabel", type: "text", label: "Button" },
      { name: "lauraName", type: "text", label: "Name under the photo" },
      { name: "lauraCaption", type: "text", label: "Caption under the name" },
    ]),
    {
      name: "audiences",
      type: "relationship",
      relationTo: "services",
      hasMany: true,
      admin: { description: "The three services shown under Our practice." },
    },
    section("servicesIntro", "Services", [
      ...intro,
      { name: "lede", type: "textarea", label: "Paragraph" },
      { name: "linkLabel", type: "text", label: "Link to all services" },
      { name: "moreLabel", type: "text", label: "Card link" },
    ]),
    {
      name: "featured",
      type: "relationship",
      relationTo: "services",
      hasMany: true,
      admin: { description: "The services shown as numbered cards." },
    },
    section("reasonsIntro", "Why clients stay", intro),
    {
      name: "reasons",
      type: "array",
      labels: { singular: "Reason", plural: "Reasons" },
      fields: [
        { name: "title", type: "text", required: true },
        { name: "body", type: "textarea", required: true },
      ],
    },
    section("areasIntro", "Where we work", [
      ...intro,
      { name: "lede", type: "textarea", label: "Paragraph" },
      { name: "linkLabel", type: "text", label: "Link to all service areas" },
      { name: "officeLabel", type: "text", label: "Badge on the home state" },
    ]),
    section("process", "How we work", intro),
    section("closing", "Contact section", [
      ...intro,
      { name: "lede", type: "textarea", label: "Paragraph" },
      { name: "buttonLabel", type: "text", label: "Button" },
    ]),
  ],
};
