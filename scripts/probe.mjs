// Credential-free source/weather pilot check. Only aggregate counts are printed.
import { collectSources } from "./sources.mjs";
import { loadWeather } from "./weather.mjs";
const until = new Date();
const dayOf = (d) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
const today = dayOf(until),
  yesterday = dayOf(new Date(until.getTime() - 86400000));
const [news, hours, full] = await Promise.all([
  collectSources(today, until.toISOString()),
  loadWeather(today, "partial", until.toISOString()),
  loadWeather(yesterday, "full", until.toISOString()),
]);
const byPublisher = {};
for (const { publisher } of news.articles)
  byPublisher[publisher] = (byPublisher[publisher] ?? 0) + 1;
const ready = (x) =>
  x.weather.filter((w) => [w.min, w.max, w.rain].every(Number.isFinite)).length;
console.log(
  JSON.stringify(
    {
      day: today,
      checkedAt: until.toISOString(),
      byPublisher,
      partialWeatherPoints: ready(hours),
      previousFullWeatherPoints: ready(full),
      issues: [...news.issues, ...hours.issues, ...full.issues],
    },
    null,
    2,
  ),
);
if (!news.articles.length || !ready(hours) || !ready(full))
  process.exitCode = 1;
