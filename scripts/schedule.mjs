import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
const formatDay = (d) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
const ago = (days) => formatDay(new Date(Date.now() - days * 86400000));
function run(day, stage) {
  const result = spawnSync(process.execPath, ["scripts/run.mjs"], {
    stdio: "inherit",
    env: { ...process.env, ARCHIVE_DAY: day, ARCHIVE_STAGE: stage },
  });
  if (result.status !== 0) process.exitCode = 1;
}
const stage = process.env.ARCHIVE_STAGE || "partial";
if (process.env.ARCHIVE_DAY) {
  run(process.env.ARCHIVE_DAY, stage);
} else {
  const primary = ago(stage === "full" ? 1 : 0);
  run(primary, stage);
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
  const { data, error } = await db
    .from("daily_logs")
    .select("day,snapshot")
    .gte("day", ago(2))
    .lte("day", ago(1));
  if (error) throw Error("Missed-day check failed: " + error.code);
  const rows = new Map(data.map((r) => [r.day, r.snapshot]));
  // Recorded editions establish the pilot start. Avoid inventing pre-launch history.
  const { data: first, error: firstError } = await db
    .from("daily_logs")
    .select("day")
    .order("day")
    .limit(1);
  if (firstError) throw Error("Pilot start lookup failed");
  for (const day of [ago(1), ago(2)]) {
    if (day === primary || !first?.length || day < first[0].day) continue;
    const old = rows.get(day);
    if (
      !old ||
      old.stage !== "full" ||
      old.weather?.some(
        (w) => w.min === null || w.max === null || w.rain === null,
      )
    ) {
      run(day, "full");
      break;
    }
  }
}
