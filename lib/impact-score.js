/** @satisfies {Record<string, {impact: import("./atlas").Impact, score: number | null, label: string}>} */
export const impactRubric = {
  critical_loss: { impact: "negative", score: 5, label: "নিশ্চিত মৃত্যু বা বিপর্যয়কর ক্ষতি" },
  serious_harm: { impact: "negative", score: 20, label: "গুরুতর আঘাত, জীবিকা বা জরুরি সেবার বড় ক্ষতি" },
  hardship: { impact: "negative", score: 35, label: "দৈনন্দিন খরচ, চলাচল বা সেবায় নথিভুক্ত ভোগান্তি" },
  everyday_benefit: { impact: "positive", score: 65, label: "দৈনন্দিন জীবনে বাস্তবে পাওয়া সুবিধা" },
  major_benefit: { impact: "positive", score: 80, label: "প্রয়োজনীয় সেবা বা জীবিকায় বড় উন্নতি" },
  lifesaving: { impact: "positive", score: 95, label: "প্রাণরক্ষা বা বিপর্যয়কর ক্ষতি প্রতিরোধের নিশ্চিত ফল" },
  two_sided: { impact: "mixed", score: null, label: "একই ঘটনায় সুফল ও ক্ষতি দুটিই নথিভুক্ত" },
  undetermined: { impact: "unknown", score: null, label: "মানুষের ওপর ফল এখনও প্রতিষ্ঠিত হয়নি" },
};

export function hasTier(tier) {
  return typeof tier === "string" && Object.hasOwn(impactRubric, tier);
}

/** @returns {{impact: import("./atlas").Impact, score: number | null}} */
export function assessment(tier) {
  const row = hasTier(tier) ? impactRubric[tier] : impactRubric.undetermined;
  return { impact: row.impact, score: row.score };
}
