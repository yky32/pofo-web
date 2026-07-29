# Stripe integration — Pofo

**Business:** [www.pofo.work](https://www.pofo.work) marketing · [app.pofo.work](https://app.pofo.work) product  
**Offer:** Free / Solo / Pro — storage-first SaaS for photographer client delivery  
**Stack:** Next.js 15 App Router · Supabase Auth · `profiles.plan` · Stripe Checkout + Portal + webhooks  

| Mode | Status |
|------|--------|
| **Test** | ✅ Catalog, webhook, Checkout E2E verified (e.g. Pro paid → invoice → plan sync) |
| **Live** | ⏸ Deferred — recreate live prices/keys/webhook when ready for real charges |

Founder overview: [FOUNDERS.md](./FOUNDERS.md) · product pricing: [PRODUCT.md §15c](../PRODUCT.md#15c-pricing-wall--free-first-upgrade-v1).

Architecture follows Stripe best practices (Checkout Sessions + Billing + Customer Portal + webhooks + optional Stripe Tax).

---

## Recommended architecture

| Concern | Choice | Why |
|---------|--------|-----|
| Recurring Solo / Pro | **Billing subscriptions** | SaaS tiers with monthly/annual |
| Checkout UI | **Stripe Checkout** `mode: subscription` | Hosted, PCI-light, invoices auto |
| Manage plan / cancel / PM | **Customer Portal** | Self-serve; no custom billing UI |
| Invoices | **Automatic** (Billing) | Subscriptions generate invoices |
| Tax | **Stripe Tax** `automatic_tax` | Only after **active registration** in Dashboard |
| Entitlements in app | Webhooks → `profiles.plan` | Never trust client-side “I paid” |
| Frontend prices | Env **Price IDs** only | Never trust client amount |

**Not used (yet):** Connect / marketplace payouts (photographers don’t pay each other through Pofo).  
**Not used:** Metronome (storage limits are plan caps, not metered overage billing v1).

---

## Catalog model

Create **two Products** (one per paid tier — not one product with both tiers):

| Product | Monthly price | Annual price (total / year) |
|---------|---------------|----------------------------|
| **Pofo Solo** | $12 / month | $120 / year ($10/mo effective) |
| **Pofo Pro** | $29 / month | $288 / year ($24/mo effective) |

Optional **lookup_keys**: `solo_monthly`, `solo_annual`, `pro_monthly`, `pro_annual`.

Tax: set product tax code to a SaaS/digital service code from [Stripe tax codes](https://docs.stripe.com/tax/tax-codes) (confirm with advisor). Price `tax_behavior: exclusive` or `inclusive` per your preference.

---

## App data model

```text
profiles.plan                 free | solo | pro     (existing)
profiles.billing_interval     monthly | annual      (existing)
profiles.stripe_customer_id   cus_…                 (new)
profiles.stripe_subscription_id  sub_…              (new)
profiles.stripe_price_id      price_…               (new)
```

---

## Flows

### Upgrade
1. Logged-in user chooses Solo/Pro + monthly/annual on `/dashboard/settings/billing` or marketing PricingWall.
2. Server creates/retrieves Stripe Customer (email + `metadata.supabase_user_id`).
3. Server creates Checkout Session (`mode: subscription`, `line_items: [{ price, quantity: 1 }]`, `client_reference_id: user.id`, `success_url` / `cancel_url` on **app.pofo.work**).
4. Redirect to `session.url`.
5. Webhooks set `profiles.plan` when subscription is active.

### Manage / cancel
1. “Manage billing” → Billing Portal session → return to billing settings.
2. Webhooks on cancel → plan back to `free`.

### Tax
1. Activate Stripe Tax + **active registration(s)** in Dashboard.
2. Set `STRIPE_AUTOMATIC_TAX=1` so Checkout uses `automatic_tax: { enabled: true }`.
3. Without registration, enabling tax silently collects **$0** — do not enable until registered.

---

## Webhooks (required)

Endpoint: `POST https://app.pofo.work/api/stripe/webhook`

| Event | Action |
|-------|--------|
| `checkout.session.completed` | Ensure customer id stored; plan sync if subscription present |
| `customer.subscription.created` / `updated` | Map price → plan; store sub + price ids |
| `customer.subscription.deleted` | plan = free; clear sub/price |
| `invoice.payment_failed` | Soft flag / log (optional email later) |

Always verify signature with `STRIPE_WEBHOOK_SECRET`.

---

## Env vars

```bash
STRIPE_SECRET_KEY=sk_test_…          # prefer rk_ restricted key in prod
STRIPE_WEBHOOK_SECRET=whsec_…
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_…   # optional if no Stripe.js
STRIPE_PRICE_SOLO_MONTHLY=price_…
STRIPE_PRICE_SOLO_ANNUAL=price_…
STRIPE_PRICE_PRO_MONTHLY=price_…
STRIPE_PRICE_PRO_ANNUAL=price_…
# STRIPE_AUTOMATIC_TAX=1             # only after Tax registrations active
```

---

## Security checklist

- [ ] No secret keys in client or git  
- [ ] Prefer restricted API key with Checkout + Customers + Subscriptions + Billing Portal + Webhooks  
- [ ] Webhook signature verification  
- [ ] `setPlanStub` disabled in production when Stripe is configured  
- [ ] Prices only from server env / Stripe API  

---

## Implementation map (this PR)

| File | Role |
|------|------|
| `src/lib/stripe.ts` | Stripe client + price helpers |
| `src/actions/billing.ts` | Checkout + portal + usage |
| `src/app/api/stripe/webhook/route.ts` | Webhooks |
| `supabase/features-stripe.sql` | Customer/sub columns |
| `docs/STRIPE.md` | This plan |
| Billing UI | Real upgrade / manage CTAs |

---

## Manual setup (you)

1. [Dashboard → Products](https://dashboard.stripe.com/test/products) create Solo + Pro prices; copy Price IDs.  
2. [Webhooks](https://dashboard.stripe.com/test/webhooks) → endpoint + events above → copy signing secret.  
3. [Customer portal](https://dashboard.stripe.com/test/settings/billing/portal) enable cancel / payment method update.  
4. [Tax](https://dashboard.stripe.com/tax) register jurisdictions when ready.  
5. Set env on Vercel Production + local `.env.local`.  
6. Apply `supabase/features-stripe.sql`.  
7. Local: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.  
