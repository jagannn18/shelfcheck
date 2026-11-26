# ShelfCheck

Check which nearby pharmacies have reported a medicine in stock, and how recently, before you walk there.

Shoppers in India routinely make a wasted trip to a medical store because there is no way to see shelf stock before leaving home. Most neighbourhood pharmacies publish nothing online, so ShelfCheck does not try to read inventory that does not exist. It builds the signal from short-lived reports by shoppers and store staff, and it is honest about how thin that signal sometimes is.

The product promise is not certainty. It is that you always know who said what, and when.

## How the signal works

A report is a single observation: this brand, at this store, was on the shelf or was not. Reports expire after six hours, so nothing stale ever looks current. Confidence comes from agreement and recency rather than from volume alone.

| What the shopper sees | What it means |
| --- | --- |
| Likely in stock | Enough recent agreement to be worth the walk |
| Reported in stock | One person said so, not yet confirmed |
| Reports disagree | Fresh reports contradict each other, so call first |
| No recent reports | The last report has expired, shown with its age |
| No reports yet | Nobody has checked this shelf |
| Reported out / Likely out | The same two levels, for an empty shelf |

Each report carries a weight of its source multiplied by a recency factor. A shopper counts 1, a staff member 2, and a feed from the store's own inventory system 3, because each can see more than the last. Recency multiplies that by 1 under an hour, 0.6 up to three hours, and 0.3 out to six. A side needs a total weight of 2 to be called "likely", which is why two fresh shoppers or one staff member is enough, while two reports from this morning are not.

When fresh reports contradict each other, ShelfCheck refuses to pick a winner unless one side is more than twice the other. Two reports against one is a coin toss, not a verdict, and the cost of being wrong is a wasted trip.

The full reasoning, including why the thresholds are what they are, is in [docs/stock-rules.md](docs/stock-rules.md).

## Running it locally

You need Node 22.18 or newer and Docker (or any Postgres you already have).

```bash
git clone https://github.com/<your-username>/shelfcheck.git
cd shelfcheck
npm install

cp .env.example .env
# set REPORTER_SALT to a long random string:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

docker compose up -d        # starts Postgres on :5432
npx prisma db push          # creates the tables
npm run db:seed             # loads the sample pharmacies and reports
npm run dev
```

Open http://localhost:3000 and search for "paracetamol". The sample data covers eight invented pharmacies around Indiranagar, Bengaluru, and is arranged so that every status above appears somewhere on the page.

Node 22.18 is the floor because the test suite runs TypeScript sources directly, with no build step and no test framework.

## Commands

```bash
npm run dev         # development server
npm test            # unit tests, no database needed
npm run typecheck   # tsc --noEmit
npm run build       # prisma generate && next build
npm run db:seed     # reload sample data
npm run db:studio   # browse the database
```

## How the code is organised

```
src/lib/stock.ts        the stock engine: what a pile of reports means
src/lib/copy.ts         how a status is worded for a shopper
src/lib/geo.ts          distance and bounding boxes
src/lib/validation.ts   request parsing
src/lib/rateLimit.ts    per-IP request limiting
src/lib/reporter.ts     salted, non-reversible reporter identity
src/lib/availability.ts the only module that talks to both the database and the engine
src/app/api/            route handlers
src/components/         the UI
prisma/                 schema and sample data
tests/                  unit tests for every module above that has no dependencies
```

The modules in `src/lib` that hold judgement — the engine, the wording, the geography, the parsing — import nothing. That is deliberate. It means the rules can be tested exhaustively without a database, a server or a browser, and it is why `npm test` runs in under a second on a clean clone.

## API

```
GET  /api/medicines/search?q=paracetamol
GET  /api/availability?genericId=…&lat=…&lng=…&radiusKm=3&brandId=…
POST /api/reports          { storeId, brandId, status }
GET  /api/health
```

Availability is always served with `Cache-Control: no-store`, because a cached stock answer is a wrong stock answer. Reports from the public API are always recorded as shopper-weighted; staff and store-feed sources are written by trusted server-side jobs only, so nobody can promote their own report by posting a different `source`.

## Abuse and privacy

One person can report the same brand at the same store once every two hours, enforced in the database. Identity is a salted SHA-256 of IP plus user agent, truncated, and the raw IP is never stored. Rotating `REPORTER_SALT` invalidates every hash, which caps how long any identifier stays linkable.

Searching for a medicine can reveal health information, so searches are not logged against an identity. See [docs/privacy-and-compliance.md](docs/privacy-and-compliance.md) before adding analytics.

## Deploying

The app runs anywhere Next.js runs. Vercel plus a hosted Postgres (Neon or Supabase) is the cheapest path: set `DATABASE_URL` and `REPORTER_SALT`, and the build command `npm run build` already runs `prisma generate`.

`DATABASE_URL` has to be present at build time, not just at runtime, because the Prisma client is constructed when a route module is first imported. The build does not need to reach the database, only to have a parseable URL.

Geography uses a bounding-box query plus an exact distance pass in memory rather than PostGIS, so no database extension is needed.

## Before launching this for real

ShelfCheck shows availability only. It does not sell, reserve or order medicines, and that line matters legally.

Medicines under Schedules H, H1 and X of India's Drugs and Cosmetics Rules require a valid prescription, and the rules on online sale of medicines have shifted more than once. Get a lawyer and a pharmacist to review the flow before adding anything that looks like a transaction, and verify each partner store's drug licence before marking it verified. India's Digital Personal Data Protection Act, 2023 applies to anything you collect.

There is also a product risk that no amount of code solves: with too few reports, nothing shows as likely, shoppers stop opening the app, and reports dry up. Launching in one neighbourhood with a handful of stores is the defence. The validation plan that goes with this repo is in [docs/rollout.md](docs/rollout.md).

## Not built yet

Accounts and a pharmacy-side dashboard, a WhatsApp flow for staff to confirm a daily list, a background sweep of expired reports, and a proper shared rate-limit store. The in-memory limiter counts per server instance, so on serverless the effective limit is looser than it looks.

## License

MIT. The pharmacies, brands, manufacturers, phone numbers and reports in the sample data are invented.
