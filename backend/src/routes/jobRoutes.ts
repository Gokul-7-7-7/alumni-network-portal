import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { env } from "../config/env.ts";
import { authenticate, requireRoles, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { Job } from "../models/Job.ts";
import { JobApplication } from "../models/JobApplication.ts";
import { User } from "../models/User.ts";
import { computeEngagementForUser, recommendJobsForUser } from "../services/aiService.ts";
import { createAndEmitNotification } from "../services/notificationDeliveryService.ts";
import { deleteStoredFile, readStoredFile, storeUploadedFile } from "../services/storageService.ts";
import { emitPortalSync, emitToRole } from "../socket/index.ts";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/octet-stream",
    ];
    const validExt = /\.(pdf|doc|docx)$/i.test(file.originalname);
    if (allowed.includes(file.mimetype) || validExt) {
      cb(null, true);
    } else {
      cb(new HttpError(400, "INVALID_FILE_TYPE", "Only PDF, DOC, and DOCX files are supported."));
    }
  },
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

router.get("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const query = z
    .object({
      q: z.string().trim().optional().default(""),
      company: z.string().trim().optional().default(""),
      location: z.string().trim().optional().default(""),
      employmentType: z.string().trim().optional().default(""),
      skill: z.string().trim().optional().default(""),
      includePendingMine: z.string().optional().default(""),
    })
    .parse(req.query);

  const filter: Record<string, unknown> = { status: "approved" };
  if (query.includePendingMine === "true") {
    delete filter.status;
    filter.$or = [{ status: "approved" }, { postedBy: req.user!._id }];
  }

  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), "i");
    filter.$and = [
      {
        $or: [
          { title: rx },
          { company: rx },
          { location: rx },
          { description: rx },
          { skillsRequired: rx },
        ],
      },
    ];
  }
  if (query.company) filter.company = new RegExp(escapeRegex(query.company), "i");
  if (query.location) filter.location = new RegExp(escapeRegex(query.location), "i");
  if (query.employmentType) filter.employmentType = query.employmentType;
  if (query.skill) filter.skillsRequired = new RegExp(escapeRegex(query.skill), "i");

  const [jobs, myApplications] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }),
    JobApplication.find({ applicantId: req.user!._id }).lean(),
  ]);

  const appliedMap = new Map<string, string>();
  for (const app of myApplications) {
    appliedMap.set(app.jobId.toString(), app.status);
  }

  res.json({
    jobs: jobs.map((job) => {
      const id = job._id.toString();
      const applicationStatus = appliedMap.get(id) || null;
      return {
        id,
        title: job.title,
        company: job.company,
        location: job.location,
        employmentType: job.employmentType,
        compensation: job.compensation,
        description: job.description,
        skillsRequired: job.skillsRequired,
        industry: job.industry,
        remote: job.remote,
        postedBy: job.postedBy.toString(),
        postedByLabel: job.postedByLabel,
        status: job.status,
        applicantsCount: job.applicantsCount,
        applied: Boolean(applicationStatus),
        applicationStatus,
        createdAt: job.createdAt,
      };
    }),
  });
});

router.get("/recommendations", authenticate, async (req: AuthenticatedRequest, res) => {
  const [jobs, myApplications] = await Promise.all([
    Job.find({ status: "approved" }),
    JobApplication.find({ applicantId: req.user!._id }).lean(),
  ]);
  const appliedSet = new Set(myApplications.map((a) => a.jobId.toString()));

  const ranked = recommendJobsForUser(req.user!, jobs);

  res.json({
    recommendations: ranked.map((item) => ({
      id: item.job._id.toString(),
      title: item.job.title,
      company: item.job.company,
      location: item.job.location,
      employmentType: item.job.employmentType,
      compensation: item.job.compensation,
      skillsRequired: item.job.skillsRequired,
      applied: appliedSet.has(item.job._id.toString()),
      matchScore: item.matchScore,
      matchReasons: item.matchReasons,
    })),
  });
});

router.get("/applications/me", authenticate, async (req: AuthenticatedRequest, res) => {
  const applications = await JobApplication.find({ applicantId: req.user!._id })
    .populate("jobId", "title company location compensation employmentType status")
    .sort({ createdAt: -1 });

  res.json({ applications });
});

router.post(
  "/resumes/upload",
  authenticate,
  upload.single("file"),
  async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = z
      .object({
        fileName: z.string().trim().optional(),
        visibleToRecruiters: z
          .union([z.boolean(), z.string()])
          .optional()
          .transform((val) => {
            if (typeof val === "boolean") return val;
            if (typeof val === "string") return val !== "false";
            return undefined;
          }),
      })
      .parse(req.body || {});

    if (req.file) {
      const previousKey = user.resume?.storageKey;
      const previousProvider = user.resume?.storageProvider;
      const stored = await storeUploadedFile({
        folder: "resumes",
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        buffer: req.file.buffer,
        publicUrlBase: `/api/jobs/resumes/${user._id.toString()}/download`,
      });
      await deleteStoredFile(previousKey, previousProvider);
      const finalFileName = body.fileName || req.file.originalname;
      user.resume = {
        ...stored,
        fileName: finalFileName,
        uploadedAt: new Date(),
        visibleToRecruiters:
          body.visibleToRecruiters ?? user.resume?.visibleToRecruiters ?? true,
      };
    } else if (body.fileName) {
      user.resume = {
        ...user.resume,
        fileName: body.fileName,
        originalName: body.fileName,
        uploadedAt: new Date(),
        visibleToRecruiters:
          body.visibleToRecruiters ?? user.resume?.visibleToRecruiters ?? true,
      };
    } else {
      throw new HttpError(400, "RESUME_REQUIRED", "Provide a resume file or fileName.");
    }

    if (body.visibleToRecruiters !== undefined) {
      user.privacySettings.showResumeToRecruiters = body.visibleToRecruiters;
    }

    await user.save();
    emitPortalSync("resume:updated");

    res.json({
      resume: user.resume,
      message: `Resume updated: ${user.resume.fileName}`,
    });
  }
);

router.get("/resumes/:userId/download", authenticate, async (req: AuthenticatedRequest, res) => {
  const target = await User.findById(req.params.userId);
  if (!target || !target.resume?.fileName) {
    throw new HttpError(404, "RESUME_NOT_FOUND", "Resume not found.");
  }

  const isSelf = target._id.toString() === req.user!._id.toString();
  const isPrivileged = req.user!.role === "admin" || req.user!.role === "alumni" || req.user!.role === "faculty";

  if (!isSelf && (!isPrivileged || !target.privacySettings.showResumeToRecruiters || !target.resume.visibleToRecruiters)) {
    throw new HttpError(403, "RESUME_PRIVATE", "This user's resume is not visible to recruiters.");
  }

  if (!target.resume.storageKey) {
    res.json({
      fileName: target.resume.fileName,
      uploadedAt: target.resume.uploadedAt,
      note: "Metadata-only seeded resume entry (no binary file uploaded yet).",
    });
    return;
  }

  const buffer = await readStoredFile(target.resume.storageKey, target.resume.storageProvider);
  if (!buffer) {
    throw new HttpError(404, "FILE_MISSING", "Stored resume file could not be found.");
  }

  res.setHeader("Content-Type", target.resume.mimeType || "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${target.resume.fileName.replace(/"/g, "")}"`
  );
  res.send(buffer);
});

router.post(
  "/",
  authenticate,
  requireRoles("alumni", "faculty", "admin"),
  async (req: AuthenticatedRequest, res) => {
    const input = z
      .object({
        title: z.string().trim().min(2, "Job title is required."),
        company: z.string().trim().min(2, "Company name is required."),
        location: z.string().trim().optional().default("Remote"),
        employmentType: z
          .enum(["full-time", "internship", "part-time", "contract"])
          .optional()
          .default("internship"),
        compensation: z.string().trim().optional().default("Competitive"),
        description: z.string().trim().optional().default(""),
        skillsRequired: z.array(z.string().trim()).optional().default([]),
        experienceLevel: z.string().trim().optional().default("Entry / Intern"),
        industry: z.string().trim().optional().default("Technology"),
        remote: z.boolean().optional().default(false),
        source: z.enum(["portal", "linkedin"]).optional().default("portal"),
        externalUrl: z.string().trim().optional(),
      })
      .parse(req.body);

    const isAdmin = req.user!.role === "admin";
    const batchSuffix = req.user!.batch ? ` ('${req.user!.batch.slice(-2)})` : "";

    const job = await Job.create({
      ...input,
      postedBy: req.user!._id,
      postedByLabel: `${req.user!.name}${batchSuffix}`,
      status: isAdmin ? "approved" : "pending",
      ...(isAdmin ? { moderatedBy: req.user!._id, moderatedAt: new Date() } : {}),
    });

    if (!isAdmin) {
      emitToRole("admin", "notification:new", {
        type: "job_approval",
        title: "New job pending approval",
        body: `${job.title} @ ${job.company} submitted by ${job.postedByLabel}`,
      });
    }

    await computeEngagementForUser(req.user!._id.toString());
    emitPortalSync("job:created");

    res.status(201).json({
      job: {
        id: job._id.toString(),
        ...job.toObject(),
      },
      message: isAdmin
        ? "Job published directly."
        : "Job posted! Pending placement admin approval.",
    });
  }
);

router.post("/:id/apply", authenticate, async (req: AuthenticatedRequest, res) => {
  const job = await Job.findById(req.params.id);
  if (!job || job.status !== "approved") {
    throw new HttpError(404, "JOB_NOT_FOUND", "Approved job opening not found.");
  }

  const input = z
    .object({
      coverNote: z.string().trim().optional().default(""),
    })
    .parse(req.body || {});

  const existing = await JobApplication.findOne({
    jobId: job._id,
    applicantId: req.user!._id,
  });

  if (existing) {
    res.json({ application: existing, alreadyApplied: true });
    return;
  }

  const application = await JobApplication.create({
    jobId: job._id,
    applicantId: req.user!._id,
    resumeFileName: req.user!.resume?.fileName || "Profile Resume",
    resumeUrl: req.user!.resume?.url,
    coverNote: input.coverNote,
    status: "submitted",
  });

  job.applicantsCount += 1;
  await job.save();

  await createAndEmitNotification({
    userId: job.postedBy.toString(),
    type: "job_approval",
    title: `New application for ${job.title}`,
    body: `${req.user!.name} applied to ${job.title} @ ${job.company}.`,
    metadata: { jobId: job._id.toString(), applicationId: application._id.toString() },
  });

  await computeEngagementForUser(req.user!._id.toString());
  emitPortalSync("job:applied");

  res.status(201).json({
    application,
    message: `Applied to ${job.title}`,
  });
});

router.get("/:id/applications", authenticate, async (req: AuthenticatedRequest, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) {
    throw new HttpError(404, "JOB_NOT_FOUND", "Job not found.");
  }
  const isPoster = job.postedBy.toString() === req.user!._id.toString();
  if (!isPoster && req.user!.role !== "admin" && req.user!.role !== "faculty") {
    throw new HttpError(403, "FORBIDDEN", "Not authorized to inspect applicants.");
  }

  const applications = await JobApplication.find({ jobId: job._id })
    .populate("applicantId", "name email batch department skills resume privacySettings")
    .sort({ createdAt: -1 });

  res.json({ applications });
});

router.patch(
  "/:jobId/applications/:appId",
  authenticate,
  async (req: AuthenticatedRequest, res) => {
    const job = await Job.findById(req.params.jobId);
    if (!job) throw new HttpError(404, "JOB_NOT_FOUND", "Job not found.");

    const isPoster = job.postedBy.toString() === req.user!._id.toString();
    if (!isPoster && req.user!.role !== "admin") {
      throw new HttpError(403, "FORBIDDEN", "Only the job poster or admin can update status.");
    }

    const { status } = z
      .object({
        status: z.enum(["submitted", "shortlisted", "interview", "rejected", "hired"]),
      })
      .parse(req.body);

    const application = await JobApplication.findOneAndUpdate(
      { _id: req.params.appId, jobId: job._id },
      { $set: { status } },
      { new: true }
    );
    if (!application) throw new HttpError(404, "APPLICATION_NOT_FOUND", "Application not found.");

    await createAndEmitNotification({
      userId: application.applicantId.toString(),
      type: "job_approval",
      title: `Application ${status}: ${job.title}`,
      body: `Your application to ${job.title} @ ${job.company} is now "${status}".`,
    });

    res.json({ application });
  }
);

export default router;
