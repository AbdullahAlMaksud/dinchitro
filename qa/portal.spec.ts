import { test, expect } from "@playwright/test";
test("local sample · district geometry, event, weather, calendar and share", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "AI দিয়ে দিনের লগ তৈরি করুন" })).toHaveCount(0);
  const sources = page.getByRole("region", { name: "খবরের উৎস" });
  for (const [name, host] of [
    ["যুগান্তর", "www.jugantor.com"],
    ["ইত্তেফাক", "www.ittefaq.com.bd"],
    ["আজকের পত্রিকা", "www.ajkerpatrika.com"],
    ["প্রথম আলো", "www.prothomalo.com"],
    ["দ্য ডেইলি স্টার", "www.thedailystar.net"],
    ["নয়া দিগন্ত", "dailynayadiganta.com"],
    ["কালের কণ্ঠ", "www.kalerkantho.com"],
    ["দ্য বিজনেস স্ট্যান্ডার্ড", "www.tbsnews.net/bangla"],
    ["বিবিসি বাংলা", "www.bbc.com/bengali"],
  ]) {
    await expect(sources.getByRole("link", { name })).toHaveAttribute(
      "href",
      "https://" + host,
    );
  }
  await expect(
    page.getByRole("heading", { name: "বাংলাদেশের দিনচিত্র" }),
  ).toBeVisible();
  await expect(
    page.locator(".atlas-map path.leaflet-interactive").first(),
  ).toBeVisible();
  expect(
    await page.locator(".atlas-map path.leaflet-interactive").count(),
  ).toBeGreaterThanOrEqual(64);
  const drawer = page.getByRole("region", { name: "মানচিত্রের বিস্তারিত তথ্য" });
  const polygons = page.locator(".leaflet-district-boundaries-pane path");
  await expect(polygons).toHaveCount(64);
  await expect(page.locator(".legend .legend-item")).toHaveCount(5);
  const negative = page.locator('.leaflet-district-boundaries-pane path[fill="#bd483c"]').first();
  await negative.dispatchEvent("mouseover");
  await expect(polygons.last()).toHaveAttribute("stroke-width", "2");
  await expect(polygons.last()).toHaveAttribute("fill", "#bd483c");
  await polygons.last().dispatchEvent("click");
  const pin = page.locator(".leaflet-popup-pane .story-pin");
  await expect(pin.locator(".glass-headline .headline-type")).toHaveText("নেতিবাচক");
  await expect(pin.locator(".headline-title")).toBeVisible();
  await expect(pin.locator(".headline-place")).toContainText("জেলা");
  await expect(page.locator(".map-wrap .map-drawer .event").first()).toBeVisible();
  const chart = drawer.getByRole("region", { name: "সারা দিনের সংবাদচিত্র" });
  await expect(chart.locator(".impact-pie")).toBeVisible();
  await expect(chart).toContainText("৭টি যাচাইকৃত ঘটনা");
  await chart.getByRole("button", { name: /লাইন চার্ট/ }).click();
  await expect(chart.locator("polyline")).toBeVisible();
  await chart.getByRole("button", { name: /পাই চার্ট/ }).click();
  await expect(chart.locator(".impact-pie-view li")).toHaveCount(4);
  await expect(drawer.getByText(/স্কোরের ভিত্তি/).first()).toBeVisible();
  await expect(page.locator(".headline-title")).toHaveCSS("white-space", "nowrap");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  const newsImage = page.waitForEvent("download");
  await page.getByRole("button", { name: "ছবি শেয়ার" }).click();
  expect((await newsImage).suggestedFilename()).toContain("-news-partial.png");
  await page.getByRole("button", { name: "জাতীয় ঘটনা", exact: true }).click();
  await expect(
    drawer.getByRole("heading", { name: "জাতীয় ঘটনা" }),
  ).toBeVisible();
  await expect(page.locator(".map-selection .headline-type")).toHaveText(
    "অনির্ধারিত",
  );
  await expect(pin).toHaveCount(0);
  await page.getByRole("button", { name: "বিস্তারিত বন্ধ করুন" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.locator("main>.detail")).toHaveCount(0);
  const original = (await page
    .locator("button[data-selected-single=true]")
    .getAttribute("data-date"))!;
  const prev = new Date(Date.parse(original) - 86400000)
    .toISOString()
    .slice(0, 10);
  await page.locator('button[data-date="' + prev + '"]').click();
  await expect(
    page.getByRole("heading", { name: "সংবাদে বাংলাদেশের পরিস্থিতি" }),
  ).toBeVisible();
  await expect(page.locator(".graph-bars > li")).toHaveCount(9);
  await page.getByText("প্রভাবের স্কোর কীভাবে পড়বেন").click();
  await expect(page.locator(".score-guide")).toContainText("৫/১০০ · নিশ্চিত মৃত্যু");
  await expect(page.locator(".stage")).toHaveText("পূর্ণ দিনের সংস্করণ");
  await page.getByRole("button", { name: "আবহাওয়া", exact: true }).click();
  await page.getByRole("combobox").selectOption("max");
  await expect(page.locator(".heat-caption")).toContainText("৮টি স্থানের");
  await expect(page.locator(".weather-scale")).toContainText("°সে");
  await expect(polygons.first()).toHaveAttribute("fill", /url\(#weather-field-/);
  const field = page.locator("pattern image");
  const maxField = await field.getAttribute("href");
  await page.getByRole("combobox").selectOption("rain");
  await expect(page.locator(".weather-scale")).toContainText("মিমি");
  await expect(field).not.toHaveAttribute("href", maxField!);
  await page.getByRole("button", { name: "সব স্থান", exact: true }).click();
  await expect(drawer.locator(".event")).toHaveCount(8);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "ছবি শেয়ার" }).click();
  expect((await download).suggestedFilename()).toContain(
    prev + "-weather-full.png",
  );
  await page.goto("/?day=2000-01-01");
  await expect(
    page.getByText("এই তারিখের লগ পাওয়া যায়নি।").first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "ছবি শেয়ার" })).toBeDisabled();
  await expect(sources.getByText("নির্ধারিত উৎস")).toHaveCount(9);
  expect(errors).toEqual([]);
});
