"use client";

import { ConfirmButton } from "@/components/confirm-button";
import { disconnectIntegration } from "@/lib/integration-actions";

const effects: Record<string, string> = {
  quickbooks: "New invoices stop syncing to QuickBooks and clients cannot pay QuickBooks invoices from the portal.",
  stripe: "Clients cannot pay invoices by card until Stripe is connected again.",
  monday: "Returns stop syncing to your Monday board.",
  google: "Files stop copying to Google Drive and nightly backups stop.",
  resend: "Emails fall back to the default sender until Resend is connected again.",
};

export function DisconnectButton({ provider, name, className }: { provider: string; name: string; className: string }) {
  return (
    <ConfirmButton
      trigger={<button type="button" className={className} />}
      title={`Disconnect ${name}?`}
      description={`${effects[provider] ?? ""} You can connect it again later.`.trim()}
      confirmLabel="Disconnect"
      pendingLabel="Disconnecting…"
      onConfirm={async () => {
        const data = new FormData();
        data.set("provider", provider);
        await disconnectIntegration(data);
      }}
    >
      Disconnect
    </ConfirmButton>
  );
}
