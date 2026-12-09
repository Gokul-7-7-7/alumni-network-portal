import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { getDatabaseStatus } from "./config/db.ts";
import { env } from "./config/env.ts";
import { getRedisStatus } from "./config/redis.ts";
import { errorHandler, notFoundHandler } from "./middleware/error.ts";
import adminRoutes from "./routes/adminRoutes.ts";
import authRoutes from "./routes/authRoutes.ts";
import directoryRoutes from "./routes/directoryRoutes.ts";
import eventRoutes from "./routes/eventRoutes.ts";
import forumRoutes from "./routes/forumRoutes.ts";
import integrationRoutes from "./routes/integrationRoutes.ts";
import jobRoutes from "./routes/jobRoutes.ts";
import mentorshipRoutes from "./routes/mentorshipRoutes.ts";
import messageRoutes from "./routes/messageRoutes.ts";
import newsRoutes from "./routes/newsRoutes.ts";
import notificationRoutes from "./routes/notificationRoutes.ts";
import portalRoutes from "./routes/portalRoutes.ts";
import profileRoutes from "./routes/profileRoutes.ts";
import { getStorageStatus } from "./services/storageService.ts";
import { getSocketServer } from "./socket/index.ts";
import { ensureRuntimeReady } from "./runtime.ts";

export function createApp() {
  const app = express();

  if (env.TRUST_PROXY) {
    app.set("trust proxy", 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          "connect-src": ["'self'", "ws:", "wss:", "https:"],
          "img-src": ["'self'", "data:", "https:"],
          "upgrade-insecure-requests": null,
        },
      },
    })
  );
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: env.NODE_ENV === "test" ? 1000 : 240,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use("/api", apiLimiter);

  if (env.NODE_ENV !== "test") {
    app.use("/api", async (_req, _res, next) => {
      try {
        await ensureRuntimeReady();
        next();
      } catch (err) {
        next(err);
      }
    });
  }

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database: getDatabaseStatus(),
      redis: getRedisStatus(),
      storage: getStorageStatus(),
      socketIo: { attached: Boolean(getSocketServer()) },
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/profile", profileRoutes);
  app.use("/api/directory", directoryRoutes);
  app.use("/api/mentorship", mentorshipRoutes);
  app.use("/api/messages", messageRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/jobs", jobRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/forums", forumRoutes);
  app.use("/api/news", newsRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/integrations", integrationRoutes);
  app.use("/api/portal", portalRoutes);

  const frontendIndexPath = path.join(env.frontendDistDir, "index.html");
  const shouldServeFrontend =
    env.SERVE_FRONTEND === "true" ||
    (env.SERVE_FRONTEND === "auto" && env.NODE_ENV === "production");

  if (shouldServeFrontend && fs.existsSync(frontendIndexPath)) {
    app.use(express.static(env.frontendDistDir, { index: false }));
    app.get(/^(?!\/api(?:\/|$)|\/socket\.io(?:\/|$)).*/, (_req, res) => {
      res.sendFile(frontendIndexPath);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
