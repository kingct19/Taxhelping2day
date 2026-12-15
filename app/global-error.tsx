"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "4rem 1.5rem", display: "flex", justifyContent: "center" }}>
        <main style={{ maxWidth: "28rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h1 style={{ fontSize: "1.75rem", margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#555", margin: 0 }}>
            TaxHelping2Day did not load. Try again, and if it keeps happening, call or email the firm.
          </p>
          {error.digest ? <p style={{ color: "#777", fontSize: "0.75rem", margin: 0 }}>Reference {error.digest}</p> : null}
          <button type="button" onClick={reset} style={{ width: "fit-content", padding: "0.5rem 1rem", cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
