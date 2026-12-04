"use client";
import dynamic from "next/dynamic";
import { Calendar } from "./ui/calendar";
import RunPanel from "./run-panel";
import { assessment, impactRubric } from "../lib/impact-score.js";
import DayGraph from "./day-graph";
import ImpactChart from "./impact-chart";
import { weatherStops } from "../lib/weather-heat";
import SourcePanel from "./source-panel";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  bn,
  clock,
  colors,
  counts,
  dayTitle,
  dhakaDay,
  label,
  metricNames,
  noNewsColor,
  places,
  unit,
  type Boundaries,
  type Impact,
  type Log,
  type Metric,
  type Mode,
  type NewsEvent,
} from "../lib/atlas";
import { sampleLog } from "../lib/sample";
import { exportImage } from "../lib/export";
const MapView = dynamic(() => import("./map"), { ssr: false });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const client = url && key ? createClient(url, key) : null;
type Selection = {
  type:
    | "event"
    | "district"
    | "weather"
    | "article"
    | "publisher"
    | "division"
    | "impact"
    | "scope";
  id: string;
} | null;
const impacts = Object.keys(label) as Impact[];
function Icon({ name }: { name: "pin" | "share" | "sun" }) {
  const shapes = {
    pin: (
      <>
        <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    share: (
      <>
        <path d="M12 15V2m-5 5 5-5 5 5M4 13v7h16v-7" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {shapes[name]}
    </svg>
  );
}
function EventItem({ item }: { item: NewsEvent }) {
  return (
    <article className="event">
      <div className="event-head">
        <span style={{ color: colors[item.impact] }}>
          ● {label[item.impact]}
        </span>
        <b>
          {item.score === null ? "সংখ্যাগত স্কোর নেই" : bn(item.score) + " / ১০০"}
        </b>
      </div>
      <h3>{item.title}</h3>
      <p>{item.reason}</p>
      {item.tier && item.tier in impactRubric && (
        <small>স্কোরের ভিত্তি · {impactRubric[item.tier as keyof typeof impactRubric].label}</small>
      )}
      {item.sources.length > 0 && (
        <ul className="event-source-links" aria-label="মূল প্রতিবেদনের লিংক">
          {item.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} rel="noopener noreferrer" target="_blank">
                {s.publisher} · বিস্তারিত পড়ুন<span aria-hidden="true"> ↗</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
export default function Portal() {
  const [day, setDay] = useState(""),
    [mode, setMode] = useState<Mode>("news"),
    [metric, setMetric] = useState<Metric>("max"),
    [geo, setGeo] = useState<Boundaries | null>(null),
    [log, setLog] = useState<Log | null>(null),
    [session, setSession] = useState<Session | null>(null),
    [demo, setDemo] = useState(false),
    [access, setAccess] = useState<{
      id: string;
      status: "allowed" | "denied" | "error";
    } | null>(null),
    [ready, setReady] = useState(false),
    [status, setStatus] = useState(""),
    [mapError, setMapError] = useState(""),
    [choice, setChoice] = useState<Selection>(null),
    [refresh, setRefresh] = useState(0),
    [exporting, setExporting] = useState(false),
    [shareMsg, setShareMsg] = useState(""),
    [prepared, setPrepared] = useState<File | null>(null);
  const reloadDay = useCallback(() => setRefresh((x) => x + 1), []);
  const closeButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLElement | SVGElement | null>(null);
  const mapCard = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const requested =
      new URL(location.href).searchParams.get("day") ||
      sessionStorage.getItem("return-day");
    sessionStorage.removeItem("return-day");
    const today = dhakaDay();
    setDay(
      requested &&
        /^\d{4}-\d\d-\d\d$/.test(requested) &&
        Number.isFinite(Date.parse(requested)) &&
        new Date(requested).toISOString().slice(0, 10) === requested &&
        requested <= today
        ? requested
        : today,
    );
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(
      location.hostname,
    );
    setDemo(!client && local);
    if (!client) {
      setReady(true);
      return;
    }
    const { data } = client.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const accountId = session?.user.id;
  const permitted =
    !!accountId && access?.id === accountId && access.status === "allowed";
  useEffect(() => {
    let active = true;
    if (client && accountId) {
      client
        .from("archive_readers")
        .select("email")
        .limit(1)
        .then(({ data, error }) => {
          if (active)
            setAccess({
              id: accountId,
              status: error ? "error" : data?.length ? "allowed" : "denied",
            });
        });
    }
    return () => {
      active = false;
    };
  }, [accountId, refresh]);
  useEffect(() => {
    fetch("/districts.geojson")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setGeo)
      .catch(() => setMapError("মানচিত্র লোড হয়নি। পৃষ্ঠা পুনরায় খুলুন।"));
  }, []);
  useEffect(() => {
    const focus = () => setRefresh((x) => x + 1);
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, []);
  useEffect(() => {
    let active = true;
    setLog(null);
    setChoice(null);
    setStatus("");
    if (!day) return;
    if (demo) {
      setLog(sampleLog(day));
      return;
    }
    if (client && session && permitted) {
      setStatus("লোড হচ্ছে…");
      client
        .from("daily_logs")
        .select("snapshot")
        .eq("day", day)
        .maybeSingle()
        .then(({ data, error }) => {
          if (!active) return;
          setStatus(error ? "আর্কাইভ পড়া যায়নি। অনুমতি ও সংযোগ পরীক্ষা করুন।" : "");
          const snapshot: Log | undefined = data?.snapshot;
          setLog(snapshot ? { ...snapshot, events: snapshot.events.map((e) => ({
            ...e, ...assessment(e.tier),
          })) } : null);
        });
    }
    return () => {
      active = false;
    };
  }, [day, demo, session, permitted, refresh]);
  useEffect(() => {
    setPrepared(null);
    setShareMsg("");
  }, [mode, metric, log]);
  const closeDrawer = useCallback(() => {
    setChoice(null);
    trigger.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!choice) return;
    closeButton.current?.focus({ preventScroll: true });
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [choice, closeDrawer]);
  const choose = (type: NonNullable<Selection>["type"], id: string) => {
    if (!choice)
      trigger.current = document.activeElement as
        HTMLElement | SVGElement | null;
    setChoice({ type, id });
  };
  const showOnMap = (type: NonNullable<Selection>["type"], id: string) => {
    setMode("news");
    choose(type, id);
    mapCard.current?.scrollIntoView({ block: "start", behavior: "instant" });
  };
  const login = async () => {
    if (day) sessionStorage.setItem("return-day", day);
    const result = await client?.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (result?.error) setStatus(result.error.message);
  };
  async function share() {
    if (!log || !geo) return;
    setExporting(true);
    try {
      const file =
        prepared ?? (await exportImage(geo, log, mode, metric, demo));
      setPrepared(file);
      if (prepared && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        setShareMsg("ছবি শেয়ার হয়েছে।");
      } else {
        const href = URL.createObjectURL(file);
        const a = document.createElement("a");
        a.href = href;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 10000);
        setShareMsg(
          navigator.canShare?.({ files: [file] })
            ? "PNG তৈরি হয়েছে। সরাসরি শেয়ার করতে আবার চাপুন।"
            : "PNG ডাউনলোড হয়েছে।",
        );
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setShareMsg("ছবি তৈরি বা শেয়ার করা যায়নি।");
    } finally {
      setExporting(false);
    }
  }
  const calendar = (
    <div className="calendar-block">
      <h2>আর্কাইভের তারিখ</h2>
      {day && (
        <Calendar
          day={day}
          onSelect={(value) => {
            setDay(value);
            const path = new URL(location.href);
            path.searchParams.set("day", value);
            history.replaceState(null, "", path);
          }}
        />
      )}
    </div>
  );
  const gate = !ready || (!demo && !permitted);
  const events = log?.events ?? [],
    stats = counts(events);
  const district =
    choice?.type === "district"
      ? geo?.features.find((f) => f.properties.id === choice.id)?.properties
      : null;
  const allArticles = log?.articleLinks ?? [];
  const originals = allArticles.filter((a) =>
    choice?.type === "article"
      ? a.url === choice.id
      : choice?.type === "publisher"
        ? a.publisher === choice.id
        : false,
  );
  const selected = events.filter((e) => {
    if (!choice) return true;
    switch (choice.type) {
      case "event":
        return e.id === choice.id;
      case "district":
        return e.district === choice.id;
      case "division":
        return (
          !e.national &&
          geo?.features.some(
            (f) =>
              f.properties.id === e.district &&
              f.properties.division.toLowerCase() === choice.id,
          )
        );
      case "impact":
        return e.impact === choice.id;
      case "scope":
        return choice.id !== "national" || e.national;
      case "publisher":
        return e.sources.some((s) => s.publisher === choice.id);
      case "article":
        return e.sources.some((s) => s.url === choice.id);
      default:
        return false;
    }
  });
  const weather = (log?.weather ?? []).filter(
    (w) => choice?.type !== "weather" || w.id === choice.id,
  );
  const drawerTitle =
    mode === "weather"
      ? "স্থানের আবহাওয়া"
      : district
        ? district.bn || district.name
        : choice?.type === "publisher"
          ? choice.id
          : choice?.type === "scope" && choice.id === "national"
            ? "জাতীয় ঘটনা"
            : choice?.type === "division"
              ? (places.find((p) => p[0] === choice.id)?.[1] ?? "বিভাগ")
              : choice?.type === "impact"
                ? label[choice.id as Impact]
                : choice?.type === "article"
                  ? "মূল প্রতিবেদন"
                  : "ঘটনার বিবরণ";
  const readings = (log?.weather ?? []).flatMap((w) =>
    w[metric] === null ? [] : [w[metric]!],
  );
  const setView = (m: Mode) => {
    setMode(m);
    setChoice(null);
  };
  return (
    <>
      <header className="top">
        <div className="brand">
          <img
            className="brand-logo"
            src="/dinchitra.svg"
            alt=""
            width="42"
            height="42"
          />
          দিনচিত্র
        </div>
        <span className="topline">বাংলাদেশের দৈনিক আর্কাইভ</span>
        <span className="flex" />
        {demo ? (
          <span className="demo">স্থানীয় ডেমো · কাল্পনিক তথ্য</span>
        ) : session ? (
          <button onClick={() => client?.auth.signOut()}>সাইন আউট</button>
        ) : null}
      </header>
      {gate ? (
        <main className="entry-home">
          <div className="entry-pane">
            <div className="date-title">ব্যক্তিগত সংবাদ আর্কাইভ</div>
            <h1>বাংলাদেশের দিনচিত্র</h1>
            {calendar}
            <p>
              {!ready
                ? "লোড হচ্ছে…"
                : session
                  ? access?.status === "denied"
                    ? "এই Google অ্যাকাউন্টটি পাঠক তালিকায় নেই। অনুমোদিত অ্যাকাউন্ট ব্যবহার করুন।"
                    : access?.status === "error"
                      ? "আর্কাইভের অনুমতি পরীক্ষা করা যায়নি। পৃষ্ঠা পুনরায় খুলুন।"
                      : "পাঠকের অনুমতি যাচাই হচ্ছে…"
                  : client
                    ? "নির্বাচিত দিনের সংবাদ, প্রভাবের গ্রাফ ও আবহাওয়া দেখতে আমন্ত্রিত Google অ্যাকাউন্ট দিয়ে প্রবেশ করুন।"
                    : "Google সাইন-ইন সংযোগের অপেক্ষায়। সংযোগ চালু হলে আমন্ত্রিত পাঠকেরা দৈনিক লগ দেখতে পারবেন।"}
            </p>
            {client && ready && !session && (
              <button className="entry-login" onClick={login}>
                Google দিয়ে সাইন ইন <span aria-hidden="true">→</span>
              </button>
            )}
            {status && <p role="status">{status}</p>}
          </div>
          <div className="entry-geography" aria-label="বাংলাদেশের জেলা মানচিত্র">
            {geo && (
              <MapView
                geo={geo}
                log={null}
                mode="news"
                metric="rain"
                choose={() => {}}
              />
            )}
          </div>
        </main>
      ) : (
        <main className="atlas-page">
          <section className="map-home" aria-label="দৈনিক মানচিত্র">
            <div className="map-sidebar">
              <div className="date-title">{day && dayTitle(day)}</div>
              <h1>বাংলাদেশের দিনচিত্র</h1>
              {calendar}
              {session && (
                <RunPanel
                  key={day}
                  day={day}
                  token={session.access_token}
                  done={reloadDay}
                />
              )}
              <button
                className="share"
                disabled={!geo || !log || exporting}
                onClick={share}
              >
                <Icon name="share" />
                {exporting ? "তৈরি হচ্ছে…" : "ছবি শেয়ার"}
              </button>
              {shareMsg && <p role="status">{shareMsg}</p>}
              <a className="day-jump" href="#daily-report">
                দিনের প্রতিবেদন ↓
              </a>
            </div>
            <div className="map-card" ref={mapCard}>
              <div className="mapbar">
                <div className="switch">
                  <button
                    aria-pressed={mode === "news"}
                    onClick={() => setView("news")}
                  >
                    <Icon name="pin" />
                    ঘটনা
                  </button>
                  <button
                    aria-pressed={mode === "weather"}
                    onClick={() => setView("weather")}
                  >
                    <Icon name="sun" />
                    আবহাওয়া
                  </button>
                </div>
                <button
                  className="expand-map"
                  onClick={() => {
                    if (document.fullscreenElement)
                      void document.exitFullscreen();
                    else if (mapCard.current?.requestFullscreen)
                      void mapCard.current
                        .requestFullscreen()
                        .catch(() =>
                          setShareMsg("এই ব্রাউজারে পূর্ণ পর্দা চালু করা যায়নি।"),
                        );
                    else setShareMsg("এই ব্রাউজারে পূর্ণ পর্দা চালু করা যায়নি।");
                  }}
                >
                  পূর্ণ পর্দা
                </button>
                {log && (
                  <button
                    className="expand-map"
                    onClick={() => choose("scope", "all")}
                  >
                    {mode === "news" ? "সব ঘটনা" : "সব স্থান"}
                  </button>
                )}
                {log && mode === "news" && (
                  <button
                    className="expand-map"
                    onClick={() => choose("scope", "national")}
                  >
                    জাতীয় ঘটনা
                  </button>
                )}
                {log && (
                  <span className="stage">
                    {log.stage === "partial" ? "প্রাথমিক" : "পূর্ণ দিনের সংস্করণ"}
                  </span>
                )}
              </div>
              {mode === "weather" && (
                <div className="weather-tools">
                  <label>
                    পরিমাপ{" "}
                    <select
                      value={metric}
                      onChange={(e) => setMetric(e.target.value as Metric)}
                    >
                      {Object.entries(metricNames).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="weather-scale" aria-label="রঙের পরিমাপ">
                    <strong>{metricNames[metric]} ({unit(metric).trim()})</strong>
                    <div className="weather-ramp" style={{ background: "linear-gradient(90deg," + weatherStops(metric).map(s => s[1]).join(",") + ")" }} />
                    <div className="weather-ticks">{weatherStops(metric).map(([value], i, stops) => (
                      <span key={value}>{i === 0 && metric !== "rain" ? "≤" : ""}{bn(value)}{i === stops.length - 1 ? "+" : ""}</span>
                    ))}</div>
                  </div>
                  <small className="heat-caption">মডেলভিত্তিক হিসাব · {readings.length
                    ? bn(readings.length) + "টি স্থানের মান থেকে মধ্যবর্তী এলাকার রং আনুমানিক"
                    : "এই পরিমাপের তথ্য নেই"}</small>
                </div>
              )}
              <div className={"map-wrap" + (choice ? " drawer-open" : "")}>
                <div className="map-selection" aria-live="polite">
                  {choice &&
                    mode === "news" &&
                    !selected.length &&
                    !originals.length && (
                      <div className="selection-note">
                        {drawerTitle} · এই নির্বাচনে নথিভুক্ত ঘটনা নেই
                      </div>
                    )}
                  {choice && mode === "weather" && (
                    <div className="selection-note">
                      {weather.length === 1
                        ? weather[0].name
                        : "আট বিভাগের আবহাওয়া"}{" "}
                      · {metricNames[metric]}
                    </div>
                  )}
                </div>
                {choice && (
                  <section
                    key={choice.type}
                    className="map-drawer"
                    aria-label="মানচিত্রের বিস্তারিত তথ্য"
                  >
                    <header>
                      <div>
                        <small>{dayTitle(day)}</small>
                        <h2>{drawerTitle}</h2>
                      </div>
                      <button
                        ref={closeButton}
                        onClick={closeDrawer}
                        aria-label="বিস্তারিত বন্ধ করুন"
                      >
                        ×
                      </button>
                    </header>
                    <div className="drawer-body">
                      {mode === "weather" ? (
                        weather.map((w) => (
                          <article className="event" key={w.id}>
                            <h3>{w.name}</h3>
                            {(["min", "max", "rain"] as Metric[]).map((m) => (
                              <p key={m}>
                                {metricNames[m]} ·{" "}
                                {w[m] === null
                                  ? "অপেক্ষমাণ"
                                  : bn(w[m]!) + unit(m)}
                              </p>
                            ))}
                          </article>
                        ))
                      ) : (
                        <>
                          {log && <ImpactChart key={log.day} events={events} />}
                          {selected.map((ev) => (
                            <EventItem item={ev} key={ev.id} />
                          ))}
                          {originals.map((a) => (
                            <article className="event" key={a.url}>
                              <small>{a.publisher} · মূল প্রতিবেদন</small>
                              <h3>{a.title}</h3>
                              <a href={a.url} target="_blank" rel="noreferrer">
                                প্রকাশকের কাছে বিস্তারিত পড়ুন ↗
                              </a>
                            </article>
                          ))}
                          {!selected.length && !originals.length && (
                            <p>এই নির্বাচনে নথিভুক্ত ঘটনা পাওয়া যায়নি।</p>
                          )}
                        </>
                      )}
                    </div>
                  </section>
                )}
                <span className="north">
                  ▲<br />N
                </span>
                {geo ? (
                  <MapView
                    geo={geo}
                    log={log}
                    mode={mode}
                    metric={metric}
                    choose={choose}
                    headlines={mode === "news" ? {
                      selection: [day, choice?.type, choice?.id].join("/"),
                      events: selected,
                      articles: choice ? originals : allArticles,
                      select: choose,
                    } : undefined}
                  />
                ) : (
                  <p>{mapError || "মানচিত্র লোড হচ্ছে…"}</p>
                )}
              </div>
              {mode === "news" && <div className="legend">
                    <strong>জেলায় খবরের প্রভাব</strong>
                    {impacts.map((impact) => (
                      <span className="legend-item" key={impact}>
                        <i style={{ background: colors[impact] }} />{label[impact]}
                      </span>
                    ))}
                    <span className="legend-item"><i style={{ background: noNewsColor }} />যাচাইকৃত খবর নেই</span>
              </div>}
              <div className="credit">
                সীমানা ·{" "}
                <a href="/map-attribution.txt" target="_blank" rel="noreferrer">
                  BBS / OCHA · geoBoundaries
                </a>
                {mode === "weather" && (
                  <>
                    {" "}
                    ·{" "}
                    <a
                      href="https://open-meteo.com/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open-Meteo
                    </a>
                  </>
                )}
              </div>
            </div>
          </section>
          <section className="daily-content" id="daily-report">
            <header className="report-heading">
              <h2>দিনের প্রতিবেদন</h2>
              <span>{day && dayTitle(day)}</span>
            </header>
            <div className="report-overview">
              <DayGraph
                log={log}
                geo={geo}
                select={(id) =>
                  id === "national"
                    ? showOnMap("scope", "national")
                    : showOnMap("division", id)
                }
              />
              <aside>
                <section className="panel stats">
                  <h2>
                    {mode === "news" ? "নথিভুক্ত ঘটনার প্রভাব" : "আবহাওয়ার তথ্য"}
                  </h2>
                  <div className="total">
                    {log
                      ? bn(
                          mode === "news"
                            ? events.length
                            : log.weather.filter((w) => w[metric] !== null)
                                .length,
                        )
                      : "—"}
                    <span>
                      {mode === "news" ? "টি স্বতন্ত্র ঘটনা" : " / ৮ স্থান"}
                    </span>
                  </div>
                  {!log ? (
                    <p>{status || "এই তারিখের পরিসংখ্যান পাওয়া যায়নি।"}</p>
                  ) : mode === "news" ? (
                    <>
                      <div className="distribution">
                        {impacts.map((k) => (
                          <i
                            key={k}
                            style={{ background: colors[k], flex: stats[k] }}
                          />
                        ))}
                      </div>
                      <div className="rows">
                        {impacts.map((k) => (
                          <div key={k}>
                            <button
                              className="impact-select"
                              onClick={() => showOnMap("impact", k)}
                            >
                              <i style={{ background: colors[k] }} />
                              {label[k]}
                            </button>
                            <b>
                              {bn(stats[k])}{" "}
                              <small>
                                (
                                {bn(
                                  events.length
                                    ? (100 * stats[k]) / events.length
                                    : 0,
                                )}
                                %)
                              </small>
                            </b>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <p>আট বিভাগের নির্বাচিত স্থানে মডেলভিত্তিক হিসাব</p>
                      {readings.length > 0 && (
                        <p>
                          {metricNames[metric]} · {bn(Math.min(...readings))}–
                          {bn(Math.max(...readings))}
                          {unit(metric)}
                        </p>
                      )}
                    </>
                  )}
                </section>
                <section className="panel meta">
                  <h2>আর্কাইভের অবস্থা</h2>
                  {log ? (
                    <>
                      <p>
                        তথ্যসীমা <strong>{clock(log.cutoff)}</strong>
                      </p>
                      <p>
                        প্রকাশ{" "}
                        <strong>
                          {dayTitle(dhakaDay(new Date(log.updated)))} ·{" "}
                          {clock(log.updated)}
                        </strong>
                      </p>
                      <p>
                        খবর পাওয়া গেছে{" "}
                        <strong>
                          {bn(
                            new Set(
                              geo?.features
                                .filter((f) =>
                                  events.some(
                                    (e) => e.district === f.properties.id,
                                  ),
                                )
                                .map((f) => f.properties.division),
                            ).size,
                          )}{" "}
                          বিভাগে
                        </strong>
                      </p>
                      {log.issues.length > 0 && (
                        <details>
                          <summary>
                            অসম্পূর্ণ কভারেজ ({bn(log.issues.length)})
                          </summary>
                          {log.issues.map((s, i) => (
                            <p key={i}>{s}</p>
                          ))}
                        </details>
                      )}
                    </>
                  ) : (
                    <p>{status || "এই তারিখের লগ পাওয়া যায়নি।"}</p>
                  )}
                </section>
              </aside>
            </div>
            {log?.analysis === "collected" && (
              <p role="status">
                মূল সংবাদ ও আবহাওয়া সংগ্রহ হয়েছে। AI যাচাইয়ের ফল প্রকাশের অপেক্ষায়।
              </p>
            )}
            <SourcePanel
              log={log}
              day={day}
              demo={demo}
              select={(name) => showOnMap("publisher", name)}
            />
          </section>
        </main>
      )}
    </>
  );
}
