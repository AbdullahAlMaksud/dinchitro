# Dinchitro — A Daily Map of Bangladesh

Dinchitro (দিনচিত্র) is a public, Bengali-language archive of news and weather in Bangladesh. Pick a date to see where events happened, how they affected people, and what the weather was like across the country's eight divisions. Each news entry links to the original reporting.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-20232a?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-186c50?style=for-the-badge&logo=supabase)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Vercel-Workflow-black?style=for-the-badge&logo=vercel)](https://vercel.com/)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](LICENSE)

**[Open the live archive](https://bangladesh-daily-atlas.vercel.app)**

---

## Table of Contents

- [About](#about)
- [Project Architecture](#project-architecture)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Project Scripts](#project-scripts)
- [Testing](#testing)
- [Environment Configuration](#environment-configuration)
- [Contributing](#contributing)
- [License](#license)
- [Contact](#contact)

---

## About

Anyone can browse today's published edition or revisit an earlier day without signing in. Preliminary editions show the information cutoff so readers can tell how much of the day is covered. The next morning's workflow prepares the full edition. Invited operators can also sign in with Google and start a run for a selected date.

Dinchitro collects links from nine outlets: Prothom Alo, The Daily Star, Naya Diganta, Kaler Kantho, The Business Standard, BBC Bangla, Jugantor, Ittefaq and Ajker Patrika. The portal shows what each source contributed and flags gaps in coverage. [Publisher registry](lib/publishers.json)

---

## Project Architecture

```text
dinchitro/
├── app/            # Next.js portal, calendar, maps, charts and source panels
│   └── api/        # Public editions, invite-only manual runs and cron endpoints
├── lib/            # Impact rubric, weather interpolation and PNG export
├── scripts/        # News collection, AI review, weather, probes and backups
├── workflows/      # Durable edition workflow and publication steps
├── supabase/       # PostgreSQL schema, access policies and signup hook
├── public/         # District boundaries, fonts, logo and attribution
├── tests/          # Scoring, archive access and map tests
├── qa/             # Desktop and mobile browser tests
└── vercel.json     # Production collection schedule
```

**How a day becomes an edition**

1. A scheduled or operator-initiated workflow collects dated article links and requests weather data. The first snapshot makes those links, the weather and source status available while verification continues.
2. Cloudflare Workers AI extracts candidate events in batches. A second AI pass reviews the reported outcomes against source evidence. The collector checks quotations, dates, source references and locations before it accepts an event.
3. Supabase stores the edition with a revision number. Concurrent updates check that revision, and a late preliminary run cannot overwrite a full edition. Readers retrieve a published day through `GET /api/editions/YYYY-MM-DD`. [Edition workflow](workflows/edition.js)

---

## Features

- **Daily news map.** Explore 64 districts. A pin identifies a verified location. When only the district is known, its boundary is highlighted. Stories with national scope appear in a separate view. The sidebar gives the impact assessment and original article links.
- **Human-impact scoring.** The pie chart shows the share of positive, negative, mixed and undetermined events. Flip to the line chart to see how many events received each score. Several articles can support a single event.
- **Weather heatmaps.** Switch between maximum temperature, minimum temperature and rainfall. Eight divisional reference points supply model values. Inverse-distance weighting estimates the field between available points, and the legend gives the units.
- **Shareable editions.** Export the selected news or weather map as a PNG with the date, statistics and attribution.

| Reported outcome for people | Score out of 100 |
| --- | ---: |
| Confirmed death or catastrophic loss | 5 |
| Serious injury, livelihood loss or major disruption to essential services | 20 |
| Documented hardship in daily life | 35 |
| Realized everyday benefit | 65 |
| Major improvement in essential services or livelihoods | 80 |
| Confirmed lifesaving outcome or prevention of catastrophic harm | 95 |

Mixed and undetermined events count toward the day's totals and carry no numeric score. The displayed mean uses only scored events. Its scope is the reporting collected for that day. [Impact rubric](lib/impact-score.js)

---

## Tech Stack

| Component | Technology |
| --- | --- |
| Public portal | Next.js App Router, React, TypeScript and CSS |
| Maps, calendar and export | Leaflet, React Leaflet, GeoJSON, React DayPicker and the Canvas API |
| Collection and verification | Node.js, Cloudflare Workers AI and optional Tavily searches for gaps in geographic coverage |
| Weather | Open-Meteo, with eight reference locations and a shared color scale for web and PNG |
| Database and operator access | Supabase PostgreSQL, row-level security and Google OAuth |
| Hosting and automation | Vercel Functions, Cron and Workflow |
| Development and tests | npm, Node.js test runner, PGlite and Playwright with Chrome |

---

## Getting Started

### Prerequisites

Use Node.js 24 and npm for local development. The local demo includes seven days of synthetic editions and runs without service credentials.

### Local setup

```bash
git clone https://github.com/AbdullahAlMaksud/dinchitro.git
cd dinchitro
npm ci
npm run dev -- --hostname 127.0.0.1
```

[Open the local portal](http://127.0.0.1:3000). To publish real editions, complete the hosted setup under [Environment Configuration](#environment-configuration).

---

## Project Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Build the application and edition workflow for production. |
| `npm start` | Serve a completed production build locally. |
| `npm test` | Run collection, scoring, weather and database access tests. |
| `npm run test:ui` | Run desktop and mobile Playwright checks. |
| `node scripts/probe.mjs` | Check source and weather availability without publishing an edition. |
| `npm run ingest` | Collect and publish an edition to the configured database. |
| `npm run backup -- export PATH` | Export snapshots to a private file outside the repository. |
| `npm run backup -- restore PATH` | Restore missing days while preserving existing editions. |

Snapshot backups cover archive data. Manage OAuth settings and operator permissions separately.

---

## Testing

Run `npm test` for collector, scoring and database checks. For the browser suite, use an installed copy of Google Chrome and start the local demo on the test port in one terminal:

```bash
npm run dev -- --hostname 127.0.0.1 --port 4187
```

In a second terminal, run `npm run test:ui`. Use a demo environment without Supabase credentials so the tests can exercise predictable sample editions. Set `PLAYWRIGHT_BASE_URL` to test another loopback address.

---

## Environment Configuration

Use [.env.example](.env.example) as the template for a local `.env.local`. Configure the same variables in Vercel before building a hosted installation.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser-safe publishable or anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side access for reading and publishing editions and maintaining snapshots |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Workers AI inference |
| `CRON_SECRET` | Authentication for the scheduled endpoints |
| `TAVILY_API_KEY` | Optional targeted web search |

### Hosted setup

1. Apply the [Supabase schema](supabase/schema.sql). Enable Google in Supabase Auth, register the Supabase callback URL in your Google OAuth web client, and configure the portal origin as the Site URL and an allowed redirect.
2. Enable the Before User Created hook for `public.restrict_archive_signup`. Add each operator's Google sign-in address to `public.archive_readers`. Public browsing requires no entry in this table.

   ```sql
   insert into public.archive_readers (email)
   values ('operator@example.org')
   on conflict do nothing;
   ```

3. Deploy using Vercel's Next.js preset. Preliminary runs are scheduled for 10:15, 16:15 and 21:15 Asia/Dhaka. The previous day's full edition is scheduled for 07:15. Actual start times depend on the hosting plan. [Cron configuration](vercel.json)

---

## Contributing

1. Fork the repository and create a branch for your change.
2. Run the checks relevant to your change. Use the browser suite for map, calendar or sidebar changes.
3. Open a pull request describing the change and how you verified it. For a visual change, include a screenshot that shows the affected view.

---

## License

Original application code and documentation are distributed under the [MIT License](LICENSE). Third-party materials retain their own terms.

- **Map data and logo.** District geometry and the boundary-derived logo use Bangladesh Bureau of Statistics and OCHA data via geoBoundaries under CC BY 3.0 IGO. [Sources, adaptations and attribution](public/map-attribution.txt)
- **Fonts.** Noto Serif Bengali and Inter are distributed under the SIL Open Font License. [Noto Serif Bengali notice](public/font/NotoSerifBengali-OFL.txt) · [Inter notice](public/font/Inter-OFL.txt)
- **Reporting and weather.** Original reporting belongs to the respective publishers. Weather data is supplied by Open-Meteo. [Open-Meteo terms](https://open-meteo.com/en/terms)

---

## Contact

**Abdullah Al Maksud**

[Email](mailto:maksud.workspace@gmail.com) · [Website](https://abdullahalmaksud.com) · [LinkedIn](https://linkedin.com/in/AbdullahAlMaksud) · [GitHub](https://github.com/AbdullahAlMaksud)
