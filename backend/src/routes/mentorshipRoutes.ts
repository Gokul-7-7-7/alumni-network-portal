import { Router } from "express";
import { z } from "zod";
import { cacheInvalidatePrefix } from "../config/redis.ts";
import { authenticate, requireRoles, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { MentorshipRequest } from "../models/MentorshipRequest.ts";
import { formatDisplayLabel, getInitials, User } from "../models/User.ts";
import { computeEngagementForUser } from "../services/aiService.ts";
import { createAndEmitNotification, sendEmailAlert } from "../services/notificationDeliveryService.ts";
import { emitPortalSync } from "../socket/index.ts";

const router = Router();

router.get("/mentors", authenticate, async (req: AuthenticatedRequest, res) => {
  const mentors = await User.find({
    status: "active",
    role: { $in: ["alumni", "faculty"] },
    isMentorAvailable: true,
    "privacySettings.allowMentorshipRequests": { $ne: false },
  }).sort({ engagementScore: -1, createdAt: 1 });

  const myRequests = await MentorshipRequest.find({
    studentId: req.user!._id,
    status: { $in: ["pending", "accepted"] },
  }).lean();
  const requestedSet = new Map<string, string>();
  for (const r of myRequests) {
    requestedSet.set(r.mentorId.toString(), r.status);
  }

  res.json({
    mentors: mentors.map((mentor) => {
      const id = mentor._id.toString();
      const requestStatus = requestedSet.get(id) || null;
      return {
        id,
        initials: getInitials(mentor.name),
        name: mentor.batch ? `${mentor.name} ('${mentor.batch.slice(-2)})` : mentor.name,
        fullName: mentor.name,
        role:
          mentor.currentRole && mentor.company
            ? `${mentor.currentRole} @ ${mentor.company}`
            : mentor.headline || mentor.role,
        industry: mentor.industry,
        location: mentor.location,
        topics: mentor.mentorTopics,
        capacity: mentor.mentorCapacity,
        requested: Boolean(requestStatus),
        requestStatus,
      };
    }),
  });
});

router.patch(
  "/availability",
  authenticate,
  requireRoles("alumni", "faculty", "admin"),
  async (req: AuthenticatedRequest, res) => {
    const input = z
      .object({
        isMentorAvailable: z.boolean(),
        mentorCapacity: z.number().int().min(1).max(50).optional(),
        mentorTopics: z.array(z.string().trim()).optional(),
      })
      .parse(req.body);

    const user = req.user!;
    user.isMentorAvailable = input.isMentorAvailable;
    if (input.mentorCapacity !== undefined) user.mentorCapacity = input.mentorCapacity;
    if (input.mentorTopics !== undefined) user.mentorTopics = input.mentorTopics;
    await user.save();

    await cacheInvalidatePrefix("alumni:directory:");
    emitPortalSync("mentorship:availability");

    res.json({
      isMentorAvailable: user.isMentorAvailable,
      mentorCapacity: user.mentorCapacity,
      mentorTopics: user.mentorTopics,
    });
  }
);

router.get("/requests", authenticate, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!._id;
  const requests = await MentorshipRequest.find({
    $or: [{ studentId: userId }, { mentorId: userId }],
  })
    .populate("studentId", "name email batch department")
    .populate("mentorId", "name email batch currentRole company")
    .sort({ createdAt: -1 });

  res.json({ requests });
});

router.post("/requests", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      mentorId: z.string().min(1),
      topic: z.string().trim().min(2).default("Career & Interview Guidance"),
      message: z.string().trim().optional().default(""),
      goals: z.array(z.string().trim()).optional().default([]),
    })
    .parse(req.body);

  if (input.mentorId === req.user!._id.toString()) {
    throw new HttpError(400, "INVALID_MENTOR", "You cannot request yourself as a mentor.");
  }

  const mentor = await User.findById(input.mentorId);
  if (!mentor || !mentor.isMentorAvailable || mentor.status !== "active") {
    throw new HttpError(404, "MENTOR_NOT_AVAILABLE", "Selected mentor is not available.");
  }

  const existing = await MentorshipRequest.findOne({
    studentId: req.user!._id,
    mentorId: mentor._id,
    status: { $in: ["pending", "accepted"] },
  });
  if (existing) {
    res.json({ request: existing, alreadyRequested: true });
    return;
  }

  const request = await MentorshipRequest.create({
    studentId: req.user!._id,
    mentorId: mentor._id,
    topic: input.topic,
    message: input.message,
    goals: input.goals,
  });

  await createAndEmitNotification({
    userId: mentor._id.toString(),
    type: "mentorship",
    title: `New mentorship request from ${req.user!.name}`,
    body: `${formatDisplayLabel(req.user!)} requested mentorship on "${input.topic}".`,
    metadata: { requestId: request._id.toString() },
  });

  await sendEmailAlert({
    to: mentor.email,
    userId: mentor._id.toString(),
    subject: `Mentorship Request from ${req.user!.name}`,
    body: `${req.user!.name} (${req.user!.batch}) requested mentorship on "${input.topic}".`,
  });

  await computeEngagementForUser(req.user!._id.toString());
  emitPortalSync("mentorship:requested");

  res.status(201).json({ request });
});

router.patch("/requests/:id", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      status: z.enum(["accepted", "declined", "completed"]),
      mentorNote: z.string().trim().optional(),
    })
    .parse(req.body);

  const request = await MentorshipRequest.findById(req.params.id);
  if (!request) {
    throw new HttpError(404, "REQUEST_NOT_FOUND", "Mentorship request not found.");
  }

  const isMentor = request.mentorId.toString() === req.user!._id.toString();
  if (!isMentor && req.user!.role !== "admin") {
    throw new HttpError(403, "FORBIDDEN", "Only the assigned mentor can update this request.");
  }

  request.status = input.status;
  if (input.mentorNote !== undefined) request.mentorNote = input.mentorNote;
  await request.save();

  await createAndEmitNotification({
    userId: request.studentId.toString(),
    type: "mentorship",
    title: `Mentorship request ${input.status}`,
    body: `${req.user!.name} marked your mentorship request as ${input.status}.`,
    metadata: { requestId: request._id.toString() },
  });

  await Promise.all([
    computeEngagementForUser(request.studentId.toString()),
    computeEngagementForUser(request.mentorId.toString()),
  ]);
  emitPortalSync("mentorship:updated");

  res.json({ request });
});

export default router;
