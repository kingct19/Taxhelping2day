"use client";

import { RouteError } from "@/components/route-error";

export default function SmartdocsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} home={{ href: "/smartdocs", label: "Back to smartdocs" }} />;
}
