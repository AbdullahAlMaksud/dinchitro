import {
  prepareEdition,
  readFeeds,
  verifyBatch,
  discoverMore,
  publish,
} from "./steps.js";
export async function runEdition(day, stage, capture) {
  "use workflow";
  const context = await prepareEdition(day, stage, capture);
  if (context.skip) return { day, stage, state: "superseded" };
  const { news, conditions } = await readFeeds(
    day,
    stage,
    capture,
    context.cutoff,
  );
  let events = context.old?.events ?? [];
  const issues = [...news.issues, ...conditions.issues];
  const articles = [...news.articles];
  const collected = await publish(
    day,
    stage,
    context,
    news.reports,
    conditions,
    articles.map(({ url, title, publisher }) => ({ url, title, publisher })),
    events,
    issues,
    "collected",
  );
  if (collected.state === "superseded") return collected;
  const finalContext = { ...context, revision: collected.revision };
  let partial = false;
  for (let i = 0; i < articles.length; i += 6) {
    const batch = await verifyBatch(articles.slice(i, i + 6), day, events);
    if (batch.issues.length) partial = true;
    events = batch.events;
    issues.push(...batch.issues);
  }
  const extra = await discoverMore(
    day,
    capture,
    events,
    articles.map((a) => a.url),
  );
  issues.push(...extra.issues);
  for (let i = 0; i < extra.articles.length; i += 6) {
    const batch = await verifyBatch(
      extra.articles.slice(i, i + 6),
      day,
      events,
    );
    if (batch.issues.length) partial = true;
    events = batch.events;
    issues.push(...batch.issues);
  }
  return publish(
    day,
    stage,
    finalContext,
    news.reports,
    conditions,
    [...articles, ...extra.articles].map(({ url, title, publisher }) => ({
      url,
      title,
      publisher,
    })),
    events,
    issues,
    partial ? "partial" : "complete",
  );
}
