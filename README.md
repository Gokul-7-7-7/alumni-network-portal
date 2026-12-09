# Alumni Network Portal

Full-stack Alumni Network Portal where alumni, students, faculty, and administrators connect, mentor students, post and apply for jobs, manage events and webinars, discuss in forums, and exchange real-time messages.

- **Live App:** https://alumni-network-portal-tau.vercel.app
- **Repository:** https://github.com/Gokul-7-7-7/alumni-network-portal
- **Deployment Guide:** [DEPLOYMENT.md](./DEPLOYMENT.md)

---

## Features

- **Authentication & Role-Based Access (`student`, `alumni`, `faculty`, `admin`)**
  - JWT access/refresh token rotation with `tokenVersion` revocation, `bcryptjs` password hashing, Helmet headers, Express rate limiting, and Google/LinkedIn OAuth adapters (falls back to a local adapter when OAuth credentials are unset).
  - GDPR privacy controls, full personal data export (`GET /api/profile/gdpr/export`), and account anonymization/erasure (`DELETE /api/profile/gdpr/erase`).
- **Alumni Directory & Real-Time Networking**
  - Search and filter alumni by batch, industry, location, and skills, backed by Redis caching (`ioredis` with automatic `ioredis-mock` fallback).
  - Connection requests and AES-256-GCM encrypted direct messaging with real-time updates over Socket.IO (`/socket.io`).
- **Role Dashboards**
  - **Login & Register (`/login`):** Role-aware sign-in and account registration.
  - **Alumni Dashboard (`/alumni`):** Alumni directory search, connection requests, encrypted messaging replies, and job posting.
  - **Student Dashboard (`/student`):** Job/internship applications, resume upload (`PDF`/`DOC`/`DOCX`) with MongoDB/S3/local storage and recruiter visibility settings, and mentorship requests.
  - **Admin Dashboard (`/admin`):** Pending job/event/content moderation (`approve`/`reject`), institutional notices, and engagement analytics.
- **Jobs, Events, Forums, News & AI Services**
  - Job & internship board, event listings & RSVPs with Zoom/Google Meet adapters and email/SMS reminder outbox logging, topic-based forum groups & polls with rule-based sentiment/spam analysis, news/success stories/blogs, and rule-based job/connection recommendations & engagement scoring.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Redux Toolkit, React Router, Tailwind CSS v4, Socket.IO Client |
| **Backend** | Node.js (>=22), Express 5, TypeScript, Zod, Mongoose, Socket.IO, Multer, Nodemailer, `@aws-sdk/client-s3` |
| **Data & Cache** | MongoDB (Mongoose, `mongodb-memory-server` fallback in dev), Redis (`ioredis` / `ioredis-mock`) |
| **Deployment** | Vercel Services ([`vercel.json`](./vercel.json)), Docker ([`Dockerfile`](./Dockerfile)), Render ([`render.yaml`](./render.yaml)) |

---

## Project Structure

```text
.
├── frontend/          # React + Vite SPA
├── backend/           # Express + Socket.IO REST & WebSocket API (see backend/README.md)
├── design/            # UI/UX notes and dashboard screenshots (see design/README.md)
├── vercel.json        # Vercel Services config (frontend + backend under one origin)
├── render.yaml        # Render Blueprint single-service config
├── Dockerfile         # Multi-stage Docker build
└── DEPLOYMENT.md      # $0 cloud deployment instructions
```

---

## Local Development

### Prerequisites
- Node.js `>=22.0.0` and `npm`

### 1. Start the Backend
```bash
cd backend
cp .env.example .env   # optional: defaults use in-memory MongoDB & Redis in development
npm install
npm run dev            # runs on http://127.0.0.1:4000
```

### 2. Start the Frontend
In a separate terminal:
```bash
cd frontend
npm install
npm run dev            # Vite dev server proxies /api and /socket.io to http://127.0.0.1:4000
```

### Demo Accounts
The backend seeds initial sample data automatically when the database is empty (password for all demo accounts: `password123`):

| Role | Email | Password |
| :--- | :--- | :--- |
| **Alumni** | `alumni@college.edu` | `password123` |
| **Student** | `student@college.edu` | `password123` |
| **Faculty** | `faculty@college.edu` | `password123` |
| **Admin** | `admin@college.edu` | `password123` |

---

## Available Scripts

### Backend (`backend/`)
- `npm run dev` — Run with `node --watch --experimental-strip-types src/index.ts`
- `npm run typecheck` — Typecheck with `tsc --noEmit`
- `npm run build` — Compile TypeScript to `dist/`
- `npm start` — Run compiled server (`dist/index.js`)
- `npm run seed` — Run the database seed script
- `npm test` — Run backend integration tests

### Frontend (`frontend/`)
- `npm run dev` — Start Vite development server
- `npm run build` — Typecheck and build production bundle (`tsc -b && vite build`)
- `npm run lint` — Lint with `oxlint`
- `npm run preview` — Preview built frontend locally

---

## Screenshots

UI reference captures are included in [`design/dashboards/`](./design/dashboards):

| Login | Alumni Dashboard |
| :---: | :---: |
| ![Login](./design/dashboards/00-login-page.png) | ![Alumni Dashboard](./design/dashboards/01-alumni-dashboard.png) |

| Student Dashboard | Admin Dashboard |
| :---: | :---: |
| ![Student Dashboard](./design/dashboards/02-student-dashboard.png) | ![Admin Dashboard](./design/dashboards/03-admin-dashboard.png) |
