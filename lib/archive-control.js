import "server-only";
import { createClient } from "@supabase/supabase-js";
import { start } from "workflow/api";
import { runEdition } from "../workflows/edition.js";
export async function isReader(request) {
  const bearer = request.headers.get("authorization");
  if (!bearer?.startsWith("Bearer ")) return false;
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: { headers: { Authorization: bearer } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { data, error } = await client
    .from("archive_readers")
    .select("email")
    .limit(1);
  return !error && data?.length === 1;
}
export const today = () =>
  new Date(Date.now() + 21600000).toISOString().slice(0, 10);
export async function launch(day) {
  const parsed = Date.parse(day);
  if (
    typeof day !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(parsed) ||
    new Date(parsed).toISOString().slice(0, 10) !== day ||
    day > today()
  )
    return Response.json({ message: "তারিখটি সঠিক নয়।" }, { status: 400 });
  const stage = day === today() ? "partial" : "full";
  try {
    const run = await start(
      runEdition,
      [day, stage, new Date().toISOString()],
      { hook: { token: "dinchitra-" + day + "-" + stage, minRetention: "5m" } },
    );
    return Response.json({ runId: run.runId }, { status: 202 });
  } catch (error) {
    if (error.conflictingRunId)
      return Response.json({ runId: error.conflictingRunId }, { status: 202 });
    console.error(
      "Archive launch failed",
      error.name,
      error.message?.slice(0, 250),
    );
    return Response.json(
      { message: "রান শুরু হয়নি। আবার চেষ্টা করুন।" },
      { status: 503 },
    );
  }
}
