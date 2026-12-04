import test from "node:test";
import assert from "node:assert/strict";
import {
  processArticles,
  validateCandidate,
  mergeEvent,
  shouldReplace,
} from "../scripts/events.mjs";
const day = "2026-12-03",
  a = {
    title: "চিকিৎসা সেবা চালু",
    text: "হাসপাতালে আজ থেকে চিকিৎসা সেবা চালু হয়েছে।",
    url: "https://example.org/a",
    publisher: "ক",
  },
  base = {
    day,
    title: "সেবা চালু",
    reason: "রোগীরা সেবা পাচ্ছেন",
    tier: "major_benefit",
    district: "dhaka",
    national: false,
    evidence: [{ index: 0, quote: "চিকিৎসা সেবা চালু" }],
  };
const verify = (c) => validateCandidate(c, [a], day, [{ id: "dhaka" }], [], []);
test("verified source and district, no invented point", () => {
  const e = verify(base);
  assert.equal(e.point, null);
  assert.equal(e.sources[0].url, a.url);
  assert.equal(verify({ ...base, day: "2026-12-02" }), null);
  assert.equal(
    verify({ ...base, evidence: [{ index: 2, quote: "চিকিৎসা সেবা চালু" }] }),
    null,
  );
  assert.equal(verify({ ...base, district: "imaginary" }), null);
});
test("repeated article updates a single event, uncertainty has no score", () => {
  const e = verify(base);
  assert.equal(mergeEvent([e], { ...e, score: 81 }).length, 1);
  assert.equal(verify({ ...base, tier: "undetermined" }).score, null);
});
test("verified outcome controls both score and label even if a model invents a number", () => {
  const event = verify({ ...base, tier: "critical_loss", impact: "positive", score: 80 });
  assert.equal(event.impact, "negative");
  assert.equal(event.score, 5);
  assert.equal(verify({ ...base, tier: "two_sided" }).score, null);
  assert.equal(verify({ ...base, tier: "lifesaving" }).score, 95);
  assert.equal(verify({ ...base, tier: "imaginary" }), null);
  assert.equal(verify({ ...base, tier: "constructor" }), null);
});
test("late partial cannot override a full edition", () =>
  assert.equal(
    shouldReplace(
      { stage: "full", cutoff: "2026-12-03", updated: "2026-12-04" },
      { stage: "partial", cutoff: "2026-12-03", updated: "2026-12-05" },
    ),
    false,
  ));
test("Workers AI chat completion results survive extraction and independent verification", async (t) => {
  const replies = [{ events: [base] }, { approved: [0] }];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      result: {
        choices: [{ message: { content: JSON.stringify(replies.shift()) } }],
      },
    }),
  );
  const result = await processArticles(
    [a],
    day,
    [{ id: "dhaka", bn: "ঢাকা" }],
    [],
    [],
  );
  assert.equal(replies.length, 0);
  assert.deepEqual(result.issues, []);
  assert.equal(result.events[0].sources[0].url, a.url);
});
