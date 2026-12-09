import { Router } from "express";
import { z } from "zod";
import { cacheInvalidatePrefix } from "../config/redis.ts";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { ReminderLog } from "../models/ReminderLog.ts";
import { computeEngagementForUser } from "../services/aiService.ts";
import {
  getLinkedInJobInsights,
  importLinkedInIntoUser,
} from "../services/linkedinService.ts";
import { getNotificationProviderStatus } from "../services/notificationDeliveryService.ts";
import { isOAuthConfigured } from "../services/oauthService.ts";
import { getStorageStatus } from "../services/storageService.ts";

const router = Router();

router.get("/status", authenticate, (_req, res) => {
  res.json({
    oauth: {
      google: isOAuthConfigured("google") ? "live-oauth" : "local-adapter",
      linkedin: isOAuthConfigured("linkedin") ? "live-oauth" : "local-adapter",
    },
    notifications: getNotificationProviderStatus(),
    storage: getStorageStatus(),
  });
});

router.post("/linkedin/import", authenticate, async (req: AuthenticatedRequest, res) => {
  const payload = z
    .object({
      linkedinAccessToken: z.string().optional(),
      linkedinUrl: z.string().trim().optional(),
      headline: z.string().trim().optional(),
      currentRole: z.string().trim().optional(),
      company: z.string().trim().optional(),
      industry: z.string().trim().optional(),
      location: z.string().trim().optional(),
      skills: z.array(z.string().trim()).optional(),
    })
    .parse(req.body || {});

  const result = await importLinkedInIntoUser(req.user!, payload);
  await cacheInvalidatePrefix("alumni:directory:");
  res.json(result);
});

router.get("/linkedin/job-insights", authenticate, async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;
  const insights = await getLinkedInJobInsights(q);
  res.json(insights);
});

router.get("/reminders/outbox", authenticate, async (req: AuthenticatedRequest, res) => {
  const filter =
    req.user!.role === "admin" || req.user!.role === "faculty"
      ? {}
      : { recipientUserId: req.user!._id };

  const logs = await ReminderLog.find(filter).sort({ sentAt: -1 }).limit(50);
  res.json({ logs });
});

router.get("/ai/engagement", authenticate, async (req: AuthenticatedRequest, res) => {
  const report = await computeEngagementForUser(req.user!._id.toString());
  res.json(report);
});

export default router;
