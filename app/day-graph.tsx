import { impactRubric } from "../lib/impact-score.js";
import {
  bn,
  colors,
  counts,
  label,
  places,
  type Impact,
  type Boundaries,
  type Log,
} from "../lib/atlas";

export default function DayGraph({
  log,
  geo,
  select,
}: {
  select: (id: string) => void;
  log: Log | null;
  geo: Boundaries | null;
}) {
  const districts = new Map(
    geo?.features.map((f) => [
      f.properties.id,
      f.properties.division.toLowerCase(),
    ]),
  );
  const rows = [
    ...places.map(([id, name]) => ({
      id,
      name,
      events:
        log?.events.filter(
          (e) => !e.national && e.district && districts.get(e.district) === id,
        ) ?? [],
    })),
    {
      id: "national",
      name: "জাতীয়",
      events: log?.events.filter((e) => e.national) ?? [],
    },
  ];
  const max = Math.max(1, ...rows.map((row) => row.events.length));
  const scores =
    log?.events.flatMap((e) =>
      e.score === null || e.impact === "unknown" ? [] : [e.score],
    ) ?? [];
  const keys = Object.keys(label) as Impact[];
  return (
    <section className="panel day-graph" aria-labelledby="graph-title">
      <h2 id="graph-title">সংবাদে বাংলাদেশের পরিস্থিতি</h2>
      {!log || !geo ? (
        <p>
          {log
            ? "সীমানার তথ্য লোড হচ্ছে…"
            : "এই দিনের গ্রাফের জন্য লগ পাওয়া যায়নি।"}
        </p>
      ) : (
        <>
          <p>
            {bn(log.events.length)}টি নথিভুক্ত ঘটনার মধ্যে {bn(scores.length)}টির
            প্রভাবের স্কোর আছে।{" "}
            {scores.length > 0 && (
              <>
                গড় স্কোর{" "}
                <strong>
                  {bn(scores.reduce((a, b) => a + b, 0) / scores.length)} / ১০০
                </strong>
                ।
              </>
            )}
          </p>
          <details className="score-guide">
            <summary>প্রভাবের স্কোর কীভাবে পড়বেন</summary>
            <ul>{Object.values(impactRubric).map((row) => (
              <li key={row.label}>{row.score === null ? "স্কোর নেই" : bn(row.score) + "/১০০"} · {row.label}</li>
            ))}</ul>
            <p>দিনের গড়ে সংখ্যাগত স্কোর পাওয়া প্রতিটি ঘটনা একবার করে ধরা হয়।</p>
          </details>
          <figure>
            <figcaption>বিভাগ ও জাতীয় পর্যায়ে নথিভুক্ত ঘটনার সংখ্যা</figcaption>
            <ul className="graph-key">
              {keys.map((k) => (
                <li key={k}>
                  <i style={{ background: colors[k] }} />
                  {label[k]}
                </li>
              ))}
            </ul>
            <ul className="graph-bars">
              {rows.map(({ id, name, events }) => {
                const totals = counts(events);
                const description = keys
                  .map((k) => label[k] + " " + bn(totals[k]))
                  .join(" · ");
                return (
                  <li
                    key={name}
                    aria-label={name + " · " + description}
                    title={description}
                  >
                    <button
                      onClick={() => select(id)}
                      className="graph-select"
                      aria-label={name + " · " + description}
                    >
                      <span>{name}</span>
                      <span className="graph-track">
                        {keys.map((k) => (
                          <i
                            key={k}
                            style={{
                              background: colors[k],
                              width: (totals[k] / max) * 100 + "%",
                            }}
                          />
                        ))}
                      </span>
                      <b>{bn(events.length)}</b>
                    </button>
                  </li>
                );
              })}
            </ul>
          </figure>
          <small>
            প্রতিটি ঘটনা একবার গণনা করা হয়েছে। শূন্য মানে ঐ দিনের লগে ঐ অঞ্চলের কোনো
            ঘটনা নেই।
          </small>
        </>
      )}
    </section>
  );
}
