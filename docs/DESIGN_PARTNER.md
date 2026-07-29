# Design partner runbook

Use this to onboard **3–5 photographers** without calling Pofo a public product.

**Product readiness (2026-07-29):** MVP2 **features shipped** on `www` / `app`. Stripe **test** billing verified. Client proofing is **local-first** (hearts instant → **I’m done selecting** syncs once). Stay on test Stripe keys for partners; live release later.

Founder overview: [FOUNDERS.md](./FOUNDERS.md) · product truth: [PRODUCT.md](../PRODUCT.md).

## Your setup (once)

1. **App URL**
   - Local: `NEXT_PUBLIC_APP_URL=http://localhost:3000`
   - Prod product: `https://app.pofo.work` (also `studio.pofo.work`)
   - Prod marketing: `https://www.pofo.work`

2. **Supabase**
   - Service role on Vercel (required for client gallery signed images)
   - Apply SQL:
     ```bash
     # from repo root, with SUPABASE_ACCESS_TOKEN + SUPABASE_DB_PASSWORD
     ./scripts/supabase-apply-schema.sh all
     ```

3. **Previews**
   - **Client canvas thumbs** run on JPEG upload (primary path)
   - Server Sharp / cron preview worker is **off** for go-live — do not depend on “Build previews”

4. **Email (optional)**
   - `RESEND_API_KEY` + `RESEND_FROM_EMAIL` for share / proofing complete
   - Without Resend: copy link + mailto still work

5. **Smoke check**
   ```bash
   ./scripts/design-partner-ready.sh
   ```

## Partner job (30–45 min)

| Step | Photographer | You watch for |
|------|----------------|---------------|
| 1 | Sign up / log in | Auth, profile slug |
| 2 | Create project (title, client, limit ~20–40) | Create modal |
| 3 | Upload **50–100 JPEGs** (or mixed if RAW ready) | Progress, retry, thumbs |
| 4 | Open contact sheet / cinema | Load time, placeholders |
| 5 | Create share link (+ password optional) | Copy works on app host |
| 6 | Client opens link on **phone** | Hearts feel instant; **I’m done selecting** works |
| 7 | You export proof ZIP / filename list | Matches hearts after submit |
| 8 | Optional: Add photos → Portfolio → View public | Studio page `/s/{slug}` |

## What to promise partners

- Free design partner, no SLA  
- JPEG-primary (client thumbs); RAW store/pair works, pure-RAW may show placeholder  
- You may fix mid-job; they get a working gallery for one real client  
- Billing stays **test** if they open Plan & billing (no real charge unless you switch live keys)

## What not to promise

- Live paid Solo/Pro (until live Stripe go-live)  
- Team multi-admin  
- Pixieset parity (print store, storefront)  
- Server-side RAW→JPEG conversion  

## After each partner

Log frictions (upload / preview / share / mobile / export). Fix top 3 only before next partner.

## Definition of “partner success”

- [ ] Client completed **I’m done selecting** on mobile  
- [ ] Export matches selection  
- [ ] No engineer required during client session  
- [ ] Photographer would use it again for another job  
