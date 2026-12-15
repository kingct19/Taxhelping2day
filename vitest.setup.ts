import { cleanup } from "@testing-library/react";
import React from "react";
import { afterEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { navState } from "@/test/nav";

const omit = vi.hoisted(() => (props: Record<string, unknown>, keys: string[]) => {
  const next = { ...props };
  for (const key of keys) delete next[key];
  return next;
});

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ children, href, ...props }: { children?: React.ReactNode; href: string } & Record<string, unknown>) =>
    React.createElement("a", { ...omit(props, ["scroll", "prefetch"]), href }, children),
}));

vi.mock("next/font/google", () => {
  const font = () => ({ className: "font-script", style: { fontFamily: "cursive" } });
  return { Great_Vibes: font, Playfair_Display: font, Source_Sans_3: font };
});

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => React.createElement("img", omit(props, ["priority", "unoptimized"])),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: navState.refresh,
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => navState.pathname,
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));

vi.mock("motion/react", () => {
  function passthrough({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) {
    return React.createElement("div", omit(props, ["initial", "animate", "exit", "transition"]), children);
  }
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
    motion: new Proxy({}, { get: () => passthrough }),
    useReducedMotion: () => true,
  };
});

vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }),
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@clerk/nextjs", () => ({
  SignOutButton: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/lib/actions", () => ({
  postMessage: vi.fn(async () => undefined),
  uploadDocument: vi.fn(async () => undefined),
  uploadDocumentForm: vi.fn(async () => ({ error: null })),
  signDocumentForm: vi.fn(async () => ({ error: null })),
  respondToRequest: vi.fn(async () => ({ error: null })),
  saveServiceEngagementForm: vi.fn(async () => ({ error: null })),
  resendInvite: vi.fn(async () => ({ error: null })),
  inviteClient: vi.fn(async () => ({ error: null })),
  advanceRequest: vi.fn(async () => undefined),
  signDocument: vi.fn(async () => undefined),
  attestEfile: vi.fn(async () => undefined),
  recordManualEfile: vi.fn(async () => undefined),
  requestSignatures: vi.fn(async () => undefined),
  reviseReturn: vi.fn(async () => undefined),
  markPortalMessagesSeen: vi.fn(async () => ({ ok: true })),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  navState.pathname = "/portal";
  vi.clearAllMocks();
});
