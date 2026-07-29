# Incremental tRPC adoption (App Router)

Supersedes [0001-defer-trpc](./0001-defer-trpc.md). Pofo now exposes a typed HTTP API via tRPC v11 + TanStack Query on the Next.js App Router (`/api/trpc`), while keeping existing Server Actions for forms, uploads, and RSC-heavy flows. New interactive dashboard mutations prefer tRPC; migrate remaining actions incrementally rather than a big-bang rewrite.

## Status

Accepted (2026-07-29)

## Considered options

1. **Defer indefinitely** — rejected; product owner requested tRPC now
2. **Big-bang migrate all ~70 Server Actions** — rejected; high risk during validation
3. **Incremental: scaffold + migrate high-value client mutations first** — chosen

## First procedures

| Router | Procedure | Notes |
|--------|-----------|--------|
| `health.hello` | query | Smoke / wiring check |
| `projects.list` | query | Wraps `listProjects` action |
| `projects.updateStatus` | mutation | Used by `ProjectStatusControl` |
| `share.getGate` | query | Public share gate |

## Consequences

- Client: `useTRPC()` + TanStack Query in `TRPCReactProvider`
- Server: `createTRPCCaller()` / `trpc.*.queryOptions()` for RSC
- Server Actions remain valid for FormData / progressive enhancement
- Prefer wrapping existing action logic in procedures to avoid duplicated auth/RLS
