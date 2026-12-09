import { Router } from "express";
import { z } from "zod";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { ForumGroup, ForumPost, Poll } from "../models/Forum.ts";
import { formatDisplayLabel } from "../models/User.ts";
import { analyzeDiscussionText, computeEngagementForUser } from "../services/aiService.ts";
import { createAndEmitNotification } from "../services/notificationDeliveryService.ts";
import { emitToRole } from "../socket/index.ts";

const router = Router();

router.get("/groups", authenticate, async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
  const filter: Record<string, unknown> = { isArchived: false };
  if (category) filter.category = category;

  const groups = await ForumGroup.find(filter).sort({ createdAt: -1 });
  res.json({
    groups: groups.map((g) => ({
      id: g._id.toString(),
      name: g.name,
      slug: g.slug,
      description: g.description,
      category: g.category,
      tag: g.tag,
      membersCount: g.members.length,
    })),
  });
});

router.post("/groups", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      name: z.string().trim().min(3),
      description: z.string().trim().optional().default(""),
      category: z.enum(["industry", "location", "batch", "general"]).default("general"),
      tag: z.string().trim().optional().default(""),
    })
    .parse(req.body);

  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const group = await ForumGroup.create({
    name: input.name,
    slug: `${slug}-${Date.now().toString(36)}`,
    description: input.description,
    category: input.category,
    tag: input.tag,
    createdBy: req.user!._id,
    members: [req.user!._id],
  });

  res.status(201).json({ group });
});

router.post("/groups/:id/join", authenticate, async (req: AuthenticatedRequest, res) => {
  const group = await ForumGroup.findByIdAndUpdate(
    req.params.id,
    { $addToSet: { members: req.user!._id } },
    { new: true }
  );
  if (!group) throw new HttpError(404, "GROUP_NOT_FOUND", "Forum group not found.");
  res.json({ groupId: group._id.toString(), membersCount: group.members.length });
});

router.get("/posts", authenticate, async (req: AuthenticatedRequest, res) => {
  const groupId = typeof req.query.groupId === "string" ? req.query.groupId : "";
  const type = typeof req.query.type === "string" ? req.query.type : "";

  const filter: Record<string, unknown> =
    req.user!.role === "admin"
      ? { moderationStatus: { $ne: "removed" } }
      : { moderationStatus: "approved" };

  if (groupId) filter.groupId = groupId;
  if (type) filter.type = type;

  const posts = await ForumPost.find(filter).sort({ createdAt: -1 }).limit(50);
  res.json({ posts });
});

router.post("/posts", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      groupId: z.string().min(1),
      type: z.enum(["discussion", "question", "experience"]).default("discussion"),
      title: z.string().trim().min(3),
      content: z.string().trim().min(3),
      tags: z.array(z.string().trim()).optional().default([]),
    })
    .parse(req.body);

  const group = await ForumGroup.findById(input.groupId);
  if (!group) throw new HttpError(404, "GROUP_NOT_FOUND", "Forum group not found.");

  const sentiment = analyzeDiscussionText(`${input.title} ${input.content}`);
  const moderationStatus = sentiment.flagged ? "flagged" : "approved";

  const post = await ForumPost.create({
    groupId: group._id,
    authorId: req.user!._id,
    authorLabel: formatDisplayLabel(req.user!),
    type: input.type,
    title: input.title,
    content: input.content,
    tags: input.tags,
    sentiment,
    moderationStatus,
  });

  if (sentiment.flagged) {
    emitToRole("admin", "notification:new", {
      type: "forum_reply",
      title: "AI flagged forum post for moderation",
      body: `"${post.title}" flagged (${sentiment.reasons.join("; ")})`,
    });
  }

  await computeEngagementForUser(req.user!._id.toString());

  res.status(201).json({
    post,
    moderationWarning: sentiment.flagged
      ? "Your post was flagged by automated spam/sentiment moderation and queued for admin review."
      : null,
  });
});

router.post("/posts/:id/replies", authenticate, async (req: AuthenticatedRequest, res) => {
  const post = await ForumPost.findById(req.params.id);
  if (!post || post.moderationStatus === "removed") {
    throw new HttpError(404, "POST_NOT_FOUND", "Forum post not found.");
  }

  const { content } = z.object({ content: z.string().trim().min(1) }).parse(req.body);
  const sentiment = analyzeDiscussionText(content);

  post.replies.push({
    authorId: req.user!._id,
    authorLabel: formatDisplayLabel(req.user!),
    content,
    isAcceptedAnswer: false,
    upvotes: [],
    sentiment,
    createdAt: new Date(),
  } as never);

  await post.save();
  await computeEngagementForUser(req.user!._id.toString());

  if (post.authorId.toString() !== req.user!._id.toString()) {
    await createAndEmitNotification({
      userId: post.authorId.toString(),
      type: "forum_reply",
      title: `New reply on "${post.title}"`,
      body: `${req.user!.name}: ${content.slice(0, 100)}`,
    });
  }

  res.status(201).json({ post });
});

router.post("/posts/:id/upvote", authenticate, async (req: AuthenticatedRequest, res) => {
  const post = await ForumPost.findById(req.params.id);
  if (!post) throw new HttpError(404, "POST_NOT_FOUND", "Forum post not found.");

  const userIdStr = req.user!._id.toString();
  const already = post.upvotes.some((id) => id.toString() === userIdStr);
  if (already) {
    post.upvotes = post.upvotes.filter((id) => id.toString() !== userIdStr);
  } else {
    post.upvotes.push(req.user!._id);
  }
  await post.save();
  res.json({ upvotesCount: post.upvotes.length, upvoted: !already });
});

router.get("/polls", authenticate, async (_req, res) => {
  const polls = await Poll.find().sort({ createdAt: -1 }).limit(30);
  res.json({
    polls: polls.map((poll) => ({
      id: poll._id.toString(),
      question: poll.question,
      allowMultiple: poll.allowMultiple,
      status: poll.status,
      options: poll.options.map((opt) => ({
        id: opt._id.toString(),
        text: opt.text,
        votesCount: opt.votes.length,
      })),
    })),
  });
});

router.post("/polls", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      groupId: z.string().optional(),
      question: z.string().trim().min(5),
      options: z.array(z.string().trim().min(1)).min(2).max(8),
      allowMultiple: z.boolean().optional().default(false),
    })
    .parse(req.body);

  const poll = await Poll.create({
    groupId: input.groupId,
    question: input.question,
    options: input.options.map((text) => ({ text, votes: [] })) as never,
    allowMultiple: input.allowMultiple,
    createdBy: req.user!._id,
  });

  res.status(201).json({ poll });
});

router.post("/polls/:id/vote", authenticate, async (req: AuthenticatedRequest, res) => {
  const poll = await Poll.findById(req.params.id);
  if (!poll || poll.status !== "active") {
    throw new HttpError(404, "POLL_NOT_FOUND", "Active poll not found.");
  }

  const { optionId } = z.object({ optionId: z.string().min(1) }).parse(req.body);
  const targetOption = poll.options.find((o) => o._id.toString() === optionId);
  if (!targetOption) {
    throw new HttpError(400, "INVALID_OPTION", "Selected poll option does not exist.");
  }

  const userIdStr = req.user!._id.toString();
  if (!poll.allowMultiple) {
    for (const opt of poll.options) {
      opt.votes = opt.votes.filter((id) => id.toString() !== userIdStr);
    }
  }

  if (!targetOption.votes.some((id) => id.toString() === userIdStr)) {
    targetOption.votes.push(req.user!._id);
  }

  await poll.save();
  res.json({
    pollId: poll._id.toString(),
    options: poll.options.map((opt) => ({
      id: opt._id.toString(),
      text: opt.text,
      votesCount: opt.votes.length,
    })),
  });
});

export default router;
