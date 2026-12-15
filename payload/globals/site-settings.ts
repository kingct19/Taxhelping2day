import type { GlobalConfig } from "payload";
import { draftVersions, previewUrl } from "../preview";
import { revalidateGlobal } from "../revalidate";
import { linkFields, websiteGroup } from "./page-globals";

export const SiteSettings: GlobalConfig = {
  slug: "siteSettings",
  label: "Shared content",
  admin: {
    group: websiteGroup,
    description:
      "Firm details, the header and footer, and text used on more than one page. The preview opens the home page; use its menu to reach other pages.",
    livePreview: { url: previewUrl("/") },
  },
  versions: draftVersions,
  hooks: { afterChange: [revalidateGlobal] },
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: "Firm details",
          fields: [
            {
              name: "firm",
              type: "group",
              label: false,
              fields: [
                { name: "name", type: "text" },
                { name: "legalName", type: "text" },
                { name: "phone", type: "text" },
                { name: "email", type: "email" },
                { name: "mailingAddress", type: "text" },
                { name: "city", type: "text" },
                { name: "region", type: "text", label: "State" },
                { name: "postalCode", type: "text", label: "ZIP code" },
                { name: "facebook", type: "text", label: "Facebook address" },
                { name: "instagram", type: "text", label: "Instagram address" },
              ],
            },
          ],
        },
        {
          label: "Header and footer",
          fields: [
            {
              name: "header",
              type: "group",
              fields: [
                {
                  name: "links",
                  type: "array",
                  labels: { singular: "Link", plural: "Menu links" },
                  admin: {
                    description: "The link to /services also opens the list of services.",
                  },
                  fields: linkFields,
                },
                {
                  name: "callLabel",
                  type: "text",
                  admin: { description: "The phone button on small screens." },
                },
                { name: "portalLabel", type: "text" },
              ],
            },
            {
              name: "footer",
              type: "group",
              fields: [
                { name: "contactHeading", type: "text" },
                { name: "firmHeading", type: "text" },
                {
                  name: "links",
                  type: "array",
                  labels: { singular: "Link", plural: "Firm links" },
                  fields: linkFields,
                },
              ],
            },
            {
              name: "sidebar",
              type: "group",
              admin: { description: "The box beside the text on inner pages." },
              fields: [
                { name: "heading", type: "text" },
                { name: "buttonLabel", type: "text" },
              ],
            },
          ],
        },
        {
          label: "Lists",
          fields: [
            {
              name: "steps",
              type: "array",
              labels: { singular: "Step", plural: "How we work" },
              fields: [
                { name: "title", type: "text", required: true },
                { name: "body", type: "textarea", required: true },
              ],
            },
            {
              name: "faqs",
              type: "array",
              labels: {
                singular: "Question",
                plural: "Frequently asked questions",
              },
              fields: [
                { name: "question", type: "text", required: true },
                { name: "answer", type: "textarea", required: true },
              ],
            },
            {
              name: "documentsToBring",
              type: "array",
              labels: { singular: "Document", plural: "Documents to bring" },
              fields: [
                { name: "name", type: "text", required: true },
                { name: "detail", type: "textarea", required: true },
              ],
            },
          ],
        },
        {
          label: "Photos",
          fields: [
            { name: "processPhoto", type: "upload", relationTo: "media" },
            { name: "practicePhoto", type: "upload", relationTo: "media" },
            { name: "lauraPhoto", type: "upload", relationTo: "media" },
          ],
        },
        {
          label: "Service and state pages",
          description: "Headings shared by every service page and every state page. {state} is replaced with the state's name.",
          fields: [
            {
              name: "serviceTemplate",
              type: "group",
              label: "Service pages",
              fields: [
                { name: "includesHeading", type: "text" },
                { name: "closing", type: "richText" },
              ],
            },
            {
              name: "areaTemplate",
              type: "group",
              label: "State pages",
              fields: [
                { name: "titleTemplate", type: "text", label: "Heading" },
                { name: "filingHeading", type: "text" },
                { name: "offerHeading", type: "text" },
                { name: "beginHeading", type: "text" },
                { name: "readyHeading", type: "text" },
                {
                  name: "agencyIntro",
                  type: "text",
                  admin: {
                    description: "The state agency's name and link are added after this.",
                  },
                },
                { name: "closing", type: "richText" },
              ],
            },
          ],
        },
      ],
    },
  ],
};
