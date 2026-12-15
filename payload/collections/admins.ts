import type { CollectionBeforeChangeHook, CollectionConfig } from "payload";
import { adminRoles } from "../access";

const firstAdminIsOwner: CollectionBeforeChangeHook = async ({ data, operation, req }) => {
  if (operation !== "create") return data;
  const { totalDocs } = await req.payload.count({ collection: "admins", req });
  return totalDocs === 0 ? { ...data, role: "owner" } : data;
};

export const Admins: CollectionConfig = {
  slug: "admins",
  labels: { singular: "Website editor", plural: "Website editors" },
  auth: true,
  admin: {
    useAsTitle: "email",
    defaultColumns: ["name", "email", "role"],
    description: "People who can edit the public website. This login is separate from the client portal.",
  },
  hooks: { beforeChange: [firstAdminIsOwner] },
  fields: [
    { name: "name", type: "text" },
    {
      name: "role",
      type: "select",
      required: true,
      defaultValue: "editor",
      saveToJWT: true,
      options: adminRoles.map((role) => ({
        label: role === "owner" ? "Owner" : "Editor",
        value: role,
      })),
      admin: {
        description: "Editors change website content. Owners also manage who can sign in here.",
      },
    },
  ],
};
