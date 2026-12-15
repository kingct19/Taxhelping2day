import { withPayload } from "@payloadcms/next/withPayload";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

function clerkFrontendApi(): string | null {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
  const encoded = key.split("_")[2];
  if (!encoded) return null;
  const host = Buffer.from(encoded, "base64").toString("utf8").replace(/\$$/, "");
  return /^[a-z0-9.-]+$/i.test(host) ? `https://${host}` : null;
}

function supabaseOrigin(): string | null {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

function cmsUploadOrigin(): string | null {
  try {
    return process.env.CMS_S3_ENDPOINT ? new URL(process.env.CMS_S3_ENDPOINT).origin : null;
  } catch {
    return null;
  }
}

function contentSecurityPolicy(): string {
  const dev = process.env.NODE_ENV !== "production";
  const clerk = clerkFrontendApi();
  const supabase = supabaseOrigin();
  const cmsUploads = cmsUploadOrigin();
  const sources = (...values: Array<string | null | false>) => values.filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    `script-src ${sources("'self'", "'unsafe-inline'", dev && "'unsafe-eval'", clerk, "https://challenges.cloudflare.com", "https://cdn.docuseal.com", "https://js.stripe.com")}`,
    `connect-src ${sources("'self'", dev && "ws:", clerk, "https://clerk-telemetry.com", "https://docuseal.com", "https://*.docuseal.com", supabase, cmsUploads, "https://*.ingest.sentry.io", "https://*.ingest.us.sentry.io")}`,
    `img-src ${sources("'self'", "data:", "blob:", "https://img.clerk.com", "https://docuseal.com", "https://*.docuseal.com", supabase)}`,
    "style-src 'self' 'unsafe-inline' https://cdn.docuseal.com",
    "font-src 'self' data: https://cdn.docuseal.com",
    "frame-src 'self' https://challenges.cloudflare.com https://docuseal.com https://*.docuseal.com https://js.stripe.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(self)" },
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "docuseal.com" },
      { protocol: "https", hostname: "*.docuseal.com" },
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
    ],
  },
  serverExternalPackages: ["unpdf"],
  outputFileTracingIncludes: {
    "/**": ["./assets/forms/**/*"],
    "/library/**": ["./lib/authorities/orders.json", "./lib/authorities/state-decisions/**/*.json"],
  },
  experimental: { serverActions: { bodySizeLimit: "16mb" }, globalNotFound: true },
  agentRules: false,
  turbopack: {
    root: process.cwd(),
  },
  async redirects() {
    if (process.env.NODE_ENV !== "production") return [];
    return [
      { source: "/assistant/:path*", destination: "/dashboard", permanent: false },
      { source: "/reports/:path*", destination: "/dashboard", permanent: false },
      { source: "/returns/samples", destination: "/returns", permanent: false },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withSentryConfig(withPayload(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
