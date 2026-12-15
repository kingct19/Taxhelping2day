import { anyone, defineAccessPolicy, filter, gate, nobody, or, type AccessPolicy } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { pagePaths, type PageKey } from "../lib/site-pages";
import type { Config } from "../payload-types";

export const adminRoles = ["owner", "editor"] as const;
export type AdminRole = (typeof adminRoles)[number];

function roleOf(req: PayloadRequest): AdminRole | null {
  return req.user?.collection === "admins" ? req.user.role : null;
}

export const isOwner = gate(({ req }) => roleOf(req) === "owner");
export const isEditor = gate(({ req }) => roleOf(req) !== null);

const ownAccount = filter(({ req }) => (req.user?.collection === "admins" ? { id: { equals: req.user.id } } : false));
const published = filter(() => ({ _status: { equals: "published" } }));

const draftedCollection = {
  read: or(isEditor, published),
  create: isEditor,
  update: isEditor,
  delete: isEditor,
  readVersions: isEditor,
};
const contentGlobal = {
  read: anyone,
  update: isEditor,
  readVersions: isEditor,
};

const pageGlobals = Object.fromEntries(Object.keys(pagePaths).map((key) => [key, contentGlobal])) as Record<PageKey, typeof contentGlobal>;

export const accessPolicy = defineAccessPolicy({
  collections: {
    services: draftedCollection,
    serviceAreas: draftedCollection,
    media: {
      read: anyone,
      create: isEditor,
      update: isEditor,
      delete: isEditor,
    },
    admins: {
      admin: isEditor,
      read: isEditor,
      create: isOwner,
      update: or(isOwner, ownAccount),
      delete: isOwner,
      unlock: isOwner,
      fields: { role: { create: isOwner, update: isOwner } },
    },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": {
      create: nobody,
      read: isOwner,
      update: nobody,
      delete: nobody,
    },
  },
  globals: {
    homePage: contentGlobal,
    siteSettings: contentGlobal,
    ...pageGlobals,
  },
  jobs: { run: nobody, queue: nobody, cancel: nobody },
  plugins: {
    "visual-editing": { preview: isEditor, editInline: isEditor },
  },
  allowedEndpoints: [
    {
      method: "post",
      path: "/storage-s3-generate-signed-url",
      reason: "Media uploads straight to storage; the S3 plugin signs a URL only for an owner or editor admin, for the media collection",
    },
  ],
}) satisfies AccessPolicy<Config>;
