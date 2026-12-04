import {
  bn,
  clock,
  dayTitle,
  label,
  counts,
  colors,
  districtColor,
  noNewsColor,
  metricNames,
  unit,
  type Boundaries,
  type Log,
  type Mode,
  type Metric,
  type Impact,
} from "./atlas";
import { heatBounds, mercatorY, noWeatherColor, renderWeatherField, weatherColor, weatherStops } from "./weather-heat";
export async function exportImage(
  geo: Boundaries,
  log: Log,
  mode: Mode,
  metric: Metric,
  demo: boolean,
) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1380;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("ছবি তৈরি করা যায়নি।");
  ctx.fillStyle = "#f7f7f5";
  ctx.fillRect(0, 0, 1200, 1380);
  const txt = (
    s: string,
    x: number,
    y: number,
    size: number,
    color = "#111111",
  ) => {
    ctx.fillStyle = color;
    ctx.font = "600 " + size + 'px "Purno","Noto Serif Bengali","Inter Atlas",sans-serif';
    ctx.fillText(s, x, y);
  };
  const logo = new Image();
  logo.src = "/dinchitra.svg";
  await logo.decode();
  ctx.drawImage(logo, 58, 36, 48, 48);
  txt("দিনচিত্র  /  বাংলাদেশ", 124, 75, 30);
  txt(
    mode === "news" ? "নথিভুক্ত ঘটনার প্রভাব" : "আবহাওয়া · " + metricNames[metric],
    58,
    145,
    52,
  );
  txt(
    dayTitle(log.day) +
      "  ·  " +
      (log.stage === "full" ? "পূর্ণ দিনের সংস্করণ" : "প্রাথমিক") +
      (demo ? "  ·  কাল্পনিক নমুনা" : ""),
    60,
    202,
    29,
  );
  const { west, north, east, south } = heatBounds;
  const ySpan = mercatorY(north) - mercatorY(south);
  const project = (x: number, y: number): [number, number] => [
    470 + (x - 88) * 137,
    283 + (mode === "weather" ? (mercatorY(north) - mercatorY(y)) / ySpan * (north - south) : north - y) * 147,
  ];
  let heatFill: CanvasPattern | null = null;
  if (mode === "weather") {
    const field = renderWeatherField(log.weather, metric);
    if (field) {
      heatFill = ctx.createPattern(field, "no-repeat");
      const [x, y] = project(west, north), [right, bottom] = project(east, south);
      heatFill?.setTransform(new DOMMatrix().translate(x, y).scale((right - x) / field.width, (bottom - y) / field.height));
    }
    const stops = weatherStops(metric), left = 515, width = 575;
    const ramp = ctx.createLinearGradient(left, 0, left + width, 0);
    stops.forEach(([, color], i) => ramp.addColorStop(i / (stops.length - 1), color));
    txt(metricNames[metric] + " (" + unit(metric).trim() + ")", left, 232, 22);
    ctx.fillStyle = ramp;
    ctx.fillRect(left, 240, width, 12);
    ctx.textAlign = "center";
    stops.forEach(([v], i) => txt((!i && metric !== "rain" ? "≤" : "") + bn(v) + (i === stops.length - 1 ? "+" : ""), left + width * i / (stops.length - 1), 273, 18));
    ctx.textAlign = "left";
  }
  for (const feature of geo.features) {
    const polygons =
      feature.geometry.type === "MultiPolygon"
        ? feature.geometry.coordinates
        : [feature.geometry.coordinates];
    ctx.beginPath();
    for (const poly of polygons)
      for (const ring of poly) {
        ring.forEach(([x, y], i) => {
          const p = project(x, y);
          if (i) ctx.lineTo(...p);
          else ctx.moveTo(...p);
        });
        ctx.closePath();
      }
    ctx.fillStyle =
      mode === "news"
        ? districtColor(
            log.events.filter((e) => e.district === feature.properties.id),
          )
        : heatFill ?? noWeatherColor;
    ctx.fill("evenodd");
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  const dot = (lat: number, lon: number, color: string) => {
    const p = project(lon, lat);
    ctx.beginPath();
    ctx.arc(...p, 10, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  };
  if (mode === "news") {
    const total = log.events.length,
      stats = counts(log.events);
    txt("নথিভুক্ত ঘটনা", 58, 330, 28);
    txt(bn(total), 58, 430, 85);
    for (const [i, k] of (Object.keys(label) as Impact[]).entries())
      txt(
        label[k] +
          "   " +
          bn(stats[k]) +
          "  (" +
          bn(total ? (100 * stats[k]) / total : 0) +
          "%)",
        58,
        520 + i * 65,
        26,
        colors[k],
      );
    txt(
      "জাতীয় ঘটনা  " + bn(log.events.filter((e) => e.national).length),
      58,
      825,
      24,
    );
    const ids = new Set(log.events.map((e) => e.district));
    txt(
      "স্থান শনাক্ত  " +
        bn(
          new Set(
            geo.features
              .filter((f) => ids.has(f.properties.id))
              .map((f) => f.properties.division),
          ).size,
        ) +
        " বিভাগ",
      58,
      877,
      23,
    );
    log.events.forEach((e) => {
      if (e.point) dot(...e.point, colors[e.impact]);
    });
    ctx.fillStyle = noNewsColor;
    ctx.fillRect(58, 927, 23, 23);
    txt("যাচাইকৃত খবর নেই", 94, 947, 23);
  } else {
    const values = log.weather.flatMap((w) =>
      w[metric] === null ? [] : [w[metric]!],
    );
    txt("মডেলভিত্তিক হিসাব", 58, 330, 29);
    txt("তথ্য পাওয়া গেছে  " + bn(values.length) + "/৮", 58, 390, 25);
    log.weather.forEach((w, i) => {
      txt(
        w.name +
          "   " +
          (w[metric] === null ? "অপেক্ষমাণ" : bn(w[metric]!) + unit(metric)),
        58,
        470 + i * 59,
        24,
      );
      dot(w.lat, w.lon, weatherColor(w[metric], metric));
    });
    if (values.length)
      txt(
        "পরিসর  " +
          bn(Math.min(...values)) +
          "–" +
          bn(Math.max(...values)) +
          unit(metric),
        58,
        1000,
        24,
      );
  }
  txt(
    mode === "news"
      ? "এক জেলায় ইতিবাচক ও নেতিবাচক দুই ধরনের প্রভাব থাকলে বেগুনি দেখায়।"
      : "নির্বাচিত স্থানের মডেলভিত্তিক মান থেকে মধ্যবর্তী এলাকার রং আনুমানিক।",
    58,
    1195,
    25,
  );
  txt(
    "তথ্যসীমা  " +
      clock(log.cutoff) +
      "   ·   প্রকাশ  " +
      dayTitle(
        new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(
          new Date(log.updated),
        ),
      ) +
      " " +
      clock(log.updated),
    58,
    1250,
    22,
  );
  txt(
    "সীমানা © BBS / OCHA via geoBoundaries · CC BY 3.0 IGO · simplified",
    58,
    1313,
    19,
  );
  if (mode === "weather")
    txt("আবহাওয়া · Open-Meteo.com · মডেলভিত্তিক হিসাব", 58, 1350, 19);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("PNG তৈরি করা যায়নি।"))),
      "image/png",
    ),
  );
  return new File(
    [blob],
    "dinchitra-" + log.day + "-" + mode + "-" + log.stage + ".png",
    { type: "image/png" },
  );
}
