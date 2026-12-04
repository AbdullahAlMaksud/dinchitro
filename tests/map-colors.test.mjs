import assert from "node:assert/strict";
import test from "node:test";
import { colors, districtColor, noNewsColor } from "../lib/atlas.ts";

test("district color reflects known impact categories independently of score and order", () => {
  const fill = (...impacts) => districtColor(impacts.map((impact) => ({ impact, score: 50 })));
  assert.equal(fill(), noNewsColor);
  for (const impact of Object.keys(colors)) assert.equal(fill(impact), colors[impact]);
  assert.notEqual(colors.unknown, noNewsColor);
  assert.equal(fill("positive", "unknown"), colors.positive);
  assert.equal(fill("unknown", "negative"), colors.negative);
  assert.equal(fill("positive", "negative", "positive"), colors.mixed);
  assert.equal(fill("negative", "positive"), colors.mixed);
  assert.equal(fill("mixed", "positive"), colors.mixed);
});
