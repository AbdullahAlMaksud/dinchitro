import test from "node:test";
import assert from "node:assert/strict";
import {
  weatherColor,
  weatherSampler,
  weatherStops,
  noWeatherColor,
} from "../lib/weather-heat.ts";

test("the field respects station values, missing readings and a uniformly dry day", () => {
  const samples = [
    { lat: 24, lon: 90, max: 20, rain: 0 },
    { lat: 24, lon: 92, max: 30, rain: 0 },
    { lat: 24, lon: 91, max: null, rain: null },
  ];
  const sample = weatherSampler(samples, "max");
  assert.equal(sample(24, 90), 20);
  assert.equal(sample(24, 92), 30);
  assert.ok(Math.abs(sample(24, 91) - 25) < 1e-9);
  assert.equal(weatherSampler(samples, "rain")(23, 91), 0);
  assert.equal(weatherSampler([], "min")(24, 90), null);
  assert.equal(weatherColor(null, "rain"), noWeatherColor);
  for (const metric of ["rain", "min", "max"])
    for (const [value, color] of weatherStops(metric))
      assert.equal(weatherColor(value, metric), color);
});
