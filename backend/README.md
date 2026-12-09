# Alumni Network Portal — Backend

Full-stack Node.js + Express.js backend implementing the Alumni Network Portal specification.

## Stack

- **API Server**: Node.js + Express 5 + TypeScript + Zod validation
- **Database**: MongoDB with Mongoose (automatic `mongodb-memory-server` fallback when `MONGO_URI` is empty)
- **Caching**: Redis (`ioredis` with automatic `ioredis-mock` fallback when `REDIS_URL` is empty)
- **Real-Time**: Socket.io authenticated with JWT for live messaging, notifications, and dashboard sync
- **Security & Compliance**: JWT access/refresh tokens with token-version revocation, bcrypt password hashing, AES-256-GCM encryption for direct messages at rest, Helmet, rate limiting, role-based access control (`student`, `alumni`, `faculty`, `admin`), and GDPR privacy/export/erasure endpoints
- **Storage & Third-Party Adapters**: AWS S3 (`@aws-sdk/client-s3`) or local disk storage via Multer, Google & LinkedIn OAuth adapters, LinkedIn job insights/profile import, Zoom & Google Meet virtual meeting provisioning, Nodemailer SMTP email & Twilio SMS reminder delivery with persistent outbox logging
- **AI/ML Services**: Job & connection recommendations, discussion sentiment & spam moderation, and alumni engagement scoring

## Quick Start

```bash
cd backend
cp .env.example .env   # optional: configure MongoDB Atlas, Redis, S3, OAuth, Twilio, Zoom
npm install
npm run dev            # starts on http://127.0.0.1:4000
```

## Scripts

- `npm run dev` — Run with `--watch --experimental-strip-types`
- `npm run typecheck` — TypeScript check (`tsc --noEmit`)
- `npm run build` — Compile to `dist/`
- `npm start` — Run compiled server (`dist/index.js`)
- `npm run seed` — Seed initial users, directory, jobs, events, forums, polls, and news
- `npm test` — Run end-to-end API, Redis cache, encryption, AI, GDPR, and Socket.io tests

## Seeded Demo Credentials (password: `password123`)

- **Alumni**: `alumni@college.edu`
- **Student**: `student@college.edu`
- **Faculty**: `faculty@college.edu`
- **Admin**: `admin@college.edu`

## Key API Endpoints

- `GET /api/health` — Database, Redis, Storage, and Socket.io status
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/auth/oauth/:provider`, `GET /api/auth/oauth/:provider/callback`, `POST /api/auth/oauth/:provider/exchange`
- `GET/PUT /api/profile`, `GET/PUT /api/profile/privacy`, `GET /api/profile/gdpr/export`, `DELETE /api/profile/gdpr/erase`
- `GET /api/directory` (Redis-cached), `GET /api/directory/recommendations`, `GET /api/directory/connections`, `POST /api/directory/connections/request`, `PATCH /api/directory/connections/:id`
- `GET /api/mentorship/mentors`, `PATCH /api/mentorship/availability`, `GET/POST /api/mentorship/requests`, `PATCH /api/mentorship/requests/:id`
- `GET /api/messages/conversations`, `GET /api/messages/:peerId`, `POST /api/messages`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`
- `GET/POST /api/jobs`, `GET /api/jobs/recommendations`, `POST /api/jobs/:id/apply`, `POST /api/jobs/resumes/upload`, `GET /api/jobs/resumes/:userId/download`
- `GET/POST /api/events`, `POST /api/events/:id/rsvp`, `POST /api/events/:id/meeting`, `POST /api/events/:id/reminders/send`
- `GET/POST /api/forums/groups`, `GET/POST /api/forums/posts`, `POST /api/forums/posts/:id/replies`, `GET/POST /api/forums/polls`, `POST /api/forums/polls/:id/vote`
- `GET/POST /api/news`, `POST /api/news/:id/like`
- `GET /api/admin/approvals`, `POST /api/admin/approvals/:kind/:id/review`, `GET/PATCH /api/admin/users`, `GET /api/admin/analytics`
- `GET /api/integrations/status`, `POST /api/integrations/linkedin/import`, `GET /api/integrations/linkedin/job-insights`, `GET /api/integrations/ai/engagement`
- `GET /api/portal/snapshot`
