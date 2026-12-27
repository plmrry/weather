# weather

## Turborepo

This Next.js app runs in Turborepo's single-package mode; no monorepo layout is required.

```sh
corepack pnpm exec turbo run dev
corepack pnpm exec turbo run build
```

Turbo caches production builds but not the development server. The existing `pnpm dev`, `pnpm build`, and `pnpm start` commands still run Next.js directly.

Production prerendering requires valid AI Gateway credentials (`AI_GATEWAY_API_KEY` or `VERCEL_OIDC_TOKEN`).

## Raw radar explorer

`/v3` shows raw NEXRAD Level II data. The browser downloads each scan straight from the public `unidata-nexrad-level2` archive and decodes it in workers, so no radar data passes through the server.

- `src/nexrad` is the shared layer: bzip2, record and radial decoding, beam geometry and the archive listing. It runs in browser workers and in Node.
- `src/app/(v3)/v3/[stationCode]` holds the explorer and its views.
- `src/app/(v3)/v3/explanations.ts` holds the text behind the small info buttons.
- `src/workflows/find-patterns.ts` reads the lowest sweeps of every radar and keeps the interesting ones. The `find-patterns` schedule in `vercel.ts` starts it every day at 5 PM Eastern in production, through a private queue consumer at `/api/find-patterns`. The home page reads the latest report from the Runtime Cache.

## Daily radials run

The `process-radials` schedule in `vercel.ts` starts `radialsWorkflow` every day at 5 PM Eastern in production, on the newest scan from KTLX. Nothing else starts it, because every run costs money. The scan's `/v2` page shows the log of that run.

Schedules are active in production only. To run one now, use `vercel schedules invoke find-patterns` or `vercel schedules invoke process-radials`.
