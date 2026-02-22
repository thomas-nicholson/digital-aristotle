# Architecture (MVP)

## Services

- `apps/web`: Next.js web client for learners.
- `apps/api`: Fastify API for auth, adaptive practice, tutoring, social metrics, and billing stubs.
- `apps/worker`: BullMQ worker for async tutor and analytics jobs.

## Shared packages

- `@da/domain`: mastery updates, spaced repetition scheduling, interleaving session generation.
- `@da/ai-gateway`: provider-agnostic AI interface (OpenAI adapter + deterministic fallback).
- `@da/content-tools`: Common Core HS math starter catalog and lookup helpers.

## Data model (current MVP runtime)

- In-memory persistence in API for immediate launch and local iteration.
- Postgres schema draft in `apps/api/sql/schema.sql` for migration to durable hosted storage.

## Privacy and compliance foundation

- Learner profile captures age band and consent metadata.
- Audit events recorded for auth and billing changes.
- Safety classification check before tutor output.

## Deployment assumptions

- Hosted first deployment on Render.
- Redis for queues, Postgres for durable data, object store to be added in next iterations.
- Self-hosting package deferred to post-MVP hardening.
