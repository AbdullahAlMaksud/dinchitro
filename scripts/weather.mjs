import { places } from "../lib/atlas.ts";

const forecastUrl = "https://api.open-meteo.com/v1/forecast";
const archiveUrl = "https://archive-api.open-meteo.com/v1/archive";
const hourMs = 60 * 60 * 1000;
const dhakaOffset = 6 * hourMs;
const hoursPerDay = 24;
const unavailable = { min: null, max: null, rain: null };

function localHour(instant) {
  return new Date(instant + dhakaOffset).toISOString().slice(0, 16);
}

function metric(value) {
  return Number.isFinite(value) ? value : null;
}

function precipitation(value) {
  return value >= 0 ? metric(value) : null;
}

function extractHours(hourly, times, variable, convert) {
  if (!Array.isArray(hourly?.time) || !Array.isArray(hourly[variable]))
    return null;
  const indices = new Map(hourly.time.map((time, index) => [time, index]));
  const values = times.map((time) =>
    convert(hourly[variable][indices.get(time)]),
  );
  return values.includes(null) ? null : values;
}

function hourlyWeather(hourly, start, completedHours) {
  const times = Array.from({ length: completedHours + 1 }, (_, offset) =>
    localHour(start + offset * hourMs),
  );
  // Temperature samples at the next day's midnight belong to the next day.
  const temperatureTimes = times.slice(0, hoursPerDay);
  // Precipitation is stamped at the end of the preceding hour.
  const precipitationTimes = times.slice(1);
  const temperatures = extractHours(
    hourly,
    temperatureTimes,
    "temperature_2m",
    metric,
  );
  const rain = extractHours(
    hourly,
    precipitationTimes,
    "precipitation",
    precipitation,
  );
  return {
    min: temperatures ? Math.min(...temperatures) : null,
    max: temperatures ? Math.max(...temperatures) : null,
    rain: rain
      ? +rain.reduce((sum, amount) => sum + amount, 0).toFixed(2)
      : null,
  };
}

function dailyWeather(daily, day) {
  const index = Array.isArray(daily?.time) ? daily.time.indexOf(day) : -1;
  return {
    min: metric(daily?.temperature_2m_min?.[index]),
    max: metric(daily?.temperature_2m_max?.[index]),
    rain: precipitation(daily?.precipitation_sum?.[index]),
  };
}

export async function loadWeather(day, stage, cutoff) {
  const start = Date.parse(`${day}T00:00:00+06:00`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(start) ||
    localHour(start).slice(0, 10) !== day
  ) {
    throw new Error("Invalid Bangladesh weather date");
  }
  if (stage !== "partial" && stage !== "full")
    throw new Error("Invalid weather stage");

  const weather = places.map(([id, name, lat, lon]) => ({
    id,
    name,
    lat,
    lon,
    ...unavailable,
  }));
  const parameters = {
    latitude: weather.map((place) => place.lat).join(","),
    longitude: weather.map((place) => place.lon).join(","),
    timezone: "Asia/Dhaka",
  };
  let completedHours;
  if (stage === "partial") {
    const until = Date.parse(cutoff);
    if (!Number.isFinite(until) || until < start)
      throw new Error("Invalid weather cutoff");
    completedHours = Math.min(
      hoursPerDay,
      Math.floor((until - start) / hourMs),
    );
    if (completedHours === 0) {
      return {
        weather,
        issues: ["আবহাওয়ার প্রাথমিক হিসাবের জন্য এখনো এক ঘণ্টা পূর্ণ হয়নি।"],
      };
    }
    Object.assign(parameters, {
      hourly: "temperature_2m,precipitation",
      start_hour: localHour(start),
      end_hour: localHour(start + completedHours * hourMs),
    });
  } else {
    Object.assign(parameters, {
      daily: "temperature_2m_min,temperature_2m_max,precipitation_sum",
      start_date: day,
      end_date: day,
      models: "ecmwf_ifs",
    });
  }

  const url = new URL(stage === "partial" ? forecastUrl : archiveUrl);
  url.search = new URLSearchParams(parameters).toString();
  let locations;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    if (!response.ok) {
      await response.body?.cancel();
      return {
        weather,
        issues: [
          `Open-Meteo থেকে আবহাওয়ার তথ্য আনা যায়নি (HTTP ${response.status})।`,
        ],
      };
    }
    locations = await response.json();
    if (!Array.isArray(locations))
      throw new Error("Expected a multi-location response");
  } catch {
    return { weather, issues: ["Open-Meteo থেকে আবহাওয়ার তথ্য আনা যায়নি।"] };
  }

  // Open-Meteo omits location_id for location zero.
  const locationById = new Map(
    locations
      .filter(Boolean)
      .map((location) => [location.location_id ?? 0, location]),
  );
  const issues = [];
  const labels = {
    min: "সর্বনিম্ন তাপমাত্রা",
    max: "সর্বোচ্চ তাপমাত্রা",
    rain: "বৃষ্টিপাত",
  };
  for (const [index, place] of weather.entries()) {
    const location = locationById.get(index);
    const values =
      stage === "partial"
        ? hourlyWeather(location?.hourly, start, completedHours)
        : dailyWeather(location?.daily, day);
    Object.assign(place, values);
    const missing = Object.keys(labels).filter((key) => values[key] === null);
    if (missing.length > 0) {
      issues.push(
        `${place.name}: ${missing.map((key) => labels[key]).join(", ")} পাওয়া যায়নি।`,
      );
    }
  }
  return { weather, issues };
}
