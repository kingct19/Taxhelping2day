import path from "node:path";
import { fileURLToPath } from "node:url";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { visualEditingPlugin } from "@focus-reactive/payload-plugin-visual-editing";
import { postgresAdapter } from "@payloadcms/db-postgres";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { s3Storage } from "@payloadcms/storage-s3";
import { buildConfig } from "payload";
import sharp from "sharp";
import { accessPolicy, isEditor } from "./payload/access";
import { cmsMediaBucket, cmsMediaPublicUrl, cmsStorageConfigured } from "./lib/cms-env";
import { Admins } from "./payload/collections/admins";
import { Media } from "./payload/collections/media";
import { ServiceAreas } from "./payload/collections/service-areas";
import { Services } from "./payload/collections/services";
import { HomePage } from "./payload/globals/home-page";
import { pageGlobals } from "./payload/globals/page-globals";
import { SiteSettings } from "./payload/globals/site-settings";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    routes: { api: "/cms-api" },
    admin: {
      user: Admins.slug,
      importMap: { baseDir: dirname },
      meta: { titleSuffix: " | TaxHelping2Day website" },
      livePreview: {
        breakpoints: [
          { name: "mobile", label: "Phone", width: 390, height: 844 },
          { name: "tablet", label: "Tablet", width: 820, height: 1180 },
          { name: "desktop", label: "Desktop", width: 1440, height: 900 },
        ],
      },
    },
    collections: [Services, ServiceAreas, Media, Admins],
    globals: [HomePage, ...pageGlobals, SiteSettings],
    editor: lexicalEditor(),
    secret: process.env.PAYLOAD_SECRET || "",
    typescript: { outputFile: path.resolve(dirname, "payload-types.ts") },
    db: postgresAdapter({
      pool: { connectionString: process.env.DATABASE_URL },
      schemaName: "payload",
      push: false,
      migrationDir: path.resolve(dirname, "payload/migrations"),
    }),
    sharp,
    plugins: [
      visualEditingPlugin({
        access: accessPolicy.plugins["visual-editing"],
        instantPreview: true,
        inlineEditing: true,
      }),
      s3Storage({
        enabled: cmsStorageConfigured(),
        alwaysInsertFields: true,
        collections: {
          media: {
            disablePayloadAccessControl: true,
            generateFileURL: ({ filename, prefix }) => cmsMediaPublicUrl(prefix ? `${prefix}/${filename}` : filename),
          },
        },
        bucket: cmsMediaBucket(),
        clientUploads: { access: isEditor },
        config: {
          endpoint: process.env.CMS_S3_ENDPOINT,
          region: process.env.CMS_S3_REGION || "us-east-1",
          forcePathStyle: true,
          credentials: {
            accessKeyId: process.env.CMS_S3_ACCESS_KEY_ID || "",
            secretAccessKey: process.env.CMS_S3_SECRET_ACCESS_KEY || "",
          },
        },
      }),
    ],
  }),
);
