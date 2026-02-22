# API Endpoints (MVP)

## Health and catalog

- `GET /health`
- `GET /skills`
- `GET /skills/:skillId`

## Auth

- `POST /auth/signup`
- `POST /auth/login`

## Learning

- `POST /diagnostic/start`
- `POST /diagnostic/:diagnosticId/submit`
- `POST /placement/start`
- `POST /placement/:placementTestId/submit`
- `GET /progression/tree?userId=...`
- `POST /session/start`
- `POST /attempts`
- `GET /review/queue?userId=...`
- `POST /tutor/message`

## Motivation/social

- `POST /streak/checkin`
- `GET /leaderboard`
- `GET /activity/friends?userId=...`

## Billing (MVP starter)

- `GET /billing/plans`
- `POST /billing/subscribe`
- `GET /billing/subscription?userId=...`
