import { runEdition } from "../workflows/edition.js";
const now = new Date(),
  stage = process.env.ARCHIVE_STAGE || "partial";
const day =
  process.env.ARCHIVE_DAY ||
  new Date(now.getTime() + 21600000 - (stage === "full" ? 86400000 : 0))
    .toISOString()
    .slice(0, 10);
console.log(JSON.stringify(await runEdition(day, stage, now.toISOString())));
