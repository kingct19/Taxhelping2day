import { alertBackup, backupSlot, runBackup } from "@/lib/integrations/backup";

export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const slot = backupSlot(new URL(request.url).searchParams.get("slot"));
  if (!slot) return Response.json({ ok: false, error: "Choose a night or noon backup." }, { status: 400 });
  try {
    const result = await runBackup(new Date(), slot);
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The backup failed.";
    await alertBackup(`The backup failed: ${message}`);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
