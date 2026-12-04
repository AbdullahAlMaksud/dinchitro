// Public news sitemaps for this private, noncommercial pilot. Page evidence is
// transient; the archive keeps the original URL and its own event description.
import publishers from "../lib/publishers.json" with { type: "json" };
const places = {
  Barishal: "বরিশাল",
  Chattogram: "চট্টগ্রাম",
  Dhaka: "ঢাকা",
  Khulna: "খুলনা",
  Mymensingh: "ময়মনসিংহ",
  Rajshahi: "রাজশাহী",
  Rangpur: "রংপুর",
  Sylhet: "সিলেট",
};
const agent = "BangladeshDailyAtlas";
const articleLimit = 12;

function timeWindow(day, cutoff) {
  const until = new Date(cutoff).getTime();
  const start = Date.parse(day + "T00:00:00+06:00");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(start) ||
    new Date(start + 21600000).toISOString().slice(0, 10) !== day ||
    !Number.isFinite(until) ||
    until < start
  )
    throw new Error("Invalid source collection window");
  return { start, until };
}

function decode(text) {
  return text.replace(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
    (match, token) => {
      if (token[0] !== "#")
        return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[
          token.toLowerCase()
        ];
      const n = /^#x/i.test(token)
        ? parseInt(token.slice(2), 16)
        : Number(token.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    },
  );
}

function plain(value) {
  return decode(
    String(value || "")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function canonical(value, publisher) {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.host !== publisher.host ||
      url.username ||
      url.password
    )
      return null;
    if (publisher.format === "rss") {
      for (const key of ["at_medium", "at_campaign"])
        url.searchParams.delete(key);
    }
    if (
      (publisher.articlePrefix &&
        !url.pathname.startsWith(publisher.articlePrefix)) ||
      url.search ||
      url.pathname === "/" ||
      /\/(?:login|register|api|ajax|cdn-cgi|cgi-bin)(?:\/|$)/i.test(
        url.pathname,
      )
    )
      return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

async function request(url, maxBytes, options = {}) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    redirect: "error",
    ...options,
    headers: {
      "User-Agent": agent + "/1.0 (private noncommercial news archive)",
      ...options.headers,
    },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("HTTP " + response.status);
  }
  if (!response.body) throw new Error("Empty HTTP response");
  const reader = response.body.getReader(),
    chunks = [];
  let count = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    count += value.byteLength;
    if (count > maxBytes) {
      await reader.cancel();
      throw new Error("Response exceeded size limit");
    }
    chunks.push(Buffer.from(value));
  }
  return {
    body: Buffer.concat(chunks).toString("utf8"),
    headers: response.headers,
  };
}

function robotRules(text) {
  const groups = [];
  let group = { agents: [], rules: [] };
  for (const line of text.split(/\r?\n/)) {
    const entry = line.replace(/#.*/, "").match(/^\s*([^:]+):\s*(.*?)\s*$/);
    if (!entry) continue;
    const field = entry[1].trim().toLowerCase(),
      value = entry[2];
    if (field === "user-agent") {
      if (group.rules.length) {
        groups.push(group);
        group = { agents: [], rules: [] };
      }
      group.agents.push(value.toLowerCase());
    } else if (
      group.agents.length &&
      ["allow", "disallow", "content-signal"].includes(field)
    ) {
      group.rules.push({ field, value });
    }
  }
  groups.push(group);
  const specific = groups.filter((g) =>
    g.agents.some((a) => a !== "*" && a && agent.toLowerCase().includes(a)),
  );
  return (
    specific.length ? specific : groups.filter((g) => g.agents.includes("*"))
  ).flatMap((g) => g.rules);
}

function allowed(path, rules) {
  let longest = -1,
    permit = true;
  for (const { field, value } of rules) {
    if (field === "content-signal") {
      if (/(?:^|,)\s*ai-input\s*=\s*no/i.test(value)) return false;
      continue;
    }
    if (!value) continue;
    const exact = value.endsWith("$");
    const pattern = (exact ? value.slice(0, -1) : value)
      .split("*")
      .map((p) => p.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&"))
      .join(".*");
    const length = value.replace(/[*$]/g, "").length;
    if (
      new RegExp("^" + pattern + (exact ? "$" : "")).test(path) &&
      (length > longest || (length === longest && field === "allow"))
    ) {
      longest = length;
      permit = field === "allow";
    }
  }
  return permit;
}

async function loadRules({ host }) {
  try {
    const { body } = await request("https://" + host + "/robots.txt", 256000);
    return robotRules(body);
  } catch (error) {
    if (error.message === "HTTP 404") return [];
    throw new Error("robots.txt: " + error.message);
  }
}

function timestamp(value) {
  return typeof value === "string" &&
    /(?:GMT|UTC|Z|[+-]\d{2}:?\d{2})$/i.test(value.trim())
    ? Date.parse(value)
    : NaN;
}

function entries(xml, publisher, window) {
  const rss = publisher.format === "rss";
  const dated = publisher.format === "dated";
  const complete = rss
    ? /<rss\b[\s\S]*<\/rss>/i
    : /<urlset\b[\s\S]*<\/urlset>/i;
  if (!complete.test(xml)) throw new Error("Publisher feed unavailable");
  const records = rss
    ? /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi
    : /<url(?:\s[^>]*)?>([\s\S]*?)<\/url>/gi;
  const found = new Map();
  for (const [, item] of xml.matchAll(records)) {
    const tag = (name) =>
      plain(
        item.match(
          new RegExp(
            "<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">",
            "i",
          ),
        )?.[1],
      );
    const url = canonical(tag(rss ? "link" : "loc"), publisher);
    const time = timestamp(
      tag(rss ? "pubDate" : dated ? "lastmod" : "news:publication_date"),
    );
    const title = tag(rss ? "title" : "news:title");
    if (
      !url ||
      !Number.isFinite(time) ||
      (!dated && (time < window.start || time > window.until || !title))
    )
      continue;
    if (
      /\/(?:international|world|sports|entertainment|lifestyle|opinion|editorial)\//i.test(
        new URL(url).pathname,
      )
    )
      continue;
    found.set(url, { url, time, title });
  }
  return [...found.values()];
}

function sample(items) {
  const sorted = items.sort((a, b) => a.time - b.time);
  if (sorted.length <= articleLimit) return sorted;
  // Spread the pilot's bounded sample across the entire publication window.
  return Array.from(
    { length: articleLimit },
    (_, i) =>
      sorted[Math.round((i * (sorted.length - 1)) / (articleLimit - 1))],
  );
}

function metadata(html) {
  const values = new Map();
  for (const [tag] of html.matchAll(/<meta\b[^>]+>/gi)) {
    const attrs = Object.fromEntries(
      [...tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)].map((m) => [
        m[1].toLowerCase(),
        decode(m[3] ?? m[4]),
      ]),
    );
    const key = (attrs.property || attrs.name || "").toLowerCase();
    if (key && attrs.content) values.set(key, attrs.content);
  }
  return values;
}

function structuredArticle(html) {
  for (const match of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const parsed = JSON.parse(match[1]);
      const nodes = Array.isArray(parsed)
        ? parsed
        : [
            parsed,
            ...(Array.isArray(parsed?.["@graph"]) ? parsed["@graph"] : []),
          ];
      const article = nodes.find(
        (n) =>
          n &&
          [n["@type"]]
            .flat()
            .some((t) =>
              /^(?:NewsArticle|Article|ReportageNewsArticle)$/.test(t),
            ),
      );
      if (article) return article;
    } catch {
      /* Continue with other independent JSON-LD blocks on this page. */
    }
  }
  return {};
}

function nayaDigantaArticle(html) {
  const title = plain(
    html.match(
      /<h1\b[^>]*class="[^"]*\bentry-title\b[^"]*"[^>]*>([\s\S]*?)<\/h1>/i,
    )?.[1],
  );
  const body =
    html.match(
      /<article\b[^>]*id="post-content"[^>]*>([\s\S]*?)<\/article>/i,
    )?.[1] || "";
  const lead = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => plain(m[1]))
    .find((p) => p.length >= 36);
  const time =
    [...html.matchAll(/<time\b[^>]*>([\s\S]*?)<\/time>/gi)]
      .map((m) => plain(m[1]))
      .find((t) => t.startsWith("প্রকাশ:")) || "";
  const digits = time
    .normalize("NFC")
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  const parts = digits.match(
    /প্রকাশ:\s*(\d{1,2})\s+(\S+)\s+(\d{4}),\s*(\d{1,2}):\s*(\d{2})/,
  );
  if (!title || !lead || !parts) return {};
  const [, day, monthName, year, hour, minute] = parts;
  const months =
    "জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর"
      .normalize("NFC")
      .split(" ");
  const month = months.indexOf(monthName) + 1;
  if (!month) return {};
  const pad = (value) => String(value).padStart(2, "0");
  return {
    "@type": "NewsArticle",
    headline: title,
    description: lead,
    datePublished:
      year +
      "-" +
      pad(month) +
      "-" +
      pad(day) +
      "T" +
      pad(hour) +
      ":" +
      minute +
      ":00+06:00",
  };
}

async function readArticle(item, publisher, rules, window) {
  if (!allowed(new URL(item.url).pathname, rules)) return null;
  const { body, headers } = await request(
    item.url,
    publisher.pageByteLimit ?? 3000000,
  );
  const meta = metadata(body),
    structured = structuredArticle(body);
  const article =
    !structured["@type"] && publisher.host === "dailynayadiganta.com"
      ? nayaDigantaArticle(body)
      : structured;
  const flags = [meta.get("robots"), headers.get("x-robots-tag")].join(",");
  if (
    /noai|nosnippet|max-snippet\s*:\s*0/i.test(flags) ||
    String(article.isAccessibleForFree) === "false"
  )
    return null;
  if (
    !article["@type"] &&
    meta.get("og:type") !== "article" &&
    !meta.has("article:published_time")
  )
    return null;
  const canonicalPage = article.mainEntityOfPage?.["@id"] || meta.get("og:url");
  if (
    canonicalPage &&
    canonical(new URL(canonicalPage, item.url).href, publisher) !== item.url
  )
    return null;
  const modified = timestamp(
    article.dateModified || meta.get("article:modified_time"),
  );
  if (Number.isFinite(modified) && modified > window.until) return null;
  const pageTime = timestamp(
    article.datePublished || meta.get("article:published_time"),
  );
  const time =
    Number.isFinite(pageTime) || publisher.format === "dated"
      ? pageTime
      : item.time;
  const text = plain(
    article.description ||
      meta.get("og:description") ||
      meta.get("description"),
  ).slice(0, 900);
  const title = plain(
    article.headline || meta.get("og:title") || item.title,
  ).slice(0, 300);
  if (
    !title ||
    text.length < 36 ||
    !Number.isFinite(time) ||
    time < window.start ||
    time > window.until
  )
    return null;
  return {
    url: item.url,
    title,
    text,
    publishedAt: new Date(time).toISOString(),
    publisher: publisher.name,
  };
}

async function collectPublisher(publisher, window) {
  const rules = await loadRules(publisher);
  const feedHost = publisher.feedHost || publisher.host;
  const feedRules =
    feedHost === publisher.host ? rules : await loadRules({ host: feedHost });
  if (publisher.articlePrefix && !allowed(publisher.articlePrefix, rules))
    throw new Error("Articles disallowed by publisher");
  let paths = [publisher.map];
  if (publisher.format === "dated") {
    // The publisher groups articles by local publication date.
    const localDate = (t) => new Date(t + 21600000).toISOString().slice(0, 10);
    const first = localDate(window.start);
    const next = localDate(window.start + 86400000);
    paths = [first, next]
      .filter((day) => day <= localDate(window.until))
      .map((day) => publisher.map.replace("{date}", day));
  }
  const articles = [],
    issues = [],
    found = new Map();
  for (const path of paths) {
    if (!allowed(path, feedRules))
      throw new Error("Feed disallowed by publisher");
    try {
      const { body } = await request("https://" + feedHost + path, 4500000);
      for (const item of entries(body, publisher, window))
        found.set(item.url, item);
    } catch (error) {
      issues.push(publisher.name + ": " + error.message);
      if (/HTTP (401|403|429)/.test(error.message)) break;
    }
  }
  const candidates = sample([...found.values()]);
  for (const item of candidates) {
    try {
      const article = await readArticle(item, publisher, rules, window);
      if (article) articles.push(article);
    } catch (error) {
      issues.push(publisher.name + ": " + error.message);
      if (/HTTP (401|403|429)|timeout|fetch failed/i.test(error.message)) break;
    }
  }
  if (candidates.length && !articles.length)
    issues.push(publisher.name + ": no usable original-page evidence");
  if (!candidates.length && !issues.length)
    issues.push(
      publisher.name + ": recent sitemap has no matching items in window",
    );
  return { articles, issues: [...new Set(issues)] };
}

export async function collectSources(day, cutoff) {
  const window = timeWindow(day, cutoff);
  const results = await Promise.allSettled(
    publishers.map((p) => collectPublisher(p, window)),
  );
  const articles = [],
    issues = [],
    reports = [];
  for (const [i, result] of results.entries()) {
    const publisher = publishers[i];
    const batch = result.status === "fulfilled" ? result.value : null;
    const notes = batch ? batch.issues : [String(result.reason.message)];
    const count = batch?.articles.length ?? 0;
    const missing = notes.every((note) =>
      note.includes("no matching items in window"),
    );
    const status =
      notes.length && !missing
        ? count
          ? "partial"
          : "error"
        : count
          ? "ok"
          : "empty";
    reports.push({
      name: publisher.name,
      host: publisher.host,
      status,
      received: count,
      issues: notes,
    });
    if (result.status === "fulfilled") {
      articles.push(...result.value.articles);
      issues.push(...result.value.issues);
    } else issues.push(publishers[i].name + ": " + result.reason.message);
  }
  return { articles, issues, reports };
}

export async function gapSearch(day, division, cutoff) {
  const window = timeWindow(day, cutoff);
  const key = process.env.TAVILY_API_KEY;
  if (!key) return { articles: [], issues: ["Tavily API key unavailable"] };
  if (!Object.hasOwn(places, division)) throw new Error("Unknown division");
  const articles = [],
    issues = [];
  try {
    const result = await request("https://api.tavily.com/search", 500000, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: places[division] + " বিভাগ বাংলাদেশ " + day + " জেলার খবর",
        search_depth: "basic",
        topic: "general",
        country: "bangladesh",
        start_date: day,
        end_date: new Date(window.until + 86400000).toISOString().slice(0, 10),
        include_domains: publishers.map((p) => p.host.replace(/^www\./, "")),
        max_results: 4,
        include_answer: false,
        include_raw_content: false,
        auto_parameters: false,
      }),
    });
    const parsed = JSON.parse(result.body);
    if (!Array.isArray(parsed.results))
      throw new Error("Invalid search response");
    const seen = new Set(),
      policies = new Map();
    for (const hit of parsed.results.slice(0, 4)) {
      const publisher = publishers.find((p) => canonical(hit.url, p));
      if (!publisher) continue;
      const url = canonical(hit.url, publisher);
      if (seen.has(url)) continue;
      seen.add(url);
      try {
        if (!policies.has(publisher.host))
          policies.set(publisher.host, await loadRules(publisher));
        const article = await readArticle(
          { url },
          publisher,
          policies.get(publisher.host),
          window,
        );
        if (article) articles.push(article);
      } catch (error) {
        issues.push(publisher.name + ": " + error.message);
      }
    }
  } catch (error) {
    issues.push("Tavily: " + error.message);
  }
  return { articles, issues: [...new Set(issues)] };
}
