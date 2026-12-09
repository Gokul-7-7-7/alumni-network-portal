# Free-Cost Deployment Guide ($0)

This project can run at **$0/month** on **Vercel Hobby** (frontend + Express API + Socket.IO WebSockets via **Vercel Services** [Beta]) paired with **MongoDB Atlas M0 Free** — or on **Render Free**.

| Component | Recommended Free Option | Free Tier Limits | Notes |
| :--- | :--- | :--- | :--- |
| **Database** | **MongoDB Atlas (M0 Free)** | 512 MB storage, forever free, no credit card | Accepts either `MONGO_URI` or Vercel Marketplace `MONGODB_URI` |
| **Frontend + Backend + Socket.IO** | **Vercel Hobby** via [`vercel.json`](vercel.json) (Vercel Services, Beta) | 100 GB bandwidth/mo, Fluid Compute (300s max duration, 2 GB / 1 vCPU), native WebSockets | Personal/non-commercial use; function request/response body limit is 4.5 MB |
| **Alternative Backend Host** | **Render Free Web Service** via [`render.yaml`](render.yaml) | 512 MB RAM, 750 free hours/month, no credit card | Spins down after 15 minutes of inactivity (~30–60s cold wake-up) |
| **Redis Caching** | Built-in `ioredis-mock` (or **Upstash Redis Free**) | Built-in = $0 zero setup; Upstash = 500K cmds/mo | Leave `REDIS_URL` empty for in-memory fallback, or set `REDIS_URL` / `KV_URL` |
| **Resume File Storage** | **MongoDB Storage (`STORAGE_PROVIDER=mongodb`)** | Stored in your 512 MB Atlas M0 database | Survives redeploys/cold starts without AWS S3 |
| **AI, OAuth, Meetings & Alerts** | Built-in local adapters + rule-based AI | $0 (no paid OpenAI, Twilio, or Zoom keys required) | Optionally add Gmail/Brevo free SMTP env vars for real emails |

---

## Option 1 (Recommended — Full Stack on Vercel Hobby, $0)

Root [`vercel.json`](vercel.json) uses **Vercel Services** *(Beta on all plans)* to deploy the Vite frontend and Express + Socket.IO backend together under one Vercel URL with WebSockets enabled (`transports: ["websocket"]`).

### 1. Set Up Free MongoDB Atlas (M0)
Either:
- **Via Vercel Marketplace:** `vercel integration add mongodb-atlas` (automatically provisions `MONGODB_URI`), **or**
- **Via MongoDB Atlas directly:** Create a free M0 cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas), create a DB user, allow `0.0.0.0/0` under **Network Access**, and copy the `mongodb+srv://...` connection string.

### 2. Configure Vercel Environment Variables
Add these in your Vercel project (**Production** and **Preview**):
- `NODE_ENV=production`
- `MONGO_URI=<your-atlas-connection-string>` *(or `MONGODB_URI` via Vercel Marketplace)*
- `MONGO_MEMORY_FALLBACK=false`
- `REDIS_MEMORY_FALLBACK=true`
- `STORAGE_PROVIDER=mongodb`
- `JWT_SECRET=<random-32-plus-char-string>`
- `DATA_ENCRYPTION_KEY=<random-64-hex-or-passphrase>`

### 3. Deploy
Push to GitHub and import the repo root in Vercel (or run `vercel --prod` with the Vercel CLI).

---

## Option 2: Single Free Render Web Service ($0, No Credit Card)

This repository also includes [`render.yaml`](render.yaml), which builds **both** `frontend` and `backend` into one Render Free web service (`SERVE_FRONTEND=true`):

1. Push this repo to GitHub.
2. On [render.com](https://render.com), click **New + -> Blueprint** and choose your repo.
3. Paste `MONGO_URI` when prompted (leave `REDIS_URL` blank for built-in caching) and click **Apply**.

---

## Option 3: Split Hosting (Vercel Frontend + Render Backend, $0)

If you want `frontend` on Vercel Hobby and `backend` on Render Free:
1. Deploy `backend` on Render Free (Root Directory: `backend`, Build: `npm ci --include=dev && npm run build`, Start: `npm start`, `SERVE_FRONTEND=false`, `STORAGE_PROVIDER=mongodb`, `MONGO_MEMORY_FALLBACK=false`).
2. Deploy `frontend` on Vercel (Root Directory: `frontend` — uses [`frontend/vercel.json`](frontend/vercel.json)) with `VITE_API_BASE_URL=https://<your-backend>.onrender.com`.
3. Set `CORS_ORIGIN=https://<your-frontend>.vercel.app` on Render.
