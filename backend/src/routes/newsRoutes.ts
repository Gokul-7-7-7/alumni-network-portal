import { Router } from "express";
import { z } from "zod";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { NewsContent } from "../models/NewsContent.ts";
import { formatDisplayLabel } from "../models/User.ts";
import { computeEngagementForUser } from "../services/aiService.ts";
import { emitPortalSync } from "../socket/index.ts";

const router = Router();

function formatNoticeDate(date: Date): string {
  return date.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
}

router.get("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const type = typeof req.query.type === "string" ? req.query.type.trim() : "";
  const filter: Record<string, unknown> =
    req.user!.role === "admin"
      ? { status: { $ne: "rejected" } }
      : { status: "published" };

  if (type) filter.type = type;

  const items = await NewsContent.find(filter).sort({ pinned: -1, createdAt: -1 });
  res.json({
    items: items.map((item) => ({
      id: item._id.toString(),
      type: item.type,
      title: item.title,
      summary: item.summary,
      content: item.content,
      message: item.content,
      authorLabel: item.authorLabel,
      tags: item.tags,
      status: item.status,
      pinned: item.pinned,
      likesCount: item.likes.length,
      createdAt: formatNoticeDate(item.publishedAt || item.createdAt),
      publishedAt: item.publishedAt,
    })),
  });
});

router.post("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      type: z.enum(["notice", "success_story", "blog", "newsletter"]).default("blog"),
      title: z.string().trim().min(2),
      summary: z.string().trim().optional().default(""),
      content: z.string().trim().min(2).optional(),
      message: z.string().trim().min(2).optional(),
      tags: z.array(z.string().trim()).optional().default([]),
      pinned: z.boolean().optional().default(false),
    })
    .parse(req.body);

  const bodyText = input.content || input.message || "";
  if (!bodyText) {
    throw new HttpError(400, "CONTENT_REQUIRED", "Content or message text is required.");
  }

  const isPrivileged = req.user!.role === "admin" || req.user!.role === "faculty";
  if ((input.type === "notice" || input.type === "newsletter") && !isPrivileged) {
    throw new HttpError(
      403,
      "FORBIDDEN",
      "Only admin or faculty can publish institutional announcements and newsletters."
    );
  }

  const status =
    input.type === "notice" || input.type === "newsletter" || isPrivileged
      ? "published"
      : "published";

  const created = await NewsContent.create({
    type: input.type,
    title: input.title,
    summary: input.summary || bodyText.slice(0, 140),
    content: bodyText,
    authorId: req.user!._id,
    authorLabel: formatDisplayLabel(req.user!),
    tags: input.tags,
    pinned: input.pinned && isPrivileged,
    status,
    publishedAt: new Date(),
  });

  await computeEngagementForUser(req.user!._id.toString());
  emitPortalSync("news:published");

  res.status(201).json({
    item: {
      id: created._id.toString(),
      type: created.type,
      title: created.title,
      message: created.content,
      content: created.content,
      createdAt: formatNoticeDate(created.publishedAt),
    },
  });
});

router.post("/:id/like", authenticate, async (req: AuthenticatedRequest, res) => {
  const item = await NewsContent.findById(req.params.id);
  if (!item) throw new HttpError(404, "CONTENT_NOT_FOUND", "Article or story not found.");

  const userIdStr = req.user!._id.toString();
  const liked = item.likes.some((id) => id.toString() === userIdStr);
  if (liked) {
    item.likes = item.likes.filter((id) => id.toString() !== userIdStr);
  } else {
    item.likes.push(req.user!._id);
  }
  await item.save();
  res.json({ likesCount: item.likes.length, liked: !liked });
});

export default router;
