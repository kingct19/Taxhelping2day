import { afterEach, describe, expect, it, vi } from "vitest";
import { envProblems, trustedOrigin } from "@/lib/env";

const complete = {
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-role",
  APP_ENCRYPTION_KEY: "a-long-random-encryption-key-value",
  CRON_SECRET: "a-long-cron-secret",
  STAFF_EMAILS: "preparer@example.com",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_x",
  CLERK_SECRET_KEY: "sk_live_x",
  EMAIL_FROM: "TaxHelping2Day <hello@taxhelping2day.com>",
};

describe("production settings", () => {
  it("accepts a complete production setup", () => {
    expect(envProblems(complete)).toEqual([]);
  });

  it("names each missing or unsafe setting", () => {
    const problems = envProblems({ ...complete, CRON_SECRET: undefined, STAFF_EMAILS: " ", EMAIL_FROM: "TaxHelping2Day <onboarding@resend.dev>" });
    expect(problems.some((problem) => problem.startsWith("CRON_SECRET"))).toBe(true);
    expect(problems.some((problem) => problem.startsWith("STAFF_EMAILS"))).toBe(true);
    expect(problems.some((problem) => problem.startsWith("EMAIL_FROM"))).toBe(true);
  });

  it("requires an explicit QuickBooks environment once QuickBooks is configured", () => {
    expect(envProblems({ ...complete, INTUIT_CLIENT_ID: "abc" })).toEqual([expect.stringMatching(/^INTUIT_ENVIRONMENT/)]);
    expect(envProblems({ ...complete, INTUIT_CLIENT_ID: "abc", INTUIT_ENVIRONMENT: "production" })).toEqual([]);
  });

  it("refuses a Stripe test key unless it is allowed on purpose", () => {
    expect(envProblems({ ...complete, STRIPE_SECRET_KEY: "sk_test_123" })).toEqual([expect.stringMatching(/^STRIPE_SECRET_KEY/)]);
    expect(envProblems({ ...complete, STRIPE_SECRET_KEY: "sk_test_123", STRIPE_ALLOW_TEST_KEYS: "1" })).toEqual([]);
    expect(envProblems({ ...complete, STRIPE_SECRET_KEY: "sk_live_123" })).toEqual([]);
  });

  it("reports integration problems alongside missing core settings", () => {
    const problems = envProblems({ ...complete, CRON_SECRET: undefined, STRIPE_SECRET_KEY: "sk_test_123" });
    expect(problems.some((problem) => problem.startsWith("CRON_SECRET"))).toBe(true);
    expect(problems.some((problem) => problem.startsWith("STRIPE_SECRET_KEY"))).toBe(true);
  });

  it("refuses a plain-http database URL", () => {
    expect(envProblems({ ...complete, SUPABASE_URL: "http://abc.supabase.co" })[0]).toMatch(/^SUPABASE_URL/);
  });
});

describe("trustedOrigin", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses the firm's site in production, whatever the request host", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(trustedOrigin("https://evil.example")).toBe("https://taxhelping2day.com");
  });

  it("uses the request origin on previews and locally", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(trustedOrigin("https://preview.vercel.app")).toBe("https://preview.vercel.app");
  });
});
