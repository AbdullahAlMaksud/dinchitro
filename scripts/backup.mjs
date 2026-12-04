import { readFile, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
const [action, path] = process.argv.slice(2);
if (!path || !["export", "restore"].includes(action))
  throw Error("Usage: npm run backup -- export|restore private-file.json");
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);
if (action === "export") {
  const rows = [];
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await db
      .from("daily_logs")
      .select("*")
      .order("day")
      .range(offset, offset + 249);
    if (error) throw Error(error.code);
    rows.push(...data);
    if (data.length < 250) break;
  }
  await writeFile(path, JSON.stringify({ version: 1, rows }), {
    flag: "wx",
    mode: 0o600,
  });
  console.log("Exported " + rows.length + " archive dates");
} else {
  const dump = JSON.parse(await readFile(path, "utf8"));
  if (
    dump.version !== 1 ||
    !Array.isArray(dump.rows) ||
    !dump.rows.every(
      (r) => r.day === r.snapshot?.day && Number.isInteger(r.revision),
    )
  )
    throw Error("Invalid backup");
  // Existing days win. This makes restoration safe to resume without overwriting corrections.
  for (let i = 0; i < dump.rows.length; i += 100) {
    const { error } = await db
      .from("daily_logs")
      .upsert(dump.rows.slice(i, i + 100), {
        onConflict: "day",
        ignoreDuplicates: true,
      });
    if (error) throw Error(error.code);
  }
  console.log("Restore completed");
}
