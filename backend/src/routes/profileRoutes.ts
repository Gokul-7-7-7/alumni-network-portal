import { Router } from "express";
import { z } from "zod";
import { cacheInvalidatePrefix } from "../config/redis.ts";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { AuditLog } from "../models/AuditLog.ts";
import { Connection } from "../models/Connection.ts";
import { Event } from "../models/Event.ts";
import { ForumPost } from "../models/Forum.ts";
import { JobApplication } from "../models/JobApplication.ts";
import { MentorshipRequest } from "../models/MentorshipRequest.ts";
import { Message } from "../models/Message.ts";
import { formatDisplayLabel, getInitials, User, type UserDocument } from "../models/User.ts";
import { computeEngagementForUser } from "../services/aiService.ts";
import { deleteStoredFile } from "../services/storageService.ts";
import { decryptText } from "../utils/crypto.ts";

const router = Router();

function serializeFullProfile(user: UserDocument) {
  return {
    id: user._id.toString(),
    name: user.name,
    displayLabel: formatDisplayLabel(user),
    initials: getInitials(user.name),
    email: user.email,
    role: user.role,
    batch: user.batch,
    department: user.department,
    graduationYear: user.graduationYear,
    headline: user.headline,
    bio: user.bio,
    industry: user.industry,
    location: user.location,
    currentRole: user.currentRole,
    company: user.company,
    skills: user.skills,
    expertise: user.expertise,
    interests: user.interests,
    education: user.education,
    experience: user.experience,
    phone: user.phone,
    linkedinUrl: user.linkedinUrl,
    avatarUrl: user.avatarUrl,
    isMentorAvailable: user.isMentorAvailable,
    mentorCapacity: user.mentorCapacity,
    mentorTopics: user.mentorTopics,
    resume: user.resume,
    privacySettings: user.privacySettings,
    engagementScore: user.engagementScore,
    engagementBreakdown: user.engagementBreakdown,
    status: user.status,
    createdAt: user.createdAt,
  };
}

router.get("/", authenticate, async (req: AuthenticatedRequest, res) => {
  res.json({ profile: serializeFullProfile(req.user!) });
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).optional(),
  batch: z.string().trim().optional(),
  department: z.string().trim().optional(),
  graduationYear: z.number().int().min(1950).max(2040).optional(),
  headline: z.string().trim().optional(),
  bio: z.string().trim().optional(),
  industry: z.string().trim().optional(),
  location: z.string().trim().optional(),
  currentRole: z.string().trim().optional(),
  company: z.string().trim().optional(),
  skills: z.array(z.string().trim()).optional(),
  expertise: z.array(z.string().trim()).optional(),
  interests: z.array(z.string().trim()).optional(),
  phone: z.string().trim().optional(),
  linkedinUrl: z.string().trim().optional(),
  isMentorAvailable: z.boolean().optional(),
  mentorCapacity: z.number().int().min(1).max(50).optional(),
  mentorTopics: z.array(z.string().trim()).optional(),
  education: z
    .array(
      z.object({
        institution: z.string().trim().min(1),
        degree: z.string().trim().min(1),
        fieldOfStudy: z.string().trim().optional(),
        startYear: z.number().int().optional(),
        endYear: z.number().int().optional(),
      })
    )
    .optional(),
  experience: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        company: z.string().trim().min(1),
        location: z.string().trim().optional(),
        startDate: z.string().trim().optional(),
        endDate: z.string().trim().optional(),
        current: z.boolean().default(false),
        description: z.string().trim().optional(),
      })
    )
    .optional(),
});

router.put("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = updateProfileSchema.parse(req.body);
  const user = req.user!;

  Object.assign(user, input);
  await user.save();

  await cacheInvalidatePrefix("alumni:directory:");
  const engagement = await computeEngagementForUser(user._id.toString());
  const refreshed = await User.findById(user._id);

  res.json({
    profile: serializeFullProfile(refreshed || user),
    engagement,
  });
});

const privacySchema = z.object({
  profileVisibility: z.enum(["public", "alumni_only", "connections_only"]).optional(),
  showEmail: z.boolean().optional(),
  showPhone: z.boolean().optional(),
  showResumeToRecruiters: z.boolean().optional(),
  allowMentorshipRequests: z.boolean().optional(),
  allowMarketingEmails: z.boolean().optional(),
  allowSmsReminders: z.boolean().optional(),
  dataProcessingConsent: z.boolean().optional(),
});

router.get("/privacy", authenticate, (req: AuthenticatedRequest, res) => {
  res.json({ privacySettings: req.user!.privacySettings });
});

router.put("/privacy", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = privacySchema.parse(req.body);
  const user = req.user!;

  user.privacySettings = {
    ...user.privacySettings,
    ...input,
    consentUpdatedAt: new Date(),
  };

  if (typeof input.showResumeToRecruiters === "boolean" && user.resume) {
    user.resume.visibleToRecruiters = input.showResumeToRecruiters;
  }

  await user.save();
  await cacheInvalidatePrefix("alumni:directory:");
  await AuditLog.create({
    actorId: user._id,
    action: "GDPR_PRIVACY_UPDATED",
    targetType: "User",
    targetId: user._id.toString(),
    metadata: input,
  });

  res.json({ privacySettings: user.privacySettings });
});

router.get("/gdpr/export", authenticate, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!._id;

  const [connections, encryptedMessages, applications, mentorships, events, forumPosts] =
    await Promise.all([
      Connection.find({ $or: [{ requesterId: userId }, { recipientId: userId }] }).lean(),
      Message.find({ $or: [{ senderId: userId }, { recipientId: userId }] }).lean(),
      JobApplication.find({ applicantId: userId }).populate("jobId", "title company").lean(),
      MentorshipRequest.find({ $or: [{ studentId: userId }, { mentorId: userId }] }).lean(),
      Event.find({ "rsvps.userId": userId }).select("title startAt location rsvps").lean(),
      ForumPost.find({ authorId: userId }).select("title content type createdAt").lean(),
    ]);

  const decryptedMessages = encryptedMessages.map((msg) => ({
    id: msg._id,
    senderId: msg.senderId,
    recipientId: msg.recipientId,
    body: decryptText({ ciphertext: msg.encryptedBody, iv: msg.iv, authTag: msg.authTag }),
    createdAt: msg.createdAt,
  }));

  await AuditLog.create({
    actorId: userId,
    action: "GDPR_DATA_EXPORT",
    targetType: "User",
    targetId: userId.toString(),
  });

  res.json({
    exportedAt: new Date().toISOString(),
    profile: serializeFullProfile(req.user!),
    connections,
    messages: decryptedMessages,
    jobApplications: applications,
    mentorships,
    events,
    forumPosts,
  });
});

router.delete("/gdpr/erase", authenticate, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const userId = user._id;

  await Message.deleteMany({ $or: [{ senderId: userId }, { recipientId: userId }] });
  await Connection.deleteMany({ $or: [{ requesterId: userId }, { recipientId: userId }] });

  user.name = "Deleted User";
  user.email = `deleted-${userId.toString()}@anonymized.local`;
  user.passwordHash = undefined;
  user.bio = "";
  user.headline = "";
  user.phone = undefined;
  user.linkedinUrl = undefined;
  user.avatarUrl = undefined;
  user.education = [];
  user.experience = [];
  user.skills = [];
  user.expertise = [];
  user.interests = [];
  await deleteStoredFile(user.resume?.storageKey, user.resume?.storageProvider);
  user.resume = { visibleToRecruiters: false };
  user.isMentorAvailable = false;
  user.status = "suspended";
  user.tokenVersion += 1;
  user.privacySettings.dataProcessingConsent = false;
  user.privacySettings.consentUpdatedAt = new Date();
  await user.save();

  await cacheInvalidatePrefix("alumni:directory:");
  await AuditLog.create({
    actorId: userId,
    action: "GDPR_ACCOUNT_ERASURE",
    targetType: "User",
    targetId: userId.toString(),
  });

  res.json({
    message: "Your personal data has been erased and your account anonymized in compliance with GDPR.",
  });
});

router.get("/:id", authenticate, async (req: AuthenticatedRequest, res) => {
  const target = await User.findById(req.params.id);
  if (!target || target.status !== "active") {
    throw new HttpError(404, "USER_NOT_FOUND", "User profile not found.");
  }

  const isSelf = target._id.toString() === req.user!._id.toString();
  const isAdmin = req.user!.role === "admin";

  if (!isSelf && !isAdmin && target.privacySettings.profileVisibility === "connections_only") {
    const connected = await Connection.exists({
      status: "accepted",
      $or: [
        { requesterId: req.user!._id, recipientId: target._id },
        { requesterId: target._id, recipientId: req.user!._id },
      ],
    });
    if (!connected) {
      throw new HttpError(
        403,
        "PROFILE_PRIVATE",
        "This profile is visible only to accepted connections."
      );
    }
  }

  const profile = serializeFullProfile(target);
  if (!isSelf && !isAdmin) {
    if (!target.privacySettings.showEmail) {
      (profile as { email?: string }).email = undefined;
    }
    if (!target.privacySettings.showPhone) {
      profile.phone = undefined;
    }
    if (!target.privacySettings.showResumeToRecruiters) {
      (profile as { resume?: unknown }).resume = undefined;
    }
  }

  res.json({ profile });
});

export default router;
