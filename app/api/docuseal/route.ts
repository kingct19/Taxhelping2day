import { timingSafeEqual } from "node:crypto";
import { syncSubmission } from "@/lib/docuseal";
import { reportError } from "@/lib/monitoring";

export const maxDuration = 60;

export async function POST(req: Request) {
  const actual = Buffer.from(req.headers.get("x-portal-secret") ?? "");
  const expected = Buffer.from(process.env.DOCUSEAL_WEBHOOK_SECRET ?? "");
  if (!expected.length || actual.length !== expected.length || !timingSafeEqual(expected, actual)) return new Response(null,{status:401});
  let event: { event_type?: unknown; data?: { id?: unknown; submission_id?: unknown; submission?: { id?: unknown } } };
  try {
    event = await req.json();
  } catch {
    return new Response("Invalid JSON.", { status: 400 });
  }
  const id = event.data?.submission_id ?? event.data?.submission?.id ??
    (String(event.event_type).startsWith("submission.") ? event.data?.id : null);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return new Response(null,{status:204});
  try {
    await syncSubmission(id);
  } catch (error) {
    reportError("DocuSeal webhook failed", error);
    return new Response("Could not process the event.", { status: 500 });
  }
  return new Response(null,{status:204});
}
