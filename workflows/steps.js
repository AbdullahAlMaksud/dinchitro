import { createClient } from "@supabase/supabase-js";
import { verifiedScore } from "../lib/impact-score.js";
import { collectSources, gapSearch } from "../scripts/sources.mjs";
import { loadWeather } from "../scripts/weather.mjs";
import { processArticles, shouldReplace } from "../scripts/events.mjs";
import districts from "../scripts/district-index.json" with { type: "json" };
import landmarks from "../scripts/landmarks.json" with { type: "json" };
function database() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export async function prepareEdition(day, stage, capture) {
  "use step";
  const now = new Date(capture),
    start = Date.parse(day + "T00:00:00+06:00");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(start) ||
    new Date(start + 21600000).toISOString().slice(0, 10) !== day ||
    !["partial", "full"].includes(stage) ||
    start > now.getTime() ||
    (stage === "full" && start + 86400000 > now.getTime())
  )
    throw Error("Invalid archive date");
  const cutoff = new Date(
    Math.min(now.getTime(), start + 86400000 - 1),
  ).toISOString();
  const { data, error } = await database()
    .from("daily_logs")
    .select("snapshot,revision")
    .eq("day", day)
    .maybeSingle();
  if (error) throw Error("Archive read failed: " + error.code);
  return {
    skip: !shouldReplace(data?.snapshot, { stage, updated: capture, cutoff }),
    old: data?.snapshot,
    revision: data?.revision ?? 0,
    cutoff,
    capture,
  };
}
export async function readFeeds(day, stage, capture, cutoff) {
  "use step";
  const [news, conditions] = await Promise.all([
    collectSources(day, capture),
    loadWeather(day, stage, cutoff),
  ]);
  return { news, conditions };
}
export async function verifyBatch(articles, day, events) {
  "use step";
  return processArticles(articles, day, districts, landmarks, events);
}
export async function discoverMore(day, capture, events, urls) {
  "use step";
  const covered = new Set(
    districts
      .filter((d) => events.some((e) => e.district === d.id))
      .map((d) => d.division),
  );
  const gaps = [...new Set(districts.map((d) => d.division))].filter(
    (d) => !covered.has(d),
  );
  if (!gaps.length) return { articles: [], issues: [] };
  if (!process.env.TAVILY_API_KEY)
    return { articles: [], issues: ["অতিরিক্ত ওয়েব অনুসন্ধান কনফিগার করা হয়নি।"] };
  const offset =
    (new Date(capture).getUTCHours() + Math.floor(Date.parse(day) / 86400000)) %
    gaps.length;
  const seen = new Set(urls),
    articles = [],
    issues = [];
  for (const division of [
    ...gaps.slice(offset),
    ...gaps.slice(0, offset),
  ].slice(0, 2)) {
    const extra = await gapSearch(day, division, capture);
    issues.push(...extra.issues);
    for (const article of extra.articles)
      if (!seen.has(article.url)) {
        articles.push(article);
        seen.add(article.url);
      }
  }
  return { articles, issues };
}
export async function publish(
  day,
  stage,
  context,
  reports,
  conditions,
  articles,
  events,
  issues,
  analysis = "complete",
) {
  "use step";
  const db = database();
  const { old, cutoff } = context;
  const discovered = new Map(articles.map((a) => [a.url, a.publisher]));
  if (
    old &&
    !articles.length &&
    !conditions.weather.some(
      (w) => w.min !== null || w.max !== null || w.rain !== null,
    )
  )
    throw Error("All sources unavailable; retained published edition");
  const weather = conditions.weather.map((w) => {
    if (stage !== "full" || old?.stage !== "full") return w;
    const previous = old.weather.find((p) => p.id === w.id);
    return previous
      ? {
          ...w,
          min: w.min ?? previous.min,
          max: w.max ?? previous.max,
          rain: w.rain ?? previous.rain,
        }
      : w;
  });
  const snapshot = {
    day,
    stage,
    cutoff,
    updated: new Date().toISOString(),
    events: events.map((e) => ({ ...e, score: verifiedScore(e.impact, e.score) })),
    weather,
    issues: [...new Set(issues)],
    sourceReports: reports.map((report) => {
      const received = [...discovered.values()].filter(
        (name) => name === report.name,
      ).length;
      const status =
        received && report.status === "error"
          ? "partial"
          : received && report.status === "empty"
            ? "ok"
            : report.status;
      return { ...report, received, status };
    }),
    analysis,
    articleLinks: [
      ...new Map(
        [...(old?.articleLinks ?? []), ...articles].map((a) => [a.url, a]),
      ).values(),
    ],
    scoreVersion: 2,
  };

  const table = db.from("daily_logs");
  const revision = context.revision + 1;
  const write = context.revision
    ? table
        .update({ snapshot, revision })
        .eq("day", day)
        .eq("revision", context.revision)
    : table.insert({ day, snapshot, revision });
  const result = await write.select("day").maybeSingle();
  if (result.error?.code === "23505" || (!result.error && !result.data)) {
    const { data } = await db
      .from("daily_logs")
      .select("snapshot")
      .eq("day", day)
      .maybeSingle();
    if (
      data &&
      !shouldReplace(data.snapshot, { stage, updated: context.capture, cutoff })
    )
      return { day, stage, state: "superseded" };
    throw Error("Concurrent archive update. Retry the edition.");
  }
  if (result.error) throw Error("Publication failed: " + result.error.code);
  return {
    day,
    stage,
    revision,
    events: events.length,
    links: articles.length,
    coverageIssues: snapshot.issues.length,
    state: "published",
  };
}
