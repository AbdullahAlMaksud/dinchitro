import test from "node:test";
import assert from "node:assert/strict";
import { collectSources, gapSearch } from "./sources.mjs";

const host = "www.ittefaq.com.bd";
const published = "2026-12-04T02:00:00+06:00";
const cutoff = "2026-12-04T07:15:00+06:00";

function entry(url, date = published) {
  return (
    "<url><loc>" +
    url +
    "</loc><news:publication_date>" +
    date +
    "</news:publication_date><news:title>সংবাদ</news:title></url>"
  );
}

function page(url, article = {}) {
  const content = JSON.stringify({
    "@type": "NewsArticle",
    headline: "সেবা আবার চালু হয়েছে",
    description:
      "এটি পরীক্ষার জন্য তৈরি একটি স্থানীয় ঘটনার বিবরণ এবং মূল উৎসের প্রমাণ।",
    datePublished: published,
    mainEntityOfPage: { "@id": url },
    ...article,
  });
  return '<script type="application/ld+json">' + content + "</script>";
}

test("collection admits overnight publications and excludes blocked, off-host, stale and post-cutoff evidence", async (t) => {
  const origin = "https://" + host;
  const requested = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    requested.push(url.href);
    if (url.host !== host) return new Response("", { status: 403 });
    if (url.pathname === "/robots.txt")
      return new Response("User-agent: *\nDisallow: /secret");
    if (url.pathname.endsWith(".xml"))
      return new Response(
        "<urlset>" +
          entry(origin + "/good") +
          entry(origin + "/good") +
          entry(origin + "/secret/story") +
          entry(origin + "/future", "2026-12-04T07:16:00+06:00") +
          entry("https://example.org/story") +
          entry(origin + "/old", "2026-12-02T23:59:59+06:00") +
          entry(origin + "/mismatch") +
          entry(origin + "/updated") +
          "</urlset>",
      );
    if (url.pathname === "/mismatch")
      return new Response(page(origin + "/different"));
    if (url.pathname === "/updated")
      return new Response(
        page(url.href, { dateModified: "2026-12-04T12:00:00+06:00" }),
      );
    return new Response(page(url.href));
  });
  const result = await collectSources("2026-12-03", cutoff);
  assert.deepEqual(
    result.articles.map((a) => a.url),
    [origin + "/good"],
  );
  assert.equal(result.reports.length, 9);
  assert.equal(result.reports.find((r) => r.host === host).received, 1);
  assert.ok(
    result.reports
      .filter((r) => r.host !== host)
      .every((r) => r.status === "error" && r.received === 0),
  );
  assert.ok(result.articles[0].text.includes("মূল উৎস"));
  assert.equal(result.articles[0].publishedAt, "2026-12-03T20:00:00.000Z");
  assert.ok(result.issues.some((i) => i.includes("403")));
  assert.equal(requested.filter((u) => u === origin + "/good").length, 1);
  assert.ok(
    requested.every((u) => !/(?:secret|future|example\.org|\/old$)/.test(u)),
  );
});

test("gap discovery uses one basic call and verifies original publisher pages", async (t) => {
  const original = process.env.TAVILY_API_KEY;
  process.env.TAVILY_API_KEY = "test-only";
  t.after(() => {
    if (original === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = original;
  });
  let searchCalls = 0;
  const story = "https://" + host + "/a";
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    if (url.host === "api.tavily.com") {
      searchCalls++;
      assert.equal(JSON.parse(options.body).search_depth, "basic");
      return Response.json({
        results: [
          { url: story, content: "UNTRUSTED SNIPPET" },
          { url: story },
          { url: "https://example.org/story" },
        ],
      });
    }
    assert.equal(url.host, host);
    return new Response(
      url.pathname === "/robots.txt"
        ? "User-agent: *\nAllow: /"
        : page(url.href),
    );
  });
  const result = await gapSearch("2026-12-03", "Sylhet", cutoff);
  assert.equal(searchCalls, 1);
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].url, story);
  assert.ok(!result.articles[0].text.includes("UNTRUSTED"));
});

test("RSS uses BBC Bangla article links and dated indexes require the original local publication time", async (t) => {
  const bbc = "https://www.bbc.com/bengali/articles/example";
  const naya = "https://dailynayadiganta.com/post/national/123";
  const requested = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    requested.push(url.href);
    if (
      !["www.bbc.com", "feeds.bbci.co.uk", "dailynayadiganta.com"].includes(
        url.host,
      )
    )
      return new Response("", { status: 403 });
    if (url.pathname === "/robots.txt")
      return new Response("User-agent: *\nAllow: /");
    if (url.host === "feeds.bbci.co.uk")
      return new Response(
        "<rss><channel>" +
          [
            bbc + "?at_medium=RSS&amp;at_campaign=rss",
            bbc,
            "https://www.bbc.com/news/example",
          ]
            .map(
              (link) =>
                "<item><link>" +
                link +
                "</link><title>সংবাদ</title><pubDate>Thu, 03 Dec 2026 20:00:00 GMT</pubDate></item>",
            )
            .join("") +
          "</channel></rss>",
      );
    if (url.href === bbc) return new Response(page(bbc));
    if (url.pathname.startsWith("/sitemap/news/"))
      return new Response(
        "<urlset>" +
          [naya, naya + "4"]
            .map(
              (link) =>
                "<url><loc>" +
                link +
                "</loc><lastmod>2026-12-04T02:00:00+00:00</lastmod></url>",
            )
            .join("") +
          "</urlset>",
      );
    if (url.host === "dailynayadiganta.com")
      return new Response(
        '<meta property="og:url" content="' +
          url.pathname +
          '"><h1 class="entry-title">পরীক্ষার শিরোনাম</h1><time>প্রকাশ: <!-- -->' +
          (url.href === naya ? "৪" : "৫") +
          ' ডিসেম্বর ২০২৬, ০২: ০০</time><article id="post-content"><p>এটি পরীক্ষার জন্য তৈরি একটি স্থানীয় ঘটনার বিবরণ এবং মূল উৎসের প্রমাণ।</p></article>',
      );
    throw Error("unexpected request");
  });
  const result = await collectSources("2026-12-04", cutoff);
  assert.deepEqual(
    result.articles.map((a) => a.url).sort(),
    [bbc, naya].sort(),
  );
  assert.ok(
    result.articles.every((a) => a.publishedAt === "2026-12-03T20:00:00.000Z"),
  );
  assert.equal(requested.filter((link) => link === bbc).length, 1);
  assert.ok(!requested.some((link) => link.includes("/news/example")));
});
