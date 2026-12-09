import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { cacheGetJson, cacheInvalidatePrefix, cacheSetJson } from "../config/redis.ts";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { Connection } from "../models/Connection.ts";
import { formatDisplayLabel, getInitials, User } from "../models/User.ts";
import { computeEngagementForUser, recommendConnectionsForUser } from "../services/aiService.ts";
import { createAndEmitNotification } from "../services/notificationDeliveryService.ts";
import { emitPortalSync } from "../socket/index.ts";

const router = Router();

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

router.get("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const queryParams = z
    .object({
      q: z.string().trim().optional().default(""),
      batch: z.string().trim().optional().default(""),
      industry: z.string().trim().optional().default(""),
      location: z.string().trim().optional().default(""),
      expertise: z.string().trim().optional().default(""),
      skill: z.string().trim().optional().default(""),
      company: z.string().trim().optional().default(""),
      mentorOnly: z.string().optional().default(""),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    })
    .parse(req.query);

  const cacheFingerprint = crypto
    .createHash("sha256")
    .update(JSON.stringify(queryParams))
    .digest("hex")
    .slice(0, 16);
  const cacheKey = `alumni:directory:${cacheFingerprint}`;

  type CachedDirectoryItem = {
    id: string;
    initials: string;
    name: string;
    displayLabel: string;
    batch: string;
    department: string;
    role: string;
    currentRole: string;
    company: string;
    industry: string;
    location: string;
    skills: string[];
    expertise: string[];
    isMentorAvailable: boolean;
    engagementScore: number;
  };

  let cachedPayload = await cacheGetJson<{
    total: number;
    page: number;
    limit: number;
    items: CachedDirectoryItem[];
  }>(cacheKey);
  let cacheHit = Boolean(cachedPayload);

  if (!cachedPayload) {
    const filter: Record<string, unknown> = {
      role: "alumni",
      status: "active",
      "privacySettings.profileVisibility": { $ne: "connections_only" },
    };

    if (queryParams.q) {
      const rx = new RegExp(escapeRegex(queryParams.q), "i");
      filter.$or = [
        { name: rx },
        { batch: rx },
        { currentRole: rx },
        { company: rx },
        { industry: rx },
        { location: rx },
        { skills: rx },
        { expertise: rx },
      ];
    }
    if (queryParams.batch) filter.batch = new RegExp(escapeRegex(queryParams.batch), "i");
    if (queryParams.industry) filter.industry = new RegExp(escapeRegex(queryParams.industry), "i");
    if (queryParams.location) filter.location = new RegExp(escapeRegex(queryParams.location), "i");
    if (queryParams.company) filter.company = new RegExp(escapeRegex(queryParams.company), "i");
    if (queryParams.expertise) filter.expertise = new RegExp(escapeRegex(queryParams.expertise), "i");
    if (queryParams.skill) filter.skills = new RegExp(escapeRegex(queryParams.skill), "i");
    if (queryParams.mentorOnly === "true") filter.isMentorAvailable = true;

    const skip = (queryParams.page - 1) * queryParams.limit;
    const [total, alumniDocs] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .sort({ engagementScore: -1, createdAt: 1 })
        .skip(skip)
        .limit(queryParams.limit),
    ]);

    cachedPayload = {
      total,
      page: queryParams.page,
      limit: queryParams.limit,
      items: alumniDocs.map((alum) => ({
        id: alum._id.toString(),
        initials: getInitials(alum.name),
        name: alum.name,
        displayLabel: formatDisplayLabel(alum),
        batch: alum.batch,
        department: alum.department,
        role: alum.currentRole || "Alumni",
        currentRole: alum.currentRole,
        company: alum.company,
        industry: alum.industry,
        location: alum.location,
        skills: alum.skills,
        expertise: alum.expertise,
        isMentorAvailable: alum.isMentorAvailable,
        engagementScore: alum.engagementScore,
      })),
    };

    await cacheSetJson(cacheKey, cachedPayload);
    cacheHit = false;
  }

  const currentUserId = req.user!._id.toString();
  const userConnections = await Connection.find({
    $or: [{ requesterId: currentUserId }, { recipientId: currentUserId }],
  }).lean();

  const statusByPeer = new Map<string, string>();
  for (const conn of userConnections) {
    const peerId =
      conn.requesterId.toString() === currentUserId
        ? conn.recipientId.toString()
        : conn.requesterId.toString();
    statusByPeer.set(peerId, conn.status);
  }

  const alumni = cachedPayload.items
    .filter((item) => item.id !== currentUserId)
    .map((item) => {
      const connectionStatus = statusByPeer.get(item.id) || "none";
      return {
        ...item,
        connectionStatus,
        connected: connectionStatus === "accepted",
      };
    });

  res.json({
    total: cachedPayload.total,
    page: cachedPayload.page,
    limit: cachedPayload.limit,
    cache: { hit: cacheHit, key: cacheKey },
    alumni,
  });
});

router.get("/recommendations", authenticate, async (req: AuthenticatedRequest, res) => {
  const currentUserId = req.user!._id.toString();
  const connections = await Connection.find({
    $or: [{ requesterId: currentUserId }, { recipientId: currentUserId }],
  }).lean();

  const excluded = new Set<string>([currentUserId]);
  for (const conn of connections) {
    excluded.add(conn.requesterId.toString());
    excluded.add(conn.recipientId.toString());
  }

  const candidates = await User.find({
    status: "active",
    role: { $in: ["alumni", "faculty"] },
    _id: { $ne: req.user!._id },
  });

  const recs = recommendConnectionsForUser(req.user!, candidates, excluded).slice(0, 10);

  res.json({
    recommendations: recs.map((r) => ({
      id: r.user._id.toString(),
      initials: getInitials(r.user.name),
      name: r.user.name,
      displayLabel: formatDisplayLabel(r.user),
      batch: r.user.batch,
      currentRole: r.user.currentRole,
      company: r.user.company,
      industry: r.user.industry,
      location: r.user.location,
      isMentorAvailable: r.user.isMentorAvailable,
      matchScore: r.matchScore,
      reasons: r.reasons,
    })),
  });
});

router.get("/connections", authenticate, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!._id.toString();
  const connections = await Connection.find({
    $or: [{ requesterId: userId }, { recipientId: userId }],
  })
    .populate("requesterId", "name batch role currentRole company industry location")
    .populate("recipientId", "name batch role currentRole company industry location")
    .sort({ updatedAt: -1 });

  res.json({
    connections: connections.map((conn) => ({
      id: conn._id.toString(),
      status: conn.status,
      note: conn.note,
      requester: conn.requesterId,
      recipient: conn.recipientId,
      createdAt: conn.createdAt,
    })),
  });
});

router.post("/connections/request", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      recipientId: z.string().min(1),
      note: z.string().trim().optional(),
      autoAccept: z.boolean().optional().default(false),
    })
    .parse(req.body);

  const requesterId = req.user!._id.toString();
  if (input.recipientId === requesterId) {
    throw new HttpError(400, "INVALID_CONNECTION", "You cannot connect with yourself.");
  }

  const recipient = await User.findById(input.recipientId);
  if (!recipient || recipient.status !== "active") {
    throw new HttpError(404, "USER_NOT_FOUND", "Target user not found.");
  }

  let connection = await Connection.findOne({
    $or: [
      { requesterId, recipientId: input.recipientId },
      { requesterId: input.recipientId, recipientId: requesterId },
    ],
  });

  if (connection) {
    if (input.autoAccept && connection.status !== "accepted") {
      connection.status = "accepted";
      await connection.save();
    }
  } else {
    connection = await Connection.create({
      requesterId,
      recipientId: input.recipientId,
      status: input.autoAccept ? "accepted" : "pending",
      note: input.note,
    });
  }

  await createAndEmitNotification({
    userId: recipient._id.toString(),
    type: "connection",
    title:
      connection.status === "accepted"
        ? `Connected with ${req.user!.name}`
        : `New connection request from ${req.user!.name}`,
    body: input.note || `${formatDisplayLabel(req.user!)} wants to connect with you.`,
    metadata: { connectionId: connection._id.toString(), fromUserId: requesterId },
  });

  if (connection.status === "accepted") {
    await Promise.all([
      computeEngagementForUser(requesterId),
      computeEngagementForUser(recipient._id.toString()),
    ]);
    await cacheInvalidatePrefix("alumni:directory:");
    emitPortalSync("connection:accepted");
  }

  res.status(201).json({
    connection: {
      id: connection._id.toString(),
      requesterId: connection.requesterId.toString(),
      recipientId: connection.recipientId.toString(),
      status: connection.status,
      note: connection.note,
    },
  });
});

router.patch("/connections/:id", authenticate, async (req: AuthenticatedRequest, res) => {
  const { status } = z
    .object({ status: z.enum(["accepted", "rejected"]) })
    .parse(req.body);

  const connection = await Connection.findById(req.params.id);
  if (!connection) {
    throw new HttpError(404, "CONNECTION_NOT_FOUND", "Connection request not found.");
  }

  const currentUserId = req.user!._id.toString();
  if (
    connection.recipientId.toString() !== currentUserId &&
    req.user!.role !== "admin"
  ) {
    throw new HttpError(403, "FORBIDDEN", "Only the recipient can respond to this connection request.");
  }

  connection.status = status;
  await connection.save();

  if (status === "accepted") {
    await Promise.all([
      computeEngagementForUser(connection.requesterId.toString()),
      computeEngagementForUser(connection.recipientId.toString()),
    ]);
    await createAndEmitNotification({
      userId: connection.requesterId.toString(),
      type: "connection",
      title: `${req.user!.name} accepted your connection`,
      body: `You are now connected with ${formatDisplayLabel(req.user!)}.`,
      metadata: { connectionId: connection._id.toString() },
    });
    await cacheInvalidatePrefix("alumni:directory:");
    emitPortalSync("connection:accepted");
  }

  res.json({
    connection: {
      id: connection._id.toString(),
      status: connection.status,
    },
  });
});

export default router;
