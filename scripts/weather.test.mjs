import assert from "node:assert/strict";
import test from "node:test";
import { loadWeather } from "./weather.mjs";

const day = "2026-07-24";
const tomorrow = "2026-07-25";
const midnight = `${day}T00:00`;
const nextMidnight = `${tomorrow}T00:00`;

function mockLocations(t, locations) {
  return t.mock.method(globalThis, "fetch", async () =>
    Response.json(locations),
  );
}

function eightLocations(series) {
  return Array.from({ length: 8 }, (_, index) =>
    index === 0 ? { ...series } : { location_id: index, ...series },
  );
}

test("partial weather only uses fully elapsed Dhaka hours and omits rain ending at opening midnight", async (t) => {
  const fetch = mockLocations(
    t,
    eightLocations({
      hourly: {
        time: [midnight, `${day}T01:00`, `${day}T02:00`, `${day}T03:00`],
        temperature_2m: [29, 28, 27, 40],
        precipitation: [11, 0.2, 0.4, 12],
      },
    }),
  );
  const { weather, issues } = await loadWeather(
    day,
    "partial",
    `${day}T02:43:00+06:00`,
  );
  const [url] = fetch.mock.calls[0].arguments;
  assert.equal(url.origin, "https://api.open-meteo.com");
  assert.equal(url.searchParams.get("timezone"), "Asia/Dhaka");
  assert.equal(url.searchParams.get("start_hour"), midnight);
  assert.equal(url.searchParams.get("end_hour"), `${day}T02:00`);
  assert.equal(url.searchParams.get("latitude").split(",").length, 8);
  assert.equal(weather.length, 8);
  assert.deepEqual(issues, []);
  assert.deepEqual(weather[0], {
    id: "dhaka",
    name: "ঢাকা",
    lat: 23.81,
    lon: 90.41,
    min: 27,
    max: 29,
    rain: 0.6,
  });
});

test("partial retry after midnight includes the final hour of rain and excludes next-day temperatures", async (t) => {
  const time = Array.from(
    { length: 24 },
    (_, hour) => `${day}T${String(hour).padStart(2, "0")}:00`,
  );
  const fetch = mockLocations(
    t,
    eightLocations({
      hourly: {
        time: [...time, nextMidnight, `${tomorrow}T01:00`],
        temperature_2m: [...time.map(() => 26), 45, 50],
        precipitation: [19, ...time.slice(1).map(() => 0), 4, 15],
      },
    }),
  );
  const { weather, issues } = await loadWeather(
    day,
    "partial",
    `${tomorrow}T01:09:00+06:00`,
  );
  assert.equal(
    fetch.mock.calls[0].arguments[0].searchParams.get("end_hour"),
    nextMidnight,
  );
  assert.equal(weather[0].rain, 4);
  assert.equal(weather[0].max, 26);
  assert.deepEqual(issues, []);
});

test("at midnight and before the first complete hour, no weather is assigned", async (t) => {
  const fetch = mockLocations(t, []);
  for (const cutoff of [`${day}T00:00:00+06:00`, `${day}T00:59:59+06:00`]) {
    const { weather, issues } = await loadWeather(day, "partial", cutoff);
    assert.equal(weather.length, 8);
    assert(
      weather.every(
        (place) =>
          place.min === null && place.max === null && place.rain === null,
      ),
    );
    assert.equal(issues.length, 1);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("a missing hour or location nulls only metrics without complete coverage", async (t) => {
  mockLocations(t, [
    {
      hourly: {
        time: [midnight, `${day}T01:00`, `${day}T02:00`],
        temperature_2m: [25, 24, 25],
        precipitation: [0, 0, null],
      },
    },
    {
      location_id: 2,
      hourly: {
        time: [`${day}T01:00`, `${day}T02:00`],
        temperature_2m: [24, 25],
        precipitation: [0, 0],
      },
    },
  ]);
  const { weather, issues } = await loadWeather(
    day,
    "partial",
    `${day}T02:43:00+06:00`,
  );
  assert.deepEqual(
    weather.map(({ min, max, rain }) => [min, max, rain]),
    [
      [24, 25, null],
      [null, null, null],
      [null, null, 0],
      [null, null, null],
      [null, null, null],
      [null, null, null],
      [null, null, null],
      [null, null, null],
    ],
  );
  assert.equal(issues.length, 8);
});

test("full weather uses the archive ECMWF IFS daily values for the requested date", async (t) => {
  const fetch = mockLocations(
    t,
    eightLocations({
      daily: {
        time: [day, tomorrow],
        temperature_2m_min: [24, 23],
        temperature_2m_max: [null, 31],
        precipitation_sum: [0, 9],
      },
    }),
  );
  const { weather, issues } = await loadWeather(
    day,
    "full",
    `${tomorrow}T00:00:00+06:00`,
  );
  const [url] = fetch.mock.calls[0].arguments;
  assert.equal(
    url.href.split("?")[0],
    "https://archive-api.open-meteo.com/v1/archive",
  );
  assert.equal(url.searchParams.get("models"), "ecmwf_ifs");
  assert.equal(url.searchParams.get("start_date"), day);
  assert.equal(url.searchParams.get("end_date"), day);
  assert(
    weather.every(
      (place) => place.min === 24 && place.max === null && place.rain === 0,
    ),
  );
  assert.equal(issues.length, 8);
});

test("Open-Meteo request failure leaves eight clickable points with unavailable metrics", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("Too many requests", { status: 429 }),
  );
  const { weather, issues } = await loadWeather(
    day,
    "full",
    `${tomorrow}T00:00:00+06:00`,
  );
  assert.equal(weather.length, 8);
  assert(
    weather.every(
      (place) =>
        place.min === null && place.max === null && place.rain === null,
    ),
  );
  assert.equal(issues.length, 1);
  assert.match(issues[0], /HTTP 429/);
});
