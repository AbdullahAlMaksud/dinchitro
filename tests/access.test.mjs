import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("Google allowlist, live revocation, signup hook and private write policy", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(
      `create role anon;create role authenticated;create role service_role bypassrls;create role supabase_auth_admin;create schema auth;grant usage on schema auth to authenticated;create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;`,
    );
    await db.exec(
      await readFile(
        new URL("../supabase/schema.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      "insert into public.archive_readers values ('reader@example.org');insert into public.daily_logs(day,snapshot) values ('2026-12-03','{}')",
    );
    for (const [email, provider, canRead] of [
      ["reader@example.org", "google", true],
      ["other@example.org", "google", false],
      ["reader@example.org", "email", false],
    ]) {
      await db.exec("reset role");
      const claims = { email, app_metadata: { provider } };
      const hook = await db.query(
        "select public.restrict_archive_signup($1::jsonb) as result",
        [JSON.stringify({ user: claims })],
      );
      assert.equal(!hook.rows[0].result.error, canRead);
      await db.query("select set_config('request.jwt.claims',$1,false)", [
        JSON.stringify(claims),
      ]);
      await db.exec("set role authenticated");
      assert.equal(
        (await db.query("select email from public.archive_readers")).rows.length,
        canRead ? 1 : 0,
      );
      assert.equal(
        (await db.query("select day from public.daily_logs")).rows.length,
        canRead ? 1 : 0,
      );
      await assert.rejects(db.exec("delete from public.daily_logs"));
    }
    await db.exec("reset role;delete from public.archive_readers");
    await db.query("select set_config('request.jwt.claims',$1,false)", [
      JSON.stringify({
        email: "reader@example.org",
        app_metadata: { provider: "google" },
      }),
    ]);
    await db.exec("set role authenticated");
    assert.equal(
      (await db.query("select day from public.daily_logs")).rows.length,
      0,
    );
    await db.exec("reset role;set role anon");
    await assert.rejects(db.query("select email from public.archive_readers"));
    await assert.rejects(db.query("select day from public.daily_logs"));
  } finally {
    await db.close();
  }
});
