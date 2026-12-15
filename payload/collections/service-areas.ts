import type { CollectionConfig } from "payload";
import { draftVersions, previewUrl } from "../preview";
import { revalidateAfterChange, revalidateAfterDelete } from "../revalidate";

export const ServiceAreas: CollectionConfig = {
  slug: "serviceAreas",
  labels: { singular: "Service area", plural: "Service areas" },
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "abbr", "order", "_status"],
    description: "Each state has its own page under /service-areas.",
    livePreview: {
      url: ({ data }) => previewUrl(`/service-areas/${data?.slug ?? ""}`),
    },
  },
  defaultSort: "order",
  versions: draftVersions,
  hooks: {
    afterChange: [revalidateAfterChange],
    afterDelete: [revalidateAfterDelete],
  },
  fields: [
    { name: "name", type: "text", required: true },
    {
      name: "slug",
      type: "text",
      required: true,
      unique: true,
      index: true,
      admin: { position: "sidebar" },
    },
    {
      name: "abbr",
      type: "text",
      required: true,
      maxLength: 2,
      admin: { position: "sidebar" },
    },
    {
      name: "home",
      type: "checkbox",
      defaultValue: false,
      admin: { position: "sidebar", description: "The firm's home state." },
    },
    {
      name: "order",
      type: "number",
      defaultValue: 0,
      admin: { position: "sidebar" },
    },
    { name: "image", type: "upload", relationTo: "media" },
    { name: "summary", type: "textarea", required: true },
    {
      name: "filing",
      type: "textarea",
      required: true,
      admin: { description: "What a return in this state usually includes." },
    },
    {
      name: "focus",
      type: "textarea",
      required: true,
      admin: { description: "What to tell us, or send, before we start." },
    },
    {
      name: "local",
      type: "textarea",
      required: true,
      admin: { description: "How clients in this state work with the firm." },
    },
    { name: "agencyName", type: "text", required: true },
    { name: "agencyUrl", type: "text", required: true },
  ],
};
