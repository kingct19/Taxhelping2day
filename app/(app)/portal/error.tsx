"use client";

import { RouteError } from "@/components/route-error";

export default function PortalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} home={{ href: "/portal", label: "Back to your portal" }} />;
}
