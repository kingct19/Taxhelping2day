import { runDueAutomations } from "@/lib/automation-run";
import { refreshSentInvoices } from "@/lib/integrations/sync";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  await runDueAutomations({ revalidate: true });
  await refreshSentInvoices();
  return Response.json({ ok: true });
}
