# weather

## Turborepo

This Next.js app runs in Turborepo's single-package mode; no monorepo layout is required.

```sh
corepack pnpm exec turbo run dev
corepack pnpm exec turbo run build
```

Turbo caches production builds but not the development server. The existing `pnpm dev`, `pnpm build`, and `pnpm start` commands still run Next.js directly.

Production prerendering requires valid AI Gateway credentials (`AI_GATEWAY_API_KEY` or `VERCEL_OIDC_TOKEN`).
