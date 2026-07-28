# Pofo

**The simplest, most beautiful, and most affordable client delivery tool for photographers.**

Built for wedding and pre-wedding photographers who need a fast, professional way to deliver photos after a shoot — without the hassle of Google Drive or expensive complicated platforms.

## Core Features (MVP1)

- Upload photos (batch JPEG/PNG/WebP)
- Private client galleries with secure share links
- Password protection, link expiry, revoke
- Client proofing (hearts + bulk select, limit enforced)
- Photographer ZIP: full gallery or client’s finished proof
- Studio notes/flags on photos
- Share analytics (views / last open)
- Original download window for clients
- Publish finals to public portfolio (`/s/{slug}`)
- Free status control (draft → shared → proofing → final → archived)

## Workflow

1. Finish editing photos offline  
2. Create a project and upload  
3. Share a private link (optional password + original download window)  
4. Client proofs favorites (and optionally downloads their picks)  
5. You download the proof ZIP, retouch offline if needed  
6. Publish picks to portfolio and mark **Final**

## Tech Stack

- **Next.js 15** (App Router + Server Actions)
- **Supabase** (Auth + Postgres + Storage)
- **Cloudflare R2** (optional scale-up storage)
- **Tailwind CSS + shadcn/ui**
- **Vercel** (Deployment)

## Getting started

```bash
bun install
cp .env.example .env.local
# fill Supabase keys — see supabase/SETUP.md
bun dev
```

Open [http://localhost:3000](http://localhost:3000).

Without Supabase env vars the app runs in **demo mode**.

### Database (required for full MVP)

In Supabase **SQL Editor**, run in order:

1. `supabase/schema.sql`
2. `supabase/storage.sql`
3. `supabase/profiles-providers.sql`
4. `supabase/share-gate.sql`
5. `supabase/features-p1-p2.sql`
6. `supabase/features-p3.sql`
7. Optional: `supabase/slug.sql`

Service role key is required on Vercel so client galleries can mint signed image URLs.

### CI / deploy

```bash
bun run verify   # repo checks
bun run ci       # lint + typecheck + build
```

Push to `main` → GitHub Actions verify + Vercel deploy. See [docs/CI.md](docs/CI.md).

## Roadmap readiness

### MVP1 — shipped
Scaffold, auth, projects/upload, contact sheet, share links, client proofing, ZIPs, status, portfolio, analytics, R2 optional, tags.

### MVP2 — **features shipped** (validation open; live Stripe later)
- [x] RAW + preview pipeline + display URL signing  
- [x] Proofing, exports, lock on final, “I’m done selecting”  
- [x] Notifications (share, proof complete, open, selections) + email templates  
- [x] Light branding (logo, share message)  
- [x] Portfolio loop  
- [x] Stripe Checkout + portal + webhooks — **test E2E verified** (see [docs/STRIPE.md](./docs/STRIPE.md)); live keys deferred  
- [x] Host split: [www.pofo.work](https://www.pofo.work) marketing · [app.pofo.work](https://app.pofo.work) product  
- [x] Ops (test): webhook + `features-stripe.sql` + paid Pro smoke  
- [ ] Validation: 500+ mixed wedding dry-run, mobile, download after expiry  
- [ ] Live Stripe go-live (real charges) when ready  

### Later
- [ ] Full team invites  

Canonical detail: **[PRODUCT.md](./PRODUCT.md)** §6–7.

## Product docs

| Doc | Use |
|-----|-----|
| **[PRODUCT.md](./PRODUCT.md)** | **Canonical product + MVP1/MVP2 scope** |
| [supabase/SETUP.md](./supabase/SETUP.md) | Database setup |
| [docs/CI.md](./docs/CI.md) | CI / deploy secrets |
| [docs/STRIPE.md](./docs/STRIPE.md) | Stripe Billing setup |
| [docs/BATCH_UPLOAD.md](./docs/BATCH_UPLOAD.md) | Large-batch upload engineering |
| [docs/DESIGN_PARTNER.md](./docs/DESIGN_PARTNER.md) | Onboard 3–5 design partners |
| [docs/TEST.md](./docs/TEST.md) | Wedding-scale QA checklist |

## Goal

Create the lightest and best client delivery experience for photographers.

**Status**: MVP1 + MVP2 features shipped on production hosts; Stripe **test** billing verified. Live charges + wedding dry-run still open — see PRODUCT.md §6.

---

Built with ❤️ for photographers.
