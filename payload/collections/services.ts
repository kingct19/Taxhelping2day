import type { CollectionConfig } from "payload";
import { draftVersions, previewUrl } from "../preview";
import { revalidateAfterChange, revalidateAfterDelete } from "../revalidate";

export const Services: CollectionConfig = {
  slug: "services",
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "slug", "order", "_status"],
    description: "Each service has its own page under /services.",
    livePreview: {
      url: ({ data }) => previewUrl(`/services/${data?.slug ?? ""}`),
    },
  },
  defaultSort: "order",
  versions: draftVersions,
  hooks: {
    afterChange: [revalidateAfterChange],
    afterDelete: [revalidateAfterDelete],
  },
  fields: [
    { name: "title", type: "text", required: true },
    {
      name: "slug",
      type: "text",
      required: true,
      unique: true,
      index: true,
      admin: {
        position: "sidebar",
        description: "The page address, such as tax-preparation. Changing it breaks old links.",
      },
    },
    {
      name: "order",
      type: "number",
      defaultValue: 0,
      admin: {
        position: "sidebar",
        description: "Lower numbers are listed first.",
      },
    },
    { name: "image", type: "upload", relationTo: "media" },
    {
      name: "summary",
      type: "textarea",
      required: true,
      admin: { description: "One sentence for the service cards and menus." },
    },
    {
      name: "lede",
      type: "textarea",
      required: true,
      admin: { description: "The opening paragraph on the service page." },
    },
    {
      name: "sections",
      type: "array",
      fields: [
        { name: "heading", type: "text", required: true },
        {
          name: "paragraphs",
          type: "array",
          fields: [{ name: "text", type: "textarea", required: true }],
        },
      ],
    },
    {
      name: "includes",
      type: "array",
      labels: { singular: "Included item", plural: "What is included" },
      fields: [
        { name: "title", type: "text", required: true },
        { name: "body", type: "textarea", required: true },
      ],
    },
  ],
};
