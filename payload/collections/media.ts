import type { CollectionConfig } from "payload";
import { revalidateAfterChange, revalidateAfterDelete } from "../revalidate";

export const Media: CollectionConfig = {
  slug: "media",
  labels: { singular: "Photo", plural: "Photos" },
  admin: { description: "Photos used on the public website." },
  upload: {
    mimeTypes: ["image/*"],
    focalPoint: true,
    imageSizes: [
      { name: "card", width: 800 },
      { name: "hero", width: 1600 },
    ],
    adminThumbnail: "card",
  },
  hooks: {
    afterChange: [revalidateAfterChange],
    afterDelete: [revalidateAfterDelete],
  },
  fields: [
    {
      name: "alt",
      type: "text",
      required: true,
      admin: {
        description: "Describe the photo for people who use a screen reader.",
      },
    },
    {
      name: "credit",
      type: "text",
      admin: { description: "Photographer, if the photo needs a credit." },
    },
  ],
};
