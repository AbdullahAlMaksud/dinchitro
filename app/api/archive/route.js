import { getRun } from "workflow/api";
import { isReader, launch } from "../../../lib/archive-control.js";
export const dynamic = "force-dynamic";
export async function POST(request) {
  if (!(await isReader(request)))
    return Response.json(
      { message: "আমন্ত্রিত অ্যাকাউন্ট দিয়ে প্রবেশ করুন।" },
      { status: 403 },
    );
  const body = await request.json().catch(() => null);
  return launch(body?.day);
}
export async function GET(request) {
  if (!(await isReader(request))) return new Response(null, { status: 403 });
  const id = new URL(request.url).searchParams.get("run");
  if (!id || !/^wrun_[a-z0-9_-]{10,100}$/i.test(id))
    return new Response(null, { status: 400 });
  try {
    const run = getRun(id);
    const status = await run.status;
    return Response.json(
      {
        status,
        ...(status === "completed" ? { result: await run.returnValue } : {}),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { message: "রানের অবস্থা পড়া যায়নি।" },
      { status: 404 },
    );
  }
}
