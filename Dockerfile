FROM node:22-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --include=dev
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine AS backend-build
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --include=dev
COPY backend/ ./
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app/backend
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    TRUST_PROXY=true \
    SERVE_FRONTEND=true \
    FRONTEND_DIST_DIR=../frontend/dist \
    STORAGE_PROVIDER=mongodb \
    MONGO_MEMORY_FALLBACK=false \
    REDIS_MEMORY_FALLBACK=true

COPY backend/package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY --from=backend-build /app/backend/dist ./dist
COPY --from=frontend-build /app/frontend/dist /app/frontend/dist

EXPOSE 4000
CMD ["node", "dist/index.js"]
