# Pofo

**The simplest, most beautiful, and most affordable client delivery tool for photographers.**

Built for wedding and pre-wedding photographers who need a fast, professional way to deliver photos after a shoot — without Google Drive or bloated platforms.

| | |
|--|--|
| **Marketing** | [www.pofo.work](https://www.pofo.work) |
| **App** | [app.pofo.work](https://app.pofo.work) |
| **Product / founders** | **[PRODUCT.md](./PRODUCT.md)** — single source of truth (start at §0) |

## Core features (live)

- Batch upload (JPEG/PNG/WebP + RAW pairing)
- Private client galleries (`/g/{token}`) — password, expiry, revoke
- Client proofing: **local-first hearts** → **I’m done selecting** (one server sync)
- Photographer export: full gallery or client proof ZIP / filename list
- Studio notes/flags, share analytics, original download window
- Public portfolio (`/s/{slug}`)
- Free → Solo → Pro limits; Stripe Checkout/portal (**test mode** verified)

## Workflow

1. Finish editing photos offline  
2. Create a project and upload  
3. Share a private link (optional password + original download window)  
4. Client picks favorites → **I’m done selecting**  
5. You download the proof ZIP, retouch offline if needed  
6. Publish to portfolio and mark **Final**

## Tech stack

- **Next.js 16** (App Router + Server Actions + **tRPC** `/api/trpc`)
- **Supabase** (Auth + Postgres + Storage; typed `Database` in `src/types/supabase.ts`)
- **tRPC + TanStack Query** (typed client API; see `docs/adr/0002-adopt-trpc.md`)
- **Zod** (Server Action / procedure input validation)
- **Cloudflare R2** (optional scale-up storage)
- **Stripe** (subscriptions — test now, live later)
- **Tailwind CSS + shadcn/ui**
- **Vercel** (deploy on `main`)

## Getting started

```bash
bun install
cp .env.example .env.local
# fill Supabase keys — see supabase/SETUP.md
bun dev
```

Open [http://localhost:3310](http://localhost:3310).

Without Supabase env vars the app runs in **demo mode**.

### Database (required for full product)

See [supabase/SETUP.md](./supabase/SETUP.md) for full SQL order, or:

```bash
./scripts/supabase-apply-schema.sh all
```

Service role key is required on Vercel so client galleries can mint signed image URLs.

### CI / deploy

```bash
bun run verify   # repo checks
bun run ci       # lint + typecheck + build
```

Push to `main` → GitHub Actions + Vercel. See [docs/CI.md](docs/CI.md).

## Status

| Layer | State |
|-------|--------|
| MVP1 + MVP2 features | ✅ shipped on www / app |
| Stripe billing | ✅ **test** E2E verified · ⏸ live keys later |
| Client thumbs | ✅ browser canvas on upload (server Sharp off for go-live) |
| Validation | ⬜ wedding-scale dry-run + design partners |

Detail: **[PRODUCT.md](./PRODUCT.md)** (§0 founders · §6 MVP2 status).

## Docs

| Doc | Use |
|-----|-----|
| **[PRODUCT.md](./PRODUCT.md)** | Founders + product + MVP status (canonical) |
| **[CONTEXT.md](./CONTEXT.md)** | Domain glossary (ubiquitous language) |
| [docs/adr/](./docs/adr/) | Architecture decision records |
| [supabase/SETUP.md](./supabase/SETUP.md) | Database setup |
| [docs/STRIPE.md](./docs/STRIPE.md) | Stripe Billing |
| [docs/DESIGN_PARTNER.md](./docs/DESIGN_PARTNER.md) | Onboard design partners |
| [docs/TEST.md](./docs/TEST.md) | Wedding-scale QA |
| [docs/BATCH_UPLOAD.md](./docs/BATCH_UPLOAD.md) | Large-batch upload engineering |
| [docs/CI.md](./docs/CI.md) | CI / deploy secrets |
| [docs/design/](./docs/design/) | Studio Paper visual system |

## Goal

Create the lightest and best client delivery experience for photographers.

---

Built with ❤️ for photographers.
