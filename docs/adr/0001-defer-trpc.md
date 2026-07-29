# Defer tRPC; keep Server Actions

**Superseded by [0002-adopt-trpc.md](./0002-adopt-trpc.md)** (2026-07-29) — tRPC was adopted incrementally.

Pofo’s primary API is Next.js Server Actions over Supabase (~70 actions, two REST routes for Stripe/cron). We considered adopting tRPC for end-to-end types, client caching, and a future mobile client, but deferred it until after wedding-scale validation and design-partner feedback. Type safety and validation land first via generated/hand-maintained Supabase `Database` types plus Zod at action boundaries; revisit tRPC only if a second client or shared React Query cache becomes a real requirement.

## Status

Superseded (2026-07-29)

## Considered options

1. **Big-bang tRPC migration** — high rewrite cost while proofing/upload shapes may still change
2. **Incremental tRPC for new endpoints only** — viable later; unnecessary until a second client exists
3. **Stay on Server Actions + typed Supabase + Zod** — chosen for now

## Revisit when

- A mobile or external client needs a stable HTTP API
- Dashboard interactivity needs shared TanStack Query caching at scale
- The team wants explicit procedure contracts and Server Actions are the bottleneck

## Consequences

- No `@trpc/*` dependency in the MVP validation window
- Share domain is modularized under `src/actions/share/` without changing the public import path `@/actions/share`
- ADR should be superseded if/when incremental tRPC is adopted
