# Deployment

## Web (Vercel)

The site and the API are deployed by Vercel on every push to `main`.

**Project settings** (Vercel → Project → Settings → General):

| Setting | Value |
| --- | --- |
| Root Directory | `apps/web` |
| Include files outside the root directory in the Build Step | **Enabled** (needed for `yarn.lock` and `.yarn/` at the repo root) |
| Framework | Next.js (auto-detected) |
| Install command | `yarn workspaces focus @envly/web` (installs only the web app, not Expo), set in `apps/web/vercel.json` |
| Build command | `yarn build` → `prisma generate && next build`, set in `apps/web/vercel.json` |
| Functions region | `fra1`, set in `apps/web/vercel.json` (same region as the database) |

> ⚠️ Since the move to `apps/`, **Root Directory must be `apps/web`**, otherwise the build fails.
>
> Yarn: Vercel's own `yarn` is Yarn 1, which ignores `.yarnrc.yml`. So `vercel.json` runs `apps/web/scripts/vercel-yarn.sh`, which calls the pinned Yarn 4 (`.yarn/releases`). When upgrading Yarn (`yarn set version`), update the path in that script. Leave the Install/Build overrides in the dashboard **empty** so `vercel.json` applies.

### Environment variables

Set them in Vercel → Settings → Environment Variables. The full list, with comments, is in [`apps/web/.env.example`](../apps/web/.env.example).

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon pooled connection string |
| `NEXTAUTH_URL` | yes | `https://www.envly.fr` |
| `NEXTAUTH_SECRET` | yes | Also signs the mobile JWTs: rotating it signs everyone out |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | yes | Google sign-in |
| `CLOUDINARY_*` | yes | Image uploads |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | yes | Outgoing emails (password reset, reports) sent from envly.contact@gmail.com with a Google app password |
| `DIRECT_DATABASE_URL` | no | Non-pooled URL for migrations (derived automatically otherwise) |
| `AMAZON_AFFILIATE_TAG`, `AWIN_PUBLISHER_ID` | no | Affiliate links |
| `WEBSHARE_PROXY_URL` | no | Proxy for shops that block the scraper |

## Database migrations

Migrations are **not** run by the Vercel build. Apply them from your machine, before pushing code that needs them:

```bash
yarn db:migrate        # development: create + apply a new migration
yarn db:deploy         # apply pending migrations to the database in apps/web/.env
yarn db:status         # check what is applied

# Wish photo sizes (Wish.imageWidth/imageHeight) are set on upload. To fill rows that lack them:
yarn workspace @envly/web db:backfill-images           # dry run
yarn workspace @envly/web db:backfill-images --write   # save
```

Rules:
- Prefer **additive** migrations (new tables/columns); deploy the migration first, then the code.
- Migrations use Neon's **direct** connection (see `apps/web/prisma.config.ts`). Through the pooler, Prisma's advisory lock can get stuck.

## Mobile

See [mobile.md](mobile.md). Release builds always talk to `https://www.envly.fr`.

## Chrome extension

See [extension.md](extension.md).

## Affiliate links

Every product click (website and app) goes through `/api/go?url=…`, which only redirects to URLs that exist on a wish (no open redirect), rewrites them with `apps/web/src/lib/affiliate.ts` and counts the click (`AffiliateClick`, anonymous: shop domain + network).

| Variable | Network | Value |
| --- | --- | --- |
| `AMAZON_AFFILIATE_TAG` | Amazon Partenaires | your tag, e.g. `envly-21` |
| `AWIN_PUBLISHER_ID` | Awin | your publisher id |
| `AWIN_MERCHANTS` | Awin | accepted merchants, `fnac.com:12345,darty.com:6789` (domain:advertiserId) |
| `SKIMLINKS_ID` | Skimlinks | publisher id, catch-all for every other shop |

Order: Amazon, then Awin merchants, then Skimlinks, else the plain link. Change a variable in Vercel and redeploy, no code change.

Clicks per shop over the last 30 days (Prisma Studio or `psql`):

```sql
select domain, network, count(*) as clicks
from "AffiliateClick"
where "createdAt" > now() - interval '30 days'
group by 1, 2 order by 3 desc limit 30;
```

Shops with many clicks and `network = 'none'` are the next merchants to apply for on Awin.

The legal notice (`AFFILIATE_DISCLOSURE`, same text in `apps/web/src/lib/` and `apps/mobile/src/lib/`) is shown in the website footer, on the gift-ideas pages, in the app's account screen and Discover screen, and in `privacy.html`.
