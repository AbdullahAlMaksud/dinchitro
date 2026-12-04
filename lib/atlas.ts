export type Impact = "positive" | "negative" | "mixed" | "unknown";
export type NewsEvent = {
  id: string;
  title: string;
  reason: string;
  tier?: string;
  impact: Impact;
  score: number | null;
  district: string | null;
  point: [number, number] | null;
  national: boolean;
  sources: { url: string; publisher: string }[];
};
export type WeatherPoint = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  min: number | null;
  max: number | null;
  rain: number | null;
};
export type Log = {
  day: string;
  stage: "partial" | "full";
  cutoff: string;
  updated: string;
  events: NewsEvent[];
  weather: WeatherPoint[];
  analysis?: "collected" | "complete" | "partial";
  articleLinks?: { url: string; title: string; publisher: string }[];
  sourceReports?: {
    name: string;
    host: string;
    status: string;
    received: number;
    issues: string[];
  }[];
  issues: string[];
};
export type Boundaries = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  { id: string; name: string; bn: string; division: string }
>;
export type Mode = "news" | "weather";
export type Metric = "rain" | "max" | "min";
export const label = {
  positive: "ইতিবাচক",
  negative: "নেতিবাচক",
  mixed: "মিশ্র",
  unknown: "অনির্ধারিত",
};
export const colors = {
  positive: "#147655",
  negative: "#bd483c",
  mixed: "#7955a1",
  unknown: "#757e83",
};
export const bn = (n: number) =>
  new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 1 }).format(n);
export const dayTitle = (day: string) =>
  new Date(day + "T12:00:00+06:00").toLocaleDateString("bn-BD", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
export const clock = (value: string) =>
  new Date(value).toLocaleTimeString("bn-BD", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  });
export const metricNames = {
  rain: "বৃষ্টিপাত",
  max: "সর্বোচ্চ তাপমাত্রা",
  min: "সর্বনিম্ন তাপমাত্রা",
};
export const unit = (m: Metric) => (m === "rain" ? " মিমি" : " °সে");
export const noNewsColor = "#deded9";
export function districtColor(events: Pick<NewsEvent, "impact">[]) {
  if (!events.length) return noNewsColor;
  const impacts = new Set(events.map((event) => event.impact));
  if (impacts.has("mixed") || (impacts.has("positive") && impacts.has("negative")))
    return colors.mixed;
  if (impacts.has("negative")) return colors.negative;
  if (impacts.has("positive")) return colors.positive;
  return colors.unknown;
}
export function weatherColor(value: number | null, metric: Metric) {
  if (value === null) return "#9aa2a5";
  if (metric === "rain")
    return value === 0
      ? "#b6dce0"
      : value < 5
        ? "#72b6ca"
        : value < 20
          ? "#367ca7"
          : "#284879";
  return value < 18
    ? "#668caa"
    : value < 26
      ? "#e6b364"
      : value < 33
        ? "#db8357"
        : "#aa4441";
}
export function dhakaDay(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
export const places: [string, string, number, number][] = [
  ["dhaka", "ঢাকা", 23.81, 90.41],
  ["chattogram", "চট্টগ্রাম", 22.36, 91.78],
  ["rajshahi", "রাজশাহী", 24.37, 88.6],
  ["khulna", "খুলনা", 22.85, 89.54],
  ["barishal", "বরিশাল", 22.7, 90.37],
  ["sylhet", "সিলেট", 24.89, 91.87],
  ["rangpur", "রংপুর", 25.75, 89.25],
  ["mymensingh", "ময়মনসিংহ", 24.75, 90.4],
];
export const counts = (events: NewsEvent[]) =>
  Object.fromEntries(
    Object.keys(label).map((k) => [
      k,
      events.filter((e) => e.impact === k).length,
    ]),
  ) as Record<Impact, number>;
