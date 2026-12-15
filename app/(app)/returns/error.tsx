"use client";

import { RouteError } from "@/components/route-error";

export default function ReturnsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} home={{ href: "/returns", label: "Back to returns" }} />;
}
