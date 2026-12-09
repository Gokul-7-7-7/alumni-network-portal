import { Router } from "express";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { Connection } from "../models/Connection.ts";
import { Event } from "../models/Event.ts";
import { Job } from "../models/Job.ts";
import { JobApplication } from "../models/JobApplication.ts";
import { MentorshipRequest } from "../models/MentorshipRequest.ts";
import { Message } from "../models/Message.ts";
import { NewsContent } from "../models/NewsContent.ts";
import { formatDisplayLabel, getInitials, User } from "../models/User.ts";
import { decryptText } from "../utils/crypto.ts";

const router = Router();

function formatNoticeDate(date: Date): string {
  return date.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
}

router.get("/snapshot", authenticate, async (req: AuthenticatedRequest, res) => {
  const currentUser = req.user!;
  const currentUserId = currentUser._id.toString();

  const [
    alumniDocs,
    userConnections,
    userMessages,
    approvedJobs,
    myApplications,
    allUsersCount,
    alumniCount,
    studentCount,
    pendingJobs,
    pendingEvents,
    approvedEventsCount,
    mentorDocs,
    myMentorshipRequests,
    noticesDocs,
    myJobsPostedCount,
  ] = await Promise.all([
    User.find({ role: "alumni", status: "active", _id: { $ne: currentUser._id } })
      .sort({ engagementScore: -1, createdAt: 1 })
      .limit(25),
    Connection.find({
      $or: [{ requesterId: currentUser._id }, { recipientId: currentUser._id }],
    }).lean(),
    Message.find({
      $or: [{ senderId: currentUser._id }, { recipientId: currentUser._id }],
    })
      .populate("senderId", "name batch role")
      .populate("recipientId", "name batch role")
      .sort({ createdAt: 1 }),
    Job.find({ status: "approved" }).sort({ createdAt: -1 }),
    JobApplication.find({ applicantId: currentUser._id }).lean(),
    User.countDocuments({ status: "active" }),
    User.countDocuments({ role: "alumni", status: "active" }),
    User.countDocuments({ role: "student", status: "active" }),
    Job.find({ status: "pending" }).sort({ createdAt: -1 }),
    Event.find({ status: "pending" }).sort({ createdAt: -1 }),
    Event.countDocuments({ status: "approved" }),
    User.find({
      role: { $in: ["alumni", "faculty"] },
      status: "active",
      isMentorAvailable: true,
    }).sort({ engagementScore: -1, createdAt: 1 }),
    MentorshipRequest.find({
      studentId: currentUser._id,
      status: { $in: ["pending", "accepted"] },
    }).lean(),
    NewsContent.find({ type: "notice", status: "published" }).sort({ createdAt: -1 }).limit(10),
    Job.countDocuments({ postedBy: currentUser._id }),
  ]);

  const acceptedPeerIds = new Set<string>();
  for (const conn of userConnections) {
    if (conn.status !== "accepted") continue;
    const peerId =
      conn.requesterId.toString() === currentUserId
        ? conn.recipientId.toString()
        : conn.requesterId.toString();
    acceptedPeerIds.add(peerId);
  }

  const directory = alumniDocs.map((alum) => ({
    id: alum._id.toString(),
    initials: getInitials(alum.name),
    name: alum.name,
    batch: alum.batch,
    role: alum.currentRole || "Alumni",
    company: alum.company || "Partner",
    connected: acceptedPeerIds.has(alum._id.toString()),
  }));

  const conversationsMap = new Map<
    string,
    {
      id: string;
      peerId: string;
      initials: string;
      sender: string;
      preview: string;
      replies: string[];
    }
  >();

  for (const doc of userMessages) {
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
    const senderLabel =
      peer.role === "student"
        ? `${peer.name} (Student)`
        : peer.batch
          ? `${peer.name} (Batch ${peer.batch})`
          : peer.name;

    const existing = conversationsMap.get(doc.conversationKey);
    if (!existing) {
      conversationsMap.set(doc.conversationKey, {
        id: doc._id.toString(),
        peerId,
        initials: getInitials(peer.name),
        sender: senderLabel,
        preview: isMine ? `You: ${plaintext}` : plaintext,
        replies: isMine ? [plaintext] : [],
      });
    } else {
      existing.preview = isMine ? `You: ${plaintext}` : plaintext;
      if (isMine) existing.replies.push(plaintext);
    }
  }

  const appliedJobIds = new Set(myApplications.map((a) => a.jobId.toString()));
  const shortlistedCount = myApplications.filter((a) => a.status === "shortlisted").length;
  const requestedMentorIds = new Set(myMentorshipRequests.map((r) => r.mentorId.toString()));

  const jobs = approvedJobs.map((job) => ({
    id: job._id.toString(),
    title: job.title,
    company: job.company,
    location: job.location,
    compensation: job.compensation,
    applied: appliedJobIds.has(job._id.toString()),
  }));

  const mentors = mentorDocs.map((mentor) => ({
    id: mentor._id.toString(),
    initials: getInitials(mentor.name),
    name: mentor.batch ? `${mentor.name} ('${mentor.batch.slice(-2)})` : mentor.name,
    role:
      mentor.currentRole && mentor.company
        ? `${mentor.currentRole} @ ${mentor.company}`
        : mentor.headline || "Mentor",
    requested: requestedMentorIds.has(mentor._id.toString()),
  }));

  const pendingApprovals = [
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
    })),
    ...pendingEvents.map((ev) => ({
      id: ev._id.toString(),
      approvalKind: "event" as const,
      type: "Event" as const,
      title: ev.title,
      submittedBy: ev.organizerLabel,
    })),
  ];

  const notices = noticesDocs.map((n) => ({
    id: n._id.toString(),
    title: n.title,
    message: n.content,
    createdAt: formatNoticeDate(n.publishedAt || n.createdAt),
  }));

  res.json({
    session: {
      id: currentUserId,
      name: currentUser.name,
      displayLabel: formatDisplayLabel(currentUser),
      email: currentUser.email,
      role: currentUser.role,
    },
    alumniStats: {
      connections: acceptedPeerIds.size,
      jobsPosted: myJobsPostedCount,
      events: approvedEventsCount,
    },
    studentStats: {
      availableJobs: approvedJobs.length,
      myApplications: myApplications.length,
      shortlisted: shortlistedCount,
      mentors: mentors.filter((m) => m.requested).length,
    },
    adminStats: {
      totalUsers: allUsersCount,
      alumniCount,
      studentCount,
      pendingApprovals: pendingApprovals.length,
      activeJobs: approvedJobs.length,
    },
    directory,
    messages: Array.from(conversationsMap.values()),
    jobs,
    resume: {
      fileName: currentUser.resume?.fileName || "No resume uploaded",
    },
    mentors,
    pendingApprovals,
    notices,
  });
});

export default router;
