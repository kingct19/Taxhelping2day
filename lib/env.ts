import { z } from "zod";
import { siteUrl } from "@/lib/firm";

const filled = z.string().trim().min(1, "is required");

const productionEnv = z.object({
  SUPABASE_URL: z.url({ protocol: /^https$/, error: "must be the https Supabase project URL" }),
  SUPABASE_SERVICE_ROLE_KEY: filled,
  APP_ENCRYPTION_KEY: z.string().min(16, "must be at least 16 characters"),
  CRON_SECRET: z.string().min(16, "must be at least 16 characters"),
  STAFF_EMAILS: filled,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: filled,
  CLERK_SECRET_KEY: filled,
  EMAIL_FROM: filled.refine((value) => !/@resend\.dev>?$/i.test(value), "must use the firm's verified sending domain, not resend.dev"),
});

function integrationProblems(env: Record<string, string | undefined>): string[] {
  const problems: string[] = [];
  if (env.INTUIT_CLIENT_ID && env.INTUIT_ENVIRONMENT !== "sandbox" && env.INTUIT_ENVIRONMENT !== "production") {
    problems.push("INTUIT_ENVIRONMENT must be set to sandbox or production when QuickBooks is configured");
  }
  if (env.STRIPE_SECRET_KEY?.startsWith("sk_test_") && env.STRIPE_ALLOW_TEST_KEYS !== "1") {
    problems.push("STRIPE_SECRET_KEY is a test key. Use the live key, or set STRIPE_ALLOW_TEST_KEYS=1 on purpose");
  }
  return problems;
}

export function envProblems(env: Record<string, string | undefined>): string[] {
  const result = productionEnv.safeParse(env);
  const base = result.success ? [] : result.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`);
  return [...base, ...integrationProblems(env)];
}

export function isProductionDeploy() {
  return process.env.VERCEL_ENV ? process.env.VERCEL_ENV === "production" : process.env.NODE_ENV === "production";
}

export function trustedOrigin(requestOrigin: string): string {
  return isProductionDeploy() ? siteUrl : requestOrigin;
}

export function assertProductionEnv() {
  if (!isProductionDeploy()) return;
  const problems = envProblems(process.env);
  if (problems.length > 0) {
    throw new Error(`Production settings are incomplete:\n- ${problems.join("\n- ")}`);
  }
}
