"use client";

import { RouteError } from "@/components/route-error";

export default function TasksError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} home={{ href: "/tasks", label: "Back to tasks" }} />;
}
