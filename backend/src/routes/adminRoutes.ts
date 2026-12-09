import { Router } from "express";
import { z } from "zod";
import { cacheInvalidatePrefix } from "../config/redis.ts";
import { authenticate, requireRoles, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { AuditLog } from "../models/AuditLog.ts";
import { Connection } from "../models/Connection.ts";
import { Event } from "../models/Event.ts";
import { ForumPost, Poll } from "../models/Forum.ts";
import { Job } from "../models/Job.ts";
import { JobApplication } from "../models/JobApplication.ts";
import { MentorshipRequest } from "../models/MentorshipRequest.ts";
import { NewsContent } from "../models/NewsContent.ts";
import { User } from "../models/User.ts";
import {
  computeEngagementForUser,
  recalculateAllEngagementScores,
} from "../services/aiService.ts";
import { createAndEmitNotification } from "../services/notificationDeliveryService.ts";
import { emitPortalSync } from "../socket/index.ts";

const router = Router();

router.use(authenticate, requireRoles("admin"));

router.get("/approvals", async (_req, res) => {
  const [pendingJobs, pendingEvents, flaggedPosts] = await Promise.all([
    Job.find({ status: "pending" }).sort({ createdAt: -1 }),
    Event.find({ status: "pending" }).sort({ createdAt: -1 }),
    ForumPost.find({ moderationStatus: "flagged" }).sort({ createdAt: -1 }),
  ]);

  const items = [
    ...pendingJobs.map((job) => ({
      id: job._id.toString(),
      approvalKind: "job" as const,
      type: "Job post" as const,
      title: `${job.title} @ ${job.company}`,
      submittedBy: job.postedByLabel,
      jobTitle: job.title,
      company: job.company,
      location: job.location,
      compensation: job.compensation,
      createdAt: job.createdAt,
    })),
    ...pendingEvents.map((ev) => ({
      id: ev._id.toString(),
      approvalKind: "event" as const,
      type: "Event" as const,
      title: ev.title,
      submittedBy: ev.organizerLabel,
      location: ev.location,
      createdAt: ev.createdAt,
    })),
    ...flaggedPosts.map((post) => ({
      id: post._id.toString(),
      approvalKind: "forum_post" as const,
      type: "Forum post" as const,
      title: post.title,
      submittedBy: post.authorLabel,
      reasons: post.sentiment.reasons,
      createdAt: post.createdAt,
    })),
  ];

  res.json({ approvals: items });
});

router.post("/approvals/:kind/:id/review", async (req: AuthenticatedRequest, res) => {
  const kind = z.enum(["job", "event", "forum_post"]).parse(req.params.kind);
  const { decision, note } = z
    .object({
      decision: z.enum(["approve", "reject"]),
      note: z.string().trim().optional(),
    })
    .parse(req.body);

  const adminId = req.user!._id;

  if (kind === "job") {
    const job = await Job.findById(req.params.id);
    if (!job) throw new HttpError(404, "JOB_NOT_FOUND", "Pending job not found.");

    job.status = decision === "approve" ? "approved" : "rejected";
    job.moderatedBy = adminId;
    job.moderationNote = note;
    job.moderatedAt = new Date();
    await job.save();

    await createAndEmitNotification({
      userId: job.postedBy.toString(),
      type: "job_approval",
      title: `Job ${decision === "approve" ? "Approved" : "Rejected"}: ${job.title}`,
      body: `Your job post "${job.title} @ ${job.company}" was ${decision}d by admin.`,
    });

    await AuditLog.create({
      actorId: adminId,
      action: `JOB_${decision.toUpperCase()}`,
      targetType: "Job",
      targetId: job._id.toString(),
      metadata: { note },
    });

    emitPortalSync("approval:job");
    res.json({
      kind,
      decision,
      title: `${job.title} @ ${job.company}`,
      status: job.status,
    });
    return;
  }

  if (kind === "event") {
    const event = await Event.findById(req.params.id);
    if (!event) throw new HttpError(404, "EVENT_NOT_FOUND", "Pending event not found.");

    event.status = decision === "approve" ? "approved" : "rejected";
    event.moderatedBy = adminId;
    event.moderationNote = note;
    event.moderatedAt = new Date();
    await event.save();

    await createAndEmitNotification({
      userId: event.organizerId.toString(),
      type: "event_reminder",
      title: `Event ${decision === "approve" ? "Approved" : "Rejected"}: ${event.title}`,
      body: `Your event "${event.title}" was ${decision}d by admin.`,
    });

    await AuditLog.create({
      actorId: adminId,
      action: `EVENT_${decision.toUpperCase()}`,
      targetType: "Event",
      targetId: event._id.toString(),
      metadata: { note },
    });

    emitPortalSync("approval:event");
    res.json({
      kind,
      decision,
      title: event.title,
      status: event.status,
    });
    return;
  }

  const post = await ForumPost.findById(req.params.id);
  if (!post) throw new HttpError(404, "POST_NOT_FOUND", "Flagged forum post not found.");

  post.moderationStatus = decision === "approve" ? "approved" : "removed";
  await post.save();

  await computeEngagementForUser(post.authorId.toString());
  await AuditLog.create({
    actorId: adminId,
    action: `FORUM_POST_${decision.toUpperCase()}`,
    targetType: "ForumPost",
    targetId: post._id.toString(),
    metadata: { note },
  });

  emitPortalSync("approval:forum");
  res.json({
    kind,
    decision,
    title: post.title,
    status: post.moderationStatus,
  });
});

router.get("/users", async (req, res) => {
  const role = typeof req.query.role === "string" ? req.query.role.trim() : "";
  const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
  const filter: Record<string, unknown> = {};
  if (role) filter.role = role;
  if (status) filter.status = status;

  const users = await User.find(filter)
    .select("-passwordHash")
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ users });
});

router.patch("/users/:id", async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      role: z.enum(["alumni", "student", "faculty", "admin"]).optional(),
      status: z.enum(["active", "pending", "suspended"]).optional(),
    })
    .parse(req.body);

  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, "USER_NOT_FOUND", "User not found.");

  if (input.role) user.role = input.role;
  if (input.status) {
    user.status = input.status;
    if (input.status === "suspended") {
      user.tokenVersion += 1;
    }
  }
  await user.save();

  await cacheInvalidatePrefix("alumni:directory:");
  await AuditLog.create({
    actorId: req.user!._id,
    action: "ADMIN_USER_UPDATED",
    targetType: "User",
    targetId: user._id.toString(),
    metadata: input,
  });

  res.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    },
  });
});

router.get("/analytics", async (_req, res) => {
  const [
    totalUsers,
    alumniCount,
    studentCount,
    facultyCount,
    adminCount,
    activeJobs,
    pendingJobs,
    totalApplications,
    approvedEvents,
    pendingEvents,
    acceptedConnections,
    mentorshipsCount,
    forumPostsCount,
    flaggedPostsCount,
    pollsCount,
    newsCount,
    topEngagedUsers,
    engagementAvgAgg,
  ] = await Promise.all([
    User.countDocuments({ status: "active" }),
    User.countDocuments({ role: "alumni", status: "active" }),
    User.countDocuments({ role: "student", status: "active" }),
    User.countDocuments({ role: "faculty", status: "active" }),
    User.countDocuments({ role: "admin", status: "active" }),
    Job.countDocuments({ status: "approved" }),
    Job.countDocuments({ status: "pending" }),
    JobApplication.countDocuments(),
    Event.countDocuments({ status: "approved" }),
    Event.countDocuments({ status: "pending" }),
    Connection.countDocuments({ status: "accepted" }),
    MentorshipRequest.countDocuments(),
    ForumPost.countDocuments({ moderationStatus: { $ne: "removed" } }),
    ForumPost.countDocuments({ moderationStatus: "flagged" }),
    Poll.countDocuments(),
    NewsContent.countDocuments({ status: "published" }),
    User.find({ status: "active" })
      .sort({ engagementScore: -1 })
      .limit(5)
      .select("name role batch company engagementScore"),
    User.aggregate([
      { $match: { status: "active" } },
      { $group: { _id: null, avgScore: { $avg: "$engagementScore" } } },
    ]),
  ]);

  res.json({
    users: {
      total: totalUsers,
      alumni: alumniCount,
      students: studentCount,
      faculty: facultyCount,
      admins: adminCount,
    },
    jobs: {
      active: activeJobs,
      pending: pendingJobs,
      applications: totalApplications,
    },
    events: {
      approved: approvedEvents,
      pending: pendingEvents,
    },
    networking: {
      acceptedConnections,
      mentorships: mentorshipsCount,
    },
    community: {
      forumPosts: forumPostsCount,
      flaggedPosts: flaggedPostsCount,
      polls: pollsCount,
      publishedNews: newsCount,
    },
    engagement: {
      averageScore: Math.round(engagementAvgAgg[0]?.avgScore || 0),
      topEngagedUsers,
    },
    pendingApprovalsTotal: pendingJobs + pendingEvents + flaggedPostsCount,
  });
});

router.post("/engagement/recalculate", async (_req, res) => {
  const updatedUsers = await recalculateAllEngagementScores();
  res.json({ updatedUsers });
});

router.get("/audit-logs", async (_req, res) => {
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100);
  res.json({ logs });
});

export default router;
