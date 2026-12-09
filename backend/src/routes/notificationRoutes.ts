import { Router } from "express";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { Notification } from "../models/Notification.ts";

const router = Router();

router.get("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!._id;
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ userId, read: false }),
  ]);

  res.json({ notifications, unreadCount });
});

router.patch("/:id/read", authenticate, async (req: AuthenticatedRequest, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user!._id },
    { $set: { read: true } },
    { new: true }
  );
  if (!notification) {
    throw new HttpError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
  }
  res.json({ notification });
});

router.post("/read-all", authenticate, async (req: AuthenticatedRequest, res) => {
  const result = await Notification.updateMany(
    { userId: req.user!._id, read: false },
    { $set: { read: true } }
  );
  res.json({ updatedCount: result.modifiedCount });
});

export default router;
