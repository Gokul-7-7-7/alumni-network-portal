import { Router } from "express";
import { z } from "zod";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { buildConversationKey, Message } from "../models/Message.ts";
import { formatDisplayLabel, getInitials, User } from "../models/User.ts";
import { createAndEmitNotification } from "../services/notificationDeliveryService.ts";
import { emitToUser } from "../socket/index.ts";
import { decryptText, encryptText } from "../utils/crypto.ts";

const router = Router();

router.get("/conversations", authenticate, async (req: AuthenticatedRequest, res) => {
  const currentUserId = req.user!._id.toString();
  const docs = await Message.find({
    $or: [{ senderId: currentUserId }, { recipientId: currentUserId }],
  })
    .populate("senderId", "name batch role")
    .populate("recipientId", "name batch role")
    .sort({ createdAt: -1 });

  const grouped = new Map<
    string,
    {
      id: string;
      conversationKey: string;
      peerId: string;
      initials: string;
      sender: string;
      preview: string;
      replies: string[];
      lastMessageAt: Date;
    }
  >();

  const chronological = [...docs].reverse();
  for (const doc of chronological) {
    const senderPop = doc.senderId as unknown as {
      _id: { toString(): string };
      name: string;
      batch: string;
      role: string;
    };
    const recipientPop = doc.recipientId as unknown as {
      _id: { toString(): string };
      name: string;
      batch: string;
      role: string;
    };
    const isMine = senderPop._id.toString() === currentUserId;
    const peer = isMine ? recipientPop : senderPop;
    const peerId = peer._id.toString();

    const plaintext = decryptText({
      ciphertext: doc.encryptedBody,
      iv: doc.iv,
      authTag: doc.authTag,
    });

    const existing = grouped.get(doc.conversationKey);
    const senderLabel =
      peer.role === "student"
        ? `${peer.name} (Student)`
        : peer.batch
          ? `${peer.name} (Batch ${peer.batch})`
          : peer.name;

    if (!existing) {
      grouped.set(doc.conversationKey, {
        id: doc._id.toString(),
        conversationKey: doc.conversationKey,
        peerId,
        initials: getInitials(peer.name),
        sender: senderLabel,
        preview: isMine ? `You: ${plaintext}` : plaintext,
        replies: isMine ? [plaintext] : [],
        lastMessageAt: doc.createdAt,
      });
    } else {
      existing.preview = isMine ? `You: ${plaintext}` : plaintext;
      existing.lastMessageAt = doc.createdAt;
      if (isMine) existing.replies.push(plaintext);
    }
  }

  const conversations = Array.from(grouped.values()).sort(
    (a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime()
  );

  res.json({ conversations });
});

router.get("/:peerId", authenticate, async (req: AuthenticatedRequest, res) => {
  const currentUserId = req.user!._id.toString();
  const peerId = String(req.params.peerId);
  const conversationKey = buildConversationKey(currentUserId, peerId);

  const docs = await Message.find({ conversationKey }).sort({ createdAt: 1 });
  await Message.updateMany(
    { conversationKey, recipientId: currentUserId, readAt: { $exists: false } },
    { $set: { readAt: new Date() } }
  );

  res.json({
    conversationKey,
    messages: docs.map((doc) => ({
      id: doc._id.toString(),
      senderId: doc.senderId.toString(),
      recipientId: doc.recipientId.toString(),
      body: decryptText({
        ciphertext: doc.encryptedBody,
        iv: doc.iv,
        authTag: doc.authTag,
      }),
      readAt: doc.readAt,
      createdAt: doc.createdAt,
    })),
  });
});

router.post("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      recipientId: z.string().min(1),
      body: z.string().trim().min(1, "Message text cannot be empty.").max(4000),
    })
    .parse(req.body);

  const senderId = req.user!._id.toString();
  if (senderId === input.recipientId) {
    throw new HttpError(400, "INVALID_RECIPIENT", "You cannot send a message to yourself.");
  }

  const recipient = await User.findById(input.recipientId);
  if (!recipient || recipient.status !== "active") {
    throw new HttpError(404, "RECIPIENT_NOT_FOUND", "Recipient user not found.");
  }

  const encrypted = encryptText(input.body);
  const conversationKey = buildConversationKey(senderId, input.recipientId);

  const message = await Message.create({
    conversationKey,
    senderId,
    recipientId: input.recipientId,
    encryptedBody: encrypted.ciphertext,
    iv: encrypted.iv,
    authTag: encrypted.authTag,
  });

  const payload = {
    id: message._id.toString(),
    conversationKey,
    senderId,
    senderLabel: formatDisplayLabel(req.user!),
    recipientId: input.recipientId,
    body: input.body,
    createdAt: message.createdAt,
  };

  emitToUser(input.recipientId, "message:new", payload);
  emitToUser(senderId, "message:new", payload);

  await createAndEmitNotification({
    userId: input.recipientId,
    type: "message",
    title: `New message from ${req.user!.name}`,
    body: input.body.slice(0, 120),
    metadata: { conversationKey, senderId },
  });

  res.status(201).json({ message: payload });
});

export default router;
