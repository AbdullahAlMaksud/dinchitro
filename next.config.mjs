import { withWorkflow } from "workflow/next";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
// These variables are inlined into public client bundles by Next.js.
const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (publicUrl || publicKey) {
  let role;
  try {
    role = JSON.parse(
      Buffer.from((publicKey || "").split(".")[1], "base64url").toString(),
    ).role;
  } catch {}
  if (
    !publicUrl ||
    !/^https:\/\/[a-z0-9.-]+\/?$/i.test(publicUrl) ||
    !(publicKey?.startsWith("sb_publishable_") || role === "anon")
  )
    throw new Error(
      "Configure the public HTTPS Supabase project URL and its publishable or anon key.",
    );
}
export default withWorkflow({
  turbopack: { root },
  outputFileTracingRoot: root,
});
