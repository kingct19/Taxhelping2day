import * as Sentry from "@sentry/nextjs";
import { assertProductionEnv } from "@/lib/env";
import { privateDataCollection } from "@/lib/monitoring";

export function register() {
  assertProductionEnv();
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    dataCollection: privateDataCollection,
    tracesSampleRate: 0,
  });
}

export const onRequestError = Sentry.captureRequestError;
