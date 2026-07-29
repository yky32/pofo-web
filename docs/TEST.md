# Real-job QA checklist (professional-ready)

Use this for a wedding-scale dry run before production delivery.

For the first **3–5 photographers**, also follow [DESIGN_PARTNER.md](./DESIGN_PARTNER.md).  
Product / founders: [PRODUCT.md](../PRODUCT.md).

## Prerequisites

1. Apply SQL (idempotent): `./scripts/supabase-apply-schema.sh all`  
   Or paste newest files in Supabase SQL Editor, including:
   - `features-raw-pipeline.sql`
   - `features-project-memory.sql`
   - `features-project-tags.sql`
   - `features-proofing-complete.sql`
   - `features-stripe.sql` (if billing)
2. Env: Supabase URL + anon + **service role** (client galleries + emails)
3. Optional: `RESEND_API_KEY` for photographer notifications
4. Hosts: test on **app.pofo.work** (not only localhost)
5. Preflight: `bun run verify:wedding` (env + schema files)
6. Synthetic kit (optional): `bun run fixtures:wedding` → `.tmp/wedding-fixtures/` (400 JPEG+RAW pairs by default; `COUNT=500 bun run fixtures:wedding`)

## P0-1 — RAW delivery loop

| # | Case | Expect |
|---|------|--------|
| 1 | JPEG-only batch | Contact sheet shows previews; client hearts work |
| 2 | Paired `DSC_001.jpg` + `DSC_001.CR3` | One shot, JPEG+RAW badge, display never RAW |
| 3 | RAW-only | Placeholder “Preview pending”; no crash |
| 4 | Mixed 100+ | Pairing by basename; register succeeds in chunks |
| 5 | Client download (originals on) | ZIP has JPEG (+ RAW when paired); respects expiry |
| 6 | Originals off / expired | Download blocked with clear message |
| 7 | Photographer Download menu | Full / proof / RAW / JPEG+RAW variants |

## P0-2 — Upload reliability

| # | Case | Expect |
|---|------|--------|
| 1 | Progress | `done/total · failed · speed` while uploading |
| 2 | Force fail (offline mid-batch) | Failed listed; **Retry failed** re-uploads only those |
| 3 | beforeunload | Browser warns if navigating mid-upload |
| 4 | Storage limit | Upgrade modal; partial register safe |

## P0-3 — Previews (go-live path)

| # | Case | Expect |
|---|------|--------|
| 1 | JPEG upload | Client canvas builds thumb/preview keys (or display falls back to signed JPEG) |
| 2 | Pure RAW | Skipped / remains pending; gallery placeholder |
| 3 | Server Sharp / cron | **Not required** for go-live (worker disabled) |

## P0-4 — Proofing (local-first)

| # | Case | Expect |
|---|------|--------|
| 1 | Heart taps | Instant; no per-tap “saving…”; UI shows “not sent yet” until finish |
| 2 | Limit | Cannot exceed `selection_limit` in UI |
| 3 | **I’m done selecting** | Syncs all picks once; photographer sees Client finished |
| 4 | After submit | Client cannot change hearts; clear locked message |
| 5 | Project **final** | Client cannot change selections; RPC `locked` |
| 6 | Mobile client | Toolbar wraps; submit works |

## P0-5 — Photographer email

| # | Case | Expect |
|---|------|--------|
| 1 | Resend configured | Email on proof complete with project link |
| 2 | Resend missing | Submit still succeeds; no crash |
| 3 | Share create | Still works if email path fails |

## P1 smoke

| # | Case | Expect |
|---|------|--------|
| 1 | Project tags | Create with Wedding; filter library `?tag=` |
| 2 | Free plan | 3 active projects still enforced |
| 3 | Stripe test | Checkout 4242 → plan updates (if testing billing) |
| 4 | Portfolio | Add all / add picks → `/s/{slug}` public |

## Acceptance (definition of done)

Run after `bun run verify:wedding`. Prefer real shoot files when available; otherwise upload `.tmp/wedding-fixtures/` from `bun run fixtures:wedding`.

- [ ] 300–500 mixed JPEG/RAW upload completes  
- [ ] Client mobile proofing + **I’m done selecting**  
- [ ] Photographer notified (or graceful no-email)  
- [ ] RAW/JPEG download permission + expiry correct  
- [ ] Pending previews don’t crash gallery  
- [ ] Free-first personal accounts still work  

**Note:** Fixture RAW stubs are not real CR3s — they exercise pairing, register chunking, and download gating. Use a real wedding card for visual QA of previews.
