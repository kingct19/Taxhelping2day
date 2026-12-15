import type { Metadata } from "next";
import "./(app)/globals.css";
import NotFound from "./(app)/not-found";

export const metadata: Metadata = {
  title: "Page not found | TaxHelping2Day",
};

export default function GlobalNotFound() {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full font-sans antialiased">
        <NotFound />
      </body>
    </html>
  );
}
