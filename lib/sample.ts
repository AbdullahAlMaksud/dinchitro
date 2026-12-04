import {
  dhakaDay,
  places,
  type Log,
  type Impact,
  type NewsEvent,
} from "./atlas";
export function sampleLog(day: string): Log | null {
  const today = dhakaDay(),
    offset = Math.round((Date.parse(today) - Date.parse(day)) / 86400000);
  if (offset < 0 || offset > 6) return null;
  const rows: [
    string | null,
    string,
    string,
    Impact,
    number | null,
    [number, number] | null,
  ][] = [
    [
      "sylhet",
      "চিকিৎসাকেন্দ্রে সেবা চালু",
      "নমুনায় এলাকাবাসী কাছেই চিকিৎসাসেবা পাচ্ছেন।",
      "positive",
      84,
      [24.89, 91.87],
    ],
    [
      "khulna",
      "জলাবদ্ধতায় যাতায়াতে বাধা",
      "নমুনায় বাসিন্দাদের চলাচল ব্যাহত হয়েছে।",
      "negative",
      22,
      null,
    ],
    [
      "dhaka",
      "গণপরিবহনে অতিরিক্ত যাত্রা",
      "যাত্রীদের অপেক্ষার সময় কমেছে।",
      "positive",
      76,
      [23.81, 90.41],
    ],
    [
      "chattogram",
      "সড়ক মেরামতের কাজ",
      "কিছু পথে যাতায়াত সহজ হয়েছে, অন্য পথে সাময়িক ভোগান্তি আছে।",
      "mixed",
      48,
      null,
    ],
    [
      "rajshahi",
      "পানির সরবরাহ ফিরেছে",
      "বাসিন্দারা আবার নিরাপদ পানি পাচ্ছেন।",
      "positive",
      86,
      null,
    ],
    [
      "rangpur",
      "ফসলের ক্ষতির খবর",
      "চাষিদের আয়ের ক্ষতির তথ্য পাওয়া গেছে।",
      "negative",
      15,
      null,
    ],
    [
      null,
      "সেবার নতুন সময়সূচি ঘোষণা",
      "মানুষের ওপর ফল এখনও জানা যায়নি।",
      "unknown",
      null,
      null,
    ],
  ];
  const events: NewsEvent[] = rows
    .filter((_, i) => offset === 0 || i !== offset % 6)
    .map(([district, title, reason, impact, score, point], i) => ({
      id: "demo-" + i,
      title,
      reason,
      impact,
      score,
      district,
      point,
      national: district === null,
      sources: [],
    }));
  const cutoff =
    offset === 0 ? new Date().toISOString() : day + "T23:59:59+06:00";
  return {
    day,
    stage: offset === 0 ? "partial" : "full",
    cutoff,
    updated: cutoff,
    events,
    issues: [],
    weather: places.map(([id, name, lat, lon], i) => ({
      id,
      name,
      lat,
      lon,
      min: 16 + (i % 4),
      max: 24 + ((i + offset) % 7),
      rain: (i + offset) % 4 === 0 ? 8 : 0,
    })),
  };
}
