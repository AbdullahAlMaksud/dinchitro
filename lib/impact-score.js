// A score measures benefit to people: zero is severe harm, 100 is strong benefit.
export function verifiedScore(impact, score) {
  if (!Number.isInteger(score) || score < 0 || score > 100) return null;
  if (impact === "negative" && score < 50) return score;
  if (impact === "positive" && score > 50) return score;
  return impact === "mixed" ? score : null;
}
