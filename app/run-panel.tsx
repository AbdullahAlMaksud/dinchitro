"use client";
import { useEffect, useState } from "react";
type Props = { day: string; token: string; done: () => void };
export default function RunPanel({ day, token, done }: Props) {
  const storage = "dinchitra:run:" + day;
  const [run, setRun] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setRun(localStorage.getItem(storage) || "");
  }, [storage]);
  useEffect(() => {
    if (!run) return;
    let active = true;
    let checks = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const res = await fetch("/api/archive?run=" + encodeURIComponent(run), {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
        });
        if (!active) return;
        if (!res.ok) {
          if (res.status === 403 || res.status === 404) {
            localStorage.removeItem(storage);
            setRun("");
            setMessage("রানটি পড়া যায়নি। সাইন-ইন ও অনুমতি পরীক্ষা করুন।");
            return;
          }
          throw Error();
        }
        const data = await res.json();
        if (!active) return;
        if (
          ["completed", "failed", "cancelled", "canceled"].includes(data.status)
        ) {
          localStorage.removeItem(storage);
          setRun("");
          setMessage(
            data.status === "completed"
              ? "রান শেষ হয়েছে। দিনের লগ হালনাগাদ করা হয়েছে।"
              : "রান শেষ হয়নি। আবার চেষ্টা করুন।",
          );
          if (data.status === "completed") done();
          return;
        }
        if (++checks % 5 === 0) done();
        setMessage(
          data.status === "pending"
            ? "রান অপেক্ষায় আছে।"
            : "সংগ্রহ ও AI যাচাই চলছে।",
        );
      } catch {
        if (active)
          setMessage("সংযোগের অপেক্ষায়। রানের অবস্থা আবার পরীক্ষা করা হবে।");
      }
      if (active) timer = setTimeout(poll, 6000);
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [run, storage, token, done]);
  async function launch() {
    setBusy(true);
    setMessage("রান শুরু হচ্ছে…");
    try {
      const res = await fetch("/api/archive", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ day }),
      });
      const data = await res.json();
      if (!res.ok || !data.runId) throw Error(data.message || "রান শুরু হয়নি।");
      localStorage.setItem(storage, data.runId);
      setRun(data.runId);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "রান শুরু হয়নি।");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="manual-run">
      <button onClick={launch} disabled={busy || !!run}>
        AI দিয়ে দিনের লগ তৈরি করুন
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
