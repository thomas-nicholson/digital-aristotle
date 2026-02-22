# Digital Aristotle

Open-source AI-powered educational platform MVP.

## MVP included

- Hosted-first web app and API for high-school math (Common Core aligned starter data)
- Adaptive practice with mastery scoring
- Placement test to estimate starting level
- Curriculum progression tree with locked/unlocked/in-progress/mastered states
- Spaced repetition review queue
- Interleaved practice session generation
- AI tutoring endpoint with provider abstraction and deterministic fallback
- Lightweight social motivation (streak and leaderboard)
- Worker service scaffolding for async jobs

## Monorepo structure

- `apps/web`: Next.js student app
- `apps/api`: Fastify API
- `apps/worker`: BullMQ worker
- `packages/domain`: learning-science domain logic
- `packages/ai-gateway`: provider-agnostic AI layer
- `packages/content-tools`: curriculum and content tooling

## Quick start

```bash
npm install
cp .env.example .env
npm run dev:all
```

- API: `http://localhost:4000`
- Web: `http://localhost:3000`

## Docs

- `docs/architecture.md`
- `docs/api.md`
- `docs/roadmap.md`

## Quality gates

```bash
npm run typecheck
npm test
npm run build
```

## License

AGPL-3.0-only
