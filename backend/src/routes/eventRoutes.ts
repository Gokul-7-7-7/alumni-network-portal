import { Router } from "express";
import { z } from "zod";
import { authenticate, requireRoles, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { Event } from "../models/Event.ts";
import { ReminderLog } from "../models/ReminderLog.ts";
import { User } from "../models/User.ts";
import { computeEngagementForUser } from "../services/aiService.ts";
import { provisionVirtualMeeting } from "../services/meetingService.ts";
import {
  createAndEmitNotification,
  sendEmailAlert,
  sendSmsAlert,
} from "../services/notificationDeliveryService.ts";
import { emitPortalSync, emitToRole } from "../socket/index.ts";

const router = Router();

router.get("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
  const includePending = req.query.includePending === "true" && req.user!.role === "admin";

  const filter: Record<string, unknown> = includePending ? {} : { status: "approved" };
  if (category) filter.category = category;

  const events = await Event.find(filter).sort({ startAt: 1 });
  const currentUserId = req.user!._id.toString();

  res.json({
    events: events.map((ev) => {
      const myRsvp = ev.rsvps.find((r) => r.userId.toString() === currentUserId);
      const goingCount = ev.rsvps.filter((r) => r.status === "going").length;
      return {
        id: ev._id.toString(),
        title: ev.title,
        description: ev.description,
        category: ev.category,
        startAt: ev.startAt,
        endAt: ev.endAt,
        location: ev.location,
        isVirtual: ev.isVirtual,
        meetingProvider: ev.meetingProvider,
        meetingUrl: ev.meetingUrl,
        meetingId: ev.meetingId,
        recordingUrl: ev.recordingUrl,
        organizerLabel: ev.organizerLabel,
        capacity: ev.capacity,
        status: ev.status,
        goingCount,
        myRsvpStatus: myRsvp?.status || null,
      };
    }),
  });
});

router.post("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const input = z
    .object({
      title: z.string().trim().min(3),
      description: z.string().trim().optional().default(""),
      category: z
        .enum(["networking", "reunion", "webinar", "workshop", "career_fair"])
        .optional()
        .default("networking"),
      startAt: z.string().datetime().or(z.coerce.date()),
      endAt: z.string().datetime().or(z.coerce.date()).optional(),
      location: z.string().trim().optional().default("Campus Auditorium"),
      isVirtual: z.boolean().optional().default(false),
      meetingProvider: z.enum(["zoom", "google_meet", "none"]).optional().default("none"),
      capacity: z.number().int().positive().optional(),
    })
    .parse(req.body);

  const startDate = new Date(input.startAt);
  const endDate = input.endAt
    ? new Date(input.endAt)
    : new Date(startDate.getTime() + 90 * 60 * 1000);

  let meetingUrl: string | undefined;
  let meetingId: string | undefined;
  const resolvedProvider =
    input.isVirtual && input.meetingProvider === "none" ? "zoom" : input.meetingProvider;

  if (input.isVirtual && resolvedProvider !== "none") {
    const meeting = await provisionVirtualMeeting({
      title: input.title,
      startAt: startDate,
      provider: resolvedProvider,
    });
    meetingUrl = meeting.meetingUrl;
    meetingId = meeting.meetingId;
  }

  const isAdmin = req.user!.role === "admin";
  const batchSuffix = req.user!.batch ? ` ('${req.user!.batch.slice(-2)})` : "";

  const event = await Event.create({
    title: input.title,
    description: input.description,
    category: input.category,
    startAt: startDate,
    endAt: endDate,
    location: input.location,
    isVirtual: input.isVirtual,
    meetingProvider: resolvedProvider,
    meetingUrl,
    meetingId,
    organizerId: req.user!._id,
    organizerLabel: `${req.user!.name}${batchSuffix}`,
    capacity: input.capacity,
    status: isAdmin ? "approved" : "pending",
    ...(isAdmin ? { moderatedBy: req.user!._id, moderatedAt: new Date() } : {}),
  });

  if (!isAdmin) {
    emitToRole("admin", "notification:new", {
      type: "event_reminder",
      title: "New event pending approval",
      body: `${event.title} submitted by ${event.organizerLabel}`,
    });
  }

  await computeEngagementForUser(req.user!._id.toString());
  emitPortalSync("event:created");

  res.status(201).json({
    event: {
      id: event._id.toString(),
      ...event.toObject(),
    },
    message: isAdmin ? "Event published." : "Event submitted! Pending admin approval.",
  });
});

router.post("/:id/rsvp", authenticate, async (req: AuthenticatedRequest, res) => {
  const event = await Event.findById(req.params.id);
  if (!event || event.status !== "approved") {
    throw new HttpError(404, "EVENT_NOT_FOUND", "Approved event not found.");
  }

  const input = z
    .object({
      status: z.enum(["going", "interested", "cancelled"]).default("going"),
      remindEmail: z.boolean().optional().default(true),
      remindSms: z.boolean().optional().default(false),
    })
    .parse(req.body || {});

  const userId = req.user!._id.toString();
  const idx = event.rsvps.findIndex((r) => r.userId.toString() === userId);
  if (idx >= 0) {
    event.rsvps[idx].status = input.status;
    event.rsvps[idx].remindEmail = input.remindEmail;
    event.rsvps[idx].remindSms = input.remindSms;
    event.rsvps[idx].rsvpedAt = new Date();
  } else {
    event.rsvps.push({
      userId: req.user!._id,
      status: input.status,
      remindEmail: input.remindEmail,
      remindSms: input.remindSms,
      rsvpedAt: new Date(),
    });
  }

  await event.save();
  await computeEngagementForUser(userId);
  emitPortalSync("event:rsvp");

  res.json({
    eventId: event._id.toString(),
    rsvpStatus: input.status,
    goingCount: event.rsvps.filter((r) => r.status === "going").length,
  });
});

router.post("/:id/meeting", authenticate, async (req: AuthenticatedRequest, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) throw new HttpError(404, "EVENT_NOT_FOUND", "Event not found.");

  const isOrganizer = event.organizerId.toString() === req.user!._id.toString();
  if (!isOrganizer && req.user!.role !== "admin") {
    throw new HttpError(403, "FORBIDDEN", "Only the event organizer or admin can create meeting links.");
  }

  const { provider } = z
    .object({ provider: z.enum(["zoom", "google_meet"]).default("zoom") })
    .parse(req.body || {});

  const meeting = await provisionVirtualMeeting({
    title: event.title,
    startAt: event.startAt,
    provider,
  });

  event.isVirtual = true;
  event.meetingProvider = meeting.provider;
  event.meetingId = meeting.meetingId;
  event.meetingUrl = meeting.meetingUrl;
  await event.save();

  res.json({ meeting, eventId: event._id.toString() });
});

router.post(
  "/:id/reminders/send",
  authenticate,
  requireRoles("admin", "faculty", "alumni"),
  async (req: AuthenticatedRequest, res) => {
    const event = await Event.findById(req.params.id);
    if (!event) throw new HttpError(404, "EVENT_NOT_FOUND", "Event not found.");

    const isOrganizer = event.organizerId.toString() === req.user!._id.toString();
    if (!isOrganizer && req.user!.role !== "admin") {
      throw new HttpError(403, "FORBIDDEN", "Only the event organizer or admin can send reminders.");
    }

    const activeRsvps = event.rsvps.filter((r) => r.status === "going" || r.status === "interested");
    const userIds = activeRsvps.map((r) => r.userId);
    const attendees = await User.find({ _id: { $in: userIds }, status: "active" });
    const attendeeMap = new Map(attendees.map((u) => [u._id.toString(), u]));

    let emailCount = 0;
    let smsCount = 0;

    for (const rsvp of activeRsvps) {
      const user = attendeeMap.get(rsvp.userId.toString());
      if (!user) continue;

      const timeStr = event.startAt.toUTCString();
      const bodyText = `Reminder: "${event.title}" starts at ${timeStr}. ${
        event.meetingUrl ? `Join link: ${event.meetingUrl}` : `Location: ${event.location}`
      }`;

      if (rsvp.remindEmail && user.privacySettings.allowMarketingEmails !== false) {
        await sendEmailAlert({
          to: user.email,
          userId: user._id.toString(),
          eventId: event._id.toString(),
          subject: `Event Reminder: ${event.title}`,
          body: bodyText,
        });
        emailCount += 1;
      }

      if (rsvp.remindSms && user.privacySettings.allowSmsReminders !== false) {
        await sendSmsAlert({
          to: user.phone || "+910000000000",
          userId: user._id.toString(),
          eventId: event._id.toString(),
          body: bodyText,
        });
        smsCount += 1;
      }

      await createAndEmitNotification({
        userId: user._id.toString(),
        type: "event_reminder",
        title: `Upcoming Event: ${event.title}`,
        body: bodyText,
        metadata: { eventId: event._id.toString() },
      });
    }

    event.remindersSentAt.push(new Date());
    await event.save();

    res.json({
      eventId: event._id.toString(),
      emailCount,
      smsCount,
      totalAttendeesNotified: activeRsvps.length,
    });
  }
);

router.get("/:id/reminders", authenticate, async (req, res) => {
  const logs = await ReminderLog.find({ eventId: req.params.id }).sort({ sentAt: -1 });
  res.json({ logs });
});

export default router;
