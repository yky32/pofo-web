# Pofo — Founder knowledge base

**Who this is for:** founders, design partners, and anyone joining the Pofo team who needs a shared picture of **business, product, and how we ship** — without reading the whole codebase.

| | |
|--|--|
| **Product** | Pofo — private client galleries + proofing for photographers |
| **Live** | Marketing [www.pofo.work](https://www.pofo.work) · App [app.pofo.work](https://app.pofo.work) |
| **Repo** | [github.com/yky32/pofo-web](https://github.com/yky32/pofo-web) |
| **Canonical product truth** | Root [`PRODUCT.md`](../PRODUCT.md) |
| **Last aligned** | 2026-07-29 |

---

## 1. One-liner

**Pofo is the simplest, most beautiful, most affordable client delivery tool for photographers** — private gallery, client proofing, export, optional portfolio — without Google Drive chaos or bloated Pixieset-class platforms.

**Job to be done:** *Job done offline → deliver online → client picks → you export & close the job.*

---

## 2. Business snapshot

| | |
|--|--|
| **Primary ICP** | Wedding / pre-wedding photographers (solo + small studio) |
| **Pain** | Drive folders, WhatsApp screenshots, expensive / heavy delivery SaaS |
| **Offer** | Free → Solo ($12/mo) → Pro ($29/mo); storage- and active-project limits |
| **Monetization** | Stripe subscriptions (Checkout + Portal + webhooks) |
| **Billing status** | **Test mode verified** end-to-end; **live charges deferred** until ready |
| **GTM now** | Design partners (3–5 photographers), not public “launch day” hype |
| **Not building (yet)** | Print store, full CRM, AI culling, multi-admin team invites |

**Narrative for pricing:** *You pay for space to deliver jobs — not an all-in-one studio OS.*  
Details: [`PRODUCT.md` §15c](../PRODUCT.md#15c-pricing-wall--free-first-upgrade-v1) · [`docs/STRIPE.md`](./STRIPE.md)

| Plan | Price | Storage | Active projects |
|------|-------|---------|-----------------|
| Free | $0 | 50 GB | 3 |
| Solo | $12/mo · $10/mo annual | 500 GB | 20 |
| Pro | $29/mo · $24/mo annual | 2 TB | 100 |

---

## 3. Product loop (what ships)

```
Photographer:  Create project → Upload → Share link
Client:        Open /g/{token} → pick hearts (local) → “I’m done selecting”
Photographer:  See proofing → export ZIP / list → Final → optional portfolio
```

### Host split (production)

| Host | Role |
|------|------|
| **www.pofo.work** | Marketing landing |
| **app.pofo.work** | Product: login, dashboard, galleries, client `/g/…` |
| **studio.pofo.work** | Product alias (same app) |
| **/s/{slug}** | Public studio portfolio (on app host) |

### Public URL mnemonics

| Path | Who | What |
|------|-----|------|
| `/g/{token}` | Client | Private **g**allery (secret token) |
| `/s/{slug}` | Public | **S**tudio brand / portfolio |

### Proofing (current product rule — important)

| Step | Behavior |
|------|----------|
| Hearts / bulk / clear | **Local only** (instant, no per-heart server call) |
| **I’m done selecting** | Syncs full set to server once, then marks proof complete |
| After submit | Picks locked for client; photographer sees “Client finished” |
| Project **final** | Selections locked at RPC + UI |

This replaced the old “save every heart” model (racey, “saving…” blocked Done).

### Previews / thumbs (current engineering truth)

| Layer | Status |
|-------|--------|
| **Client canvas thumbs** on JPEG upload | **Live** (primary for go-live) |
| Server **Sharp** worker | **Disabled** for go-live (native binary broke Vercel uploads) |
| Cron `/api/cron/process-previews` | No-op stub (safe 200) |
| Gallery display | Signed URLs: thumb → preview → JPEG; **never** RAW as `<img>` |

---

## 4. What is shipped vs open

### Shipped (features on production)

- Auth (email + Google/Apple), projects, batch upload (JPEG + RAW pairing)
- Private share links (password, expiry, revoke, message)
- Client gallery + local-first proofing + “I’m done”
- Photographer contact sheet, export ZIP / lists, status machine
- Portfolio publish + public `/s/{slug}`
- Email notifies (Resend optional; mailto fallback)
- Free/Solo/Pro limits + **Stripe test** Checkout / portal / webhooks
- Host split www / app

### Open (founders should track)

| Item | Why it matters |
|------|----------------|
| **Wedding-scale dry-run** (300–500+ mixed JPEG/RAW, mobile client) | Product validation, not more features |
| **Live Stripe** keys / prices / webhook | Real revenue |
| Design-partner friction log | Prioritize next 3 fixes only |
| Team invites / roles UI | Foundation SQL exists; product later |
| Server preview worker (optional) | Only if client thumbs prove insufficient |

---

## 5. Competitive frame (for conversations)

| Alternative | Pofo angle |
|-------------|------------|
| Google Drive / Dropbox | Delivery + proofing, not a file dump |
| Pixieset / ShootProof | Lighter, cheaper, faster setup |
| WeTransfer | Persistent private gallery + selects, not one-shot zip |

**Non-goals (say no):** full Lightroom/DAM, chat product, print store, contracts CRM, AI culling as a blocker.

---

## 6. Architecture (enough for founders)

| Layer | Choice |
|-------|--------|
| App | Next.js 15 (App Router + Server Actions) |
| Auth / DB / RLS | Supabase |
| Storage | Supabase Storage default; Cloudflare R2 optional via env |
| Billing | Stripe (test now) |
| Deploy | Vercel (`main` → production) |
| Package | Bun |

**Hard rules**

1. **Never** stream multi-GB uploads through Next.js body — browser → storage direct.  
2. Private objects + **short-lived signed URLs** (service role required for anonymous client views).  
3. Stateless by default: URL + Postgres; cookies only for auth / share-password unlock / pure UI chrome.  
4. Product decisions → update **`PRODUCT.md` first**, then code.

More: [`PRODUCT.md` §12–13](../PRODUCT.md) · [`docs/BATCH_UPLOAD.md`](./BATCH_UPLOAD.md)

---

## 7. How we work

| Topic | Practice |
|-------|----------|
| Source of truth | `PRODUCT.md` (product) · this file (founder map) |
| Ship path | PR → squash merge → Vercel production |
| SQL | Idempotent files under `supabase/`; apply order in `SETUP.md` |
| Design partners | [`docs/DESIGN_PARTNER.md`](./DESIGN_PARTNER.md) — no public SLA |
| QA dry-run | [`docs/TEST.md`](./TEST.md) |
| Billing setup | [`docs/STRIPE.md`](./STRIPE.md) |
| Design system | Studio Paper v1 — [`docs/design/`](./design/) |

### Production URLs to memorize

- Marketing: https://www.pofo.work  
- App: https://app.pofo.work  
- Stripe webhook: `https://app.pofo.work/api/stripe/webhook`  

---

## 8. Doc map (knowledge base index)

| Document | Audience | Role |
|----------|----------|------|
| **[FOUNDERS.md](./FOUNDERS.md)** (this file) | Founders / partners | Shared business + product map |
| **[../PRODUCT.md](../PRODUCT.md)** | Everyone shipping product | Canonical product + domain + MVP status |
| [../README.md](../README.md) | Engineers | Quick start, stack, feature summary |
| [../supabase/SETUP.md](../supabase/SETUP.md) | Engineers / ops | Supabase env + SQL order |
| [STRIPE.md](./STRIPE.md) | Founders / ops | Billing architecture + go-live |
| [DESIGN_PARTNER.md](./DESIGN_PARTNER.md) | Founders | Partner onboarding runbook |
| [TEST.md](./TEST.md) | Founders / QA | Wedding-scale checklist |
| [BATCH_UPLOAD.md](./BATCH_UPLOAD.md) | Engineers | Large-batch upload design |
| [CI.md](./CI.md) | Engineers | CI / secrets |
| [design/](./design/) | Design / eng | Visual version notes |

---

## 9. Talking points for a new founder

1. **Problem is real and narrow** — delivery + selects after the shoot, not “own Lightroom.”  
2. **Product is real and live** — not a slide deck; partners can use `app.pofo.work` today.  
3. **Monetization is wired** — Free/Solo/Pro + Stripe test path proven; live when we choose.  
4. **Risk now is validation**, not blank canvas — dry-run one real wedding; fix top frictions.  
5. **Discipline** — no print store / CRM creep until delivery loop is loved.

---

## 10. Changelog (doc alignment)

| Date | Note |
|------|------|
| 2026-07-29 | Founder KB created; aligned with local-first proofing, no Sharp go-live, Stripe test, www/app hosts |
| 2026-07-28 | Stripe test E2E + PRODUCT ops refresh |

When business or product truth changes, update **`PRODUCT.md`** and a short row here.
