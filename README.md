# Food order for one evening

Guests pick their food on their phone, the organiser gets one merged order to read out or send to the restaurant. One Cloudflare Worker serves the pages and the API, a D1 database holds people, orders and settings.

* `/` is for the guests. One link for everybody, they type their name and the browser remembers them for 60 days
* `/#CODE` is somebody's own link, for coming back in another browser. Guests see the code after ordering and can type it on the first page, the organiser finds the link under "Mehr" next to the name
* `/orga` is for the organiser

## Run it on your machine

Needs Node 24 or newer.

```
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Open http://localhost:8787/orga and log in with the secret from `.dev.vars`. The local database has nothing to do with the real one.

| Command | What it does |
|---|---|
| `npm test` | Tests for the merged order, prices, limits, API and pictures |
| `npm run check` | Type check |
| `npm run e2e` | The whole evening in a real browser, screenshots land in `e2e/out`. Add `-- webkit` for Safari's engine. Needs `npx playwright install chromium webkit` once |
| `npm run overview -- <folder>` | One page with the pictures of all dishes |

## Deploy

The first time:

1. `npx wrangler login`
2. `npx wrangler d1 create mahlzeit --jurisdiction eu` and put the `database_id` it prints into `wrangler.jsonc`
3. `npm run secret -- https://<host>`
4. Write your mail address into `support-mail.txt`. It ends up at the bottom of the guest page, git ignores the file. Without it there is no such line
5. `npm run deploy`

After that `npm run deploy` is enough. It builds, updates the database and publishes.

## Organiser secret

`npm run secret -- https://<host>` makes a new one, stores it as the Worker secret `ORGA_SECRET` and writes your login link to `orga-link.txt`. Keep that file to yourself, git ignores it. A new secret ends every login, yours and those of the guests. Their links keep working.

## After the event

`npm run wipe` deletes all people, codes and orders. Cloudflare keeps restore points of a D1 database for 7 days on the free plan and 30 days on the paid one, so to remove everything for good, delete the Worker and the database:

```
npx wrangler delete
npx wrangler d1 delete mahlzeit
```

## Where things are

| File | |
|---|---|
| `food-menu/menu.json` | All dishes, prices and options |
| `src/shared/limits.ts` | All limits: items and price per order, names in total and per browser |
| `src/shared/example.ts` | The invented order the organiser can look at |
| `src/shared/deadline.ts` | The deadline, always in German time |
| `src/shared/merge.ts` | Turns all orders into one, tested in `test/merge.test.ts` |
| `src/shared/order.ts` | Checks an order and calculates its price, used by page and server |
| `src/worker/` | API, login and the brake for wrong codes |
| `src/web/` | The two pages |
| `src/art/` | The drawings. `dish.ts` decides what goes into which picture |
| `migrations/` | Database schema |
