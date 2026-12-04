import { timingSafeEqual } from "node:crypto";
import { launch, today } from "../../../../lib/archive-control.js";
export const dynamic = "force-dynamic";
export async function GET(req, { params }) {
  const slot = (await params).slot;
  const secret = process.env.CRON_SECRET;
  const incoming = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + secret);
  if (
    !secret ||
    incoming.length !== expected.length ||
    !timingSafeEqual(incoming, expected)
  )
    return new Response(null, { status: 401 });
  if (!["morning", "afternoon", "evening", "final"].includes(slot))
    return new Response(null, { status: 404 });
  const day =
    slot === "final"
      ? new Date(Date.parse(today()) - 86400000).toISOString().slice(0, 10)
      : today();
  return launch(day);
}
