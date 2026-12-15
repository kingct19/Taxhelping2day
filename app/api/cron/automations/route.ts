import { runDueAutomations } from "@/lib/automation-run";
import { refreshSentInvoices } from "@/lib/integrations/invoicing";
import { getIntegrations } from "@/lib/integrations/repository";
import { reportError } from "@/lib/monitoring";
import { runNotificationSchedule } from "@/lib/notifications";

export const maxDuration = 300;

const steps: [string, () => Promise<unknown>][] = [
  ["automations", () => runDueAutomations({ revalidate: true })],
  ["invoices", () => refreshSentInvoices()],
  ["notifications", () => runNotificationSchedule()],
  ["cleanup", () => getIntegrations().pruneExpired(new Date())],
];

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const failed: Record<string, string> = {};
  for (const [name, run] of steps) {
    try {
      await run();
    } catch (error) {
      reportError(`Daily ${name} step failed`, error);
      failed[name] = error instanceof Error ? error.message : "Failed.";
    }
  }
  const ok = Object.keys(failed).length === 0;
  return Response.json(ok ? { ok } : { ok, failed }, { status: ok ? 200 : 500 });
}
