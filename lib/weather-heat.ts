import type { Metric, WeatherPoint } from "./atlas";

type Stop = readonly [number, string];
const rain: Stop[] = [
  [0, "#c5ebe3"],
  [2, "#73d3c5"],
  [5, "#32b6c3"],
  [10, "#2187bc"],
  [25, "#4159a7"],
  [50, "#633c92"],
  [100, "#4d245e"],
];
const temperature: Stop[] = [
  [8, "#555ba6"],
  [14, "#4d93cc"],
  [20, "#69c7bd"],
  [26, "#f3d76d"],
  [32, "#f49b4c"],
  [38, "#d9544b"],
  [44, "#902844"],
];
export const weatherStops = (metric: Metric) =>
  metric === "rain" ? rain : temperature;
export const noWeatherColor = "#b9c1c2";
export const heatBounds = {
  west: 87.95,
  east: 92.75,
  south: 20.52,
  north: 26.7,
};
export const mercatorY = (lat: number) =>
  Math.asinh(Math.tan((lat * Math.PI) / 180));

function rgb(value: number, metric: Metric) {
  const stops = weatherStops(metric);
  let i = 1;
  while (i < stops.length - 1 && value > stops[i][0]) i++;
  const [lo, from] = stops[i - 1],
    [hi, to] = stops[i];
  const t = Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
  const a = parseInt(from.slice(1), 16),
    b = parseInt(to.slice(1), 16);
  let result = 0;
  for (const shift of [16, 8, 0]) {
    const start = (a >> shift) & 255,
      end = (b >> shift) & 255;
    result |= Math.round(start + (end - start) * t) << shift;
  }
  return result;
}

export function weatherColor(value: number | null, metric: Metric) {
  return value === null || !Number.isFinite(value)
    ? noWeatherColor
    : "#" + rgb(value, metric).toString(16).padStart(6, "0");
}

// Inverse-distance weighting in a local latitude/longitude approximation.
export function weatherSampler(points: WeatherPoint[], metric: Metric) {
  const samples = points.flatMap((p) => {
    const value = p[metric];
    return value !== null &&
      Number.isFinite(value) &&
      Number.isFinite(p.lat) &&
      Number.isFinite(p.lon)
      ? [{ lat: p.lat, lon: p.lon, value }]
      : [];
  });
  const lonScale = Math.cos((24 * Math.PI) / 180);
  return (lat: number, lon: number) => {
    let weights = 0,
      sum = 0;
    for (const p of samples) {
      const distanceSquared =
        ((lon - p.lon) * lonScale) ** 2 + (lat - p.lat) ** 2;
      if (distanceSquared < 1e-12) return p.value;
      const weight = 1 / distanceSquared;
      sum += weight * p.value;
      weights += weight;
    }
    return weights ? sum / weights : null;
  };
}

// District paths clip this shared Mercator-projected field in both renderers.
export function renderWeatherField(points: WeatherPoint[], metric: Metric) {
  if (!points.some((p) => Number.isFinite(p[metric]))) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 224;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  const sample = weatherSampler(points, metric);
  const { north, south, east, west } = heatBounds;
  const top = mercatorY(north),
    span = top - mercatorY(south);
  const fallback = parseInt(noWeatherColor.slice(1), 16);
  for (let y = 0; y < canvas.height; y++) {
    const latitude =
      (Math.atan(Math.sinh(top - (span * (y + 0.5)) / canvas.height)) * 180) /
      Math.PI;
    for (let x = 0; x < canvas.width; x++) {
      const value = sample(
        latitude,
        west + ((east - west) * (x + 0.5)) / canvas.width,
      );
      const color = value === null ? fallback : rgb(value, metric);
      const index = (y * canvas.width + x) * 4;
      pixels.data[index] = color >> 16;
      pixels.data[index + 1] = (color >> 8) & 255;
      pixels.data[index + 2] = color & 255;
      pixels.data[index + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
