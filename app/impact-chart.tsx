import { useState } from "react";
import {
  bn,
  colors,
  counts,
  label,
  type Impact,
  type NewsEvent,
} from "../lib/atlas";
import { impactRubric } from "../lib/impact-score.js";

const impacts = Object.keys(label) as Impact[];
const rubricScores = Object.values(impactRubric).flatMap((row) =>
  row.score === null ? [] : [row.score],
);

export default function ImpactChart({ events }: { events: NewsEvent[] }) {
  const [line, setLine] = useState(false);
  const totals = counts(events);
  const scores = events.flatMap((e) => (e.score === null ? [] : [e.score]));
  const average = scores.length
    ? bn(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;
  const bins = [...new Set([...rubricScores, ...scores])]
    .sort((a, b) => a - b)
    .map((score) => ({
      score,
      count: scores.filter((s) => s === score).length,
    }));
  const peak = Math.max(1, ...bins.map((b) => b.count));
  const x = (score: number) => 22 + score * 2.36;
  const y = (count: number) => 80 - (count / peak) * 56;
  let end = 0;
  const slices = impacts
    .filter((k) => totals[k])
    .map((k) => {
      const start = end;
      end += (100 * totals[k]) / events.length;
      return colors[k] + " " + start + "% " + end + "%";
    });
  return (
    <section className="impact-chart" aria-label="সারা দিনের সংবাদচিত্র">
      <div className="impact-chart-head">
        <h3>সারা দিনের সংবাদচিত্র</h3>
        {events.length > 0 && (
          <button
            type="button"
            aria-pressed={line}
            onClick={() => setLine(!line)}
          >
            {line ? "পাই চার্ট দেখুন" : "লাইন চার্ট দেখুন"}{" "}
            <span aria-hidden="true">↻</span>
          </button>
        )}
      </div>
      {!events.length ? (
        <p>এই দিনে যাচাইকৃত ঘটনা পাওয়া যায়নি।</p>
      ) : (
        <>
          <p>
            {bn(events.length)}টি যাচাইকৃত ঘটনা ·{" "}
            {average === null ? (
              "সংখ্যাগত স্কোর নেই"
            ) : (
              <>
                গড় <strong>{average}/১০০</strong> ({bn(scores.length)}টি ঘটনা)
              </>
            )}
          </p>
          <div className="impact-face" key={line ? "line" : "pie"}>
            {line ? (
              scores.length ? (
                <figure className="impact-line">
                  <figcaption>স্কোর অনুযায়ী ঘটনার সংখ্যা</figcaption>
                  <svg
                    viewBox="0 0 280 106"
                    role="img"
                    aria-label={bins
                      .map(
                        (b) =>
                          bn(b.score) + " স্কোরে " + bn(b.count) + "টি ঘটনা",
                      )
                      .join(", ")}
                  >
                    <path
                      d="M22 24H260 M22 80H260"
                      stroke="#c6cec9"
                      fill="none"
                    />
                    <text x="14" y="28" textAnchor="end">
                      {bn(peak)}
                    </text>
                    <text x="14" y="84" textAnchor="end">
                      ০
                    </text>
                    <polyline
                      points={bins
                        .map((b) => x(b.score) + "," + y(b.count))
                        .join(" ")}
                      fill="none"
                      stroke="#324b4b"
                      strokeWidth="2.5"
                    />
                    {bins.map((b) => (
                      <g key={b.score}>
                        <circle
                          cx={x(b.score)}
                          cy={y(b.count)}
                          r="4"
                          fill={
                            b.score < 50 ? colors.negative : colors.positive
                          }
                        >
                          <title>
                            {bn(b.score)} স্কোর · {bn(b.count)}টি ঘটনা
                          </title>
                        </circle>
                        {b.count > 0 && (
                          <text
                            x={x(b.score)}
                            y={y(b.count) - 7}
                            textAnchor="middle"
                          >
                            {bn(b.count)}
                          </text>
                        )}
                        <text x={x(b.score)} y="101" textAnchor="middle">
                          {bn(b.score)}
                        </text>
                      </g>
                    ))}
                  </svg>
                </figure>
              ) : (
                <p>এই দিনের কোনো ঘটনার সংখ্যাগত স্কোর নেই।</p>
              )
            ) : (
              <div className="impact-pie-view">
                <div
                  className="impact-pie"
                  aria-hidden="true"
                  style={{
                    background: "conic-gradient(" + slices.join(",") + ")",
                  }}
                />
                <ul>
                  {impacts.map((k) => (
                    <li key={k}>
                      <i style={{ backgroundColor: colors[k] }} />
                      {label[k]}
                      <strong>{bn((100 * totals[k]) / events.length)}%</strong>
                      <span>({bn(totals[k])})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
