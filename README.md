# Dinchitro · দিনচিত্র

Dinchitro is a Bengali-language archive of daily life in Bangladesh as reported by selected news outlets. Choose a date to explore verified events across 64 districts, follow the links to the original reporting, or view weather estimates from eight divisional locations. Today's and past published editions are public. An invitation and Google sign-in are required to start a manual AI run or check its status.

[Hosted portal](https://bangladesh-daily-atlas.vercel.app) · [MIT license](LICENSE)

## Explore an edition

- **News.** A pin marks a verified location. If only the district is known, its boundary carries the impact color. National stories have a separate view. Select an event to read its headline, assessment and source links in the map sidebar.
- **Impact.** A pie chart shows each category’s share of the day’s verified events. Flip it to see how many events received each score. The mean includes only scored events. Multiple articles can support one event.
- **Weather.** Choose maximum temperature, minimum temperature or rainfall. The continuous field estimates values between available model locations using inverse-distance weighting. The scale above the map gives the units. Equal readings produce a uniform field.
- **Sharing.** Export the news or weather map as a PNG with the edition date, statistics and attribution. Preliminary editions show their information cutoff.

## Run the local demo

Use Node.js 24 and npm. A clean checkout serves seven days of synthetic data on the loopback address without service credentials.

```sh
git clone https://github.com/AbdullahAlMaksud/dinchitro.git
cd dinchitro
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [the local portal](http://127.0.0.1:3000). To work with real editions, configure the services below and restart the app.

## How an edition is produced

1. A scheduled or reader-initiated Vercel Workflow collects dated article links and requests weather from Open-Meteo. It publishes an initial snapshot with source status, links and weather.
2. Cloudflare Workers AI extracts candidate events in batches. A second review checks the reported outcome against source evidence. The collector validates quoted evidence, the date, source references and locations before publishing. Optional Tavily searches look for gaps in geographic coverage.
3. Supabase stores a versioned daily snapshot. Concurrent updates check the revision. A late preliminary run cannot replace a full edition. The portal shows source failures alongside the day's coverage.

The nine configured outlets are Prothom Alo, The Daily Star, Naya Diganta, Kaler Kantho, The Business Standard, BBC Bangla, Jugantor, Ittefaq and Ajker Patrika. See the [publisher registry](lib/publishers.json).

### Interpreting impact

Higher scores indicate greater benefit to people. The daily mean describes scored events in the archive. Publisher coverage affects which events enter the sample.

| Reported outcome | Score out of 100 |
| --- | ---: |
| Confirmed death or catastrophic loss | 5 |
| Serious injury, livelihood loss or major disruption to essential services | 20 |
| Documented hardship in daily life | 35 |
| Realized everyday benefit | 65 |
| Major improvement in essential services or livelihoods | 80 |
| Confirmed lifesaving outcome or prevention of catastrophic harm | 95 |

Mixed and undetermined events appear in counts and percentages and carry no numeric score. Colors and scores come from the same [impact rubric](lib/impact-score.js).

## Configure a hosted archive

The frontend uses Next.js, React, TypeScript and Leaflet. The collector runs on Node.js. Vercel hosts the web app, cron routes and durable workflow. Supabase provides PostgreSQL, row-level security and Google authentication.

1. Create a Supabase project and apply the [database schema](supabase/schema.sql). Enable Google in Supabase Auth. Configure a Google OAuth web client with the callback URL shown by Supabase, and set the portal origin as the Site URL and allowed redirect. Enable the Before User Created hook for `public.restrict_archive_signup`.
2. For each person authorized to run the AI manually, add their Google sign-in address to `public.archive_readers`. For example, run `insert into public.archive_readers(email) values ('reader@example.org') on conflict do nothing;` in the SQL editor. Visitors read published editions through the read-only `GET /api/editions/YYYY-MM-DD` endpoint without an account. The membership table and raw database snapshots remain access-controlled.
3. Use [.env.example](.env.example) as the template for a local `.env.local`. Set the corresponding production variables on Vercel before building.
4. Deploy with the Next.js preset. The [cron configuration](vercel.json) requests preliminary editions at 10:15, 16:15 and 21:15 Asia/Dhaka and the previous day's full edition at 07:15. Actual start times depend on the hosting plan. An invited reader can also select a date and use the AI run button. The workflow continues after the tab closes.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL for the portal and workflow |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser-safe publishable or anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side archive publication and maintenance |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Workers AI inference |
| `CRON_SECRET` | Authentication for scheduled runs |
| `TAVILY_API_KEY` | Optional targeted search when geographic coverage is sparse |

## Testing and operations

| Command | Purpose |
| --- | --- |
| `npm test` | Test collection, scoring, weather and database access |
| `npm run build` | Build the production app and workflow |
| `npm run test:ui` | Run desktop and mobile Playwright checks with installed Chrome |
| `node scripts/probe.mjs` | Check source and weather availability without writing an edition |
| `npm run ingest` | Run the collector and publish to the configured database |
| `npm run backup -- export PATH` | Export archive snapshots to a private file outside the repository |
| `npm run backup -- restore PATH` | Restore missing days, preserving existing editions |

For browser tests, start a local demo without Supabase credentials using `npm run dev -- --hostname 127.0.0.1 --port 4187`, then run `npm run test:ui` in a second terminal. Set `PLAYWRIGHT_BASE_URL` to use another loopback address. Manage OAuth settings and reader permissions separately from snapshot backups.

## License and attribution

Original application code and documentation are available under the [MIT License](LICENSE). Third-party assets and external content retain their own terms.

- District geometry and the boundary-derived logo use Bangladesh Bureau of Statistics and OCHA data via geoBoundaries under CC BY 3.0 IGO. Changes and upstream sources are recorded in the [map attribution](public/map-attribution.txt).
- The bundled Bengali and Latin fonts use the SIL Open Font License. See the notices for [Noto Serif Bengali](public/font/NotoSerifBengali-OFL.txt) and [Inter](public/font/Inter-OFL.txt).
- News reports belong to their respective publishers. Editions link to the originals. Weather values come from [Open-Meteo](https://open-meteo.com/en/terms). Check its usage terms when operating your own instance.
