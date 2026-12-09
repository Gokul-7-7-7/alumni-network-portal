import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import request from "supertest";
import { createApp } from "../app.ts";
import { connectDatabase, disconnectDatabase } from "../config/db.ts";
import { env } from "../config/env.ts";
import { connectRedis, disconnectRedis } from "../config/redis.ts";
import { Message } from "../models/Message.ts";
import { StoredFile } from "../models/StoredFile.ts";
import { ensureSeedData } from "../services/seedService.ts";
import { attachSocketServer } from "../socket/index.ts";

let server: http.Server;
let basePort = 0;
const app = createApp();

before(async () => {
  process.env.NODE_ENV = "test";
  await connectDatabase("");
  await connectRedis("");
  await ensureSeedData();

  server = http.createServer(app);
  attachSocketServer(server);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address && typeof address === "object") {
        basePort = address.port;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await disconnectRedis();
  await disconnectDatabase();
});

async function loginAs(email: string, password = "password123", role?: string) {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email, password, ...(role ? { role } : {}) });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.body)}`);
  return res.body as {
    accessToken: string;
    refreshToken: string;
    user: { id: string; email: string; role: string; name: string };
  };
}

describe("Alumni Network Portal Backend (PDF Stack)", () => {
  it("reports healthy MongoDB, Redis, Storage, and Socket.io status", async () => {
    const res = await request(app).get("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.body.database.connected, true);
    assert.equal(res.body.redis.connected, true);
    assert.equal(res.body.socketIo.attached, true);
  });

  it("handles JWT registration, login, refresh rotation, logout revocation, and OAuth adapters", async () => {
    const uniqueEmail = `priya.${Date.now()}@college.edu`;
    const reg = await request(app).post("/api/auth/register").send({
      name: "Priya Dharshini",
      email: uniqueEmail,
      password: "securePass123",
      role: "student",
      batch: "CSE '26",
      skills: ["React", "Node.js"],
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.body.accessToken);
    assert.ok(reg.body.refreshToken);
    assert.equal(reg.body.user.role, "student");

    const dup = await request(app).post("/api/auth/register").send({
      name: "Priya Duplicate",
      email: uniqueEmail,
      password: "securePass123",
      role: "student",
    });
    assert.equal(dup.status, 409);

    const badLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: uniqueEmail, password: "wrongPassword" });
    assert.equal(badLogin.status, 401);

    const refreshed = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: reg.body.refreshToken });
    assert.equal(refreshed.status, 200);
    assert.ok(refreshed.body.accessToken);

    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${refreshed.body.accessToken}`);
    assert.equal(logoutRes.status, 200);

    const afterLogout = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${refreshed.body.accessToken}`);
    assert.equal(afterLogout.status, 401);

    const googleAuthUrl = await request(app).get("/api/auth/oauth/google");
    assert.equal(googleAuthUrl.status, 200);
    assert.ok(googleAuthUrl.body.url);

    const linkedinExchange = await request(app)
      .post("/api/auth/oauth/linkedin/exchange")
      .send({
        code: "local-linkedin-demo-code",
        email: `li.${Date.now()}@alumni.college.edu`,
        name: "LinkedIn Alumni",
      });
    assert.equal(linkedinExchange.status, 200);
    assert.ok(linkedinExchange.body.accessToken);
  });

  it("caches alumni directory searches in Redis and invalidates on profile updates", async () => {
    const alumniAuth = await loginAs("alumni@college.edu", "password123", "alumni");

    const firstSearch = await request(app)
      .get("/api/directory?q=Razorpay")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(firstSearch.status, 200);
    assert.equal(firstSearch.body.cache.hit, false);
    assert.ok(firstSearch.body.alumni.some((a: { name: string }) => a.name === "Dhanaseelan"));

    const secondSearch = await request(app)
      .get("/api/directory?q=Razorpay")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(secondSearch.status, 200);
    assert.equal(secondSearch.body.cache.hit, true);

    const updateProfile = await request(app)
      .put("/api/profile")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`)
      .send({
        headline: "Staff Backend Engineer @ Google",
        skills: ["Node.js", "TypeScript", "MongoDB", "Redis", "System Design"],
      });
    assert.equal(updateProfile.status, 200);

    const thirdSearch = await request(app)
      .get("/api/directory?q=Razorpay")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(thirdSearch.status, 200);
    assert.equal(thirdSearch.body.cache.hit, false);

    const recs = await request(app)
      .get("/api/directory/recommendations")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(recs.status, 200);
    assert.ok(Array.isArray(recs.body.recommendations));
    assert.ok(recs.body.recommendations.length > 0);
  });

  it("encrypts messages at rest with AES-256-GCM and pushes real-time Socket.io events", async () => {
    const alumniAuth = await loginAs("alumni@college.edu", "password123", "alumni");
    const studentAuth = await loginAs("student@college.edu", "password123", "student");

    const ws = new WebSocket(
      `ws://127.0.0.1:${basePort}/socket.io/?EIO=4&transport=websocket`
    );

    const receivedEvents: string[] = [];
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Socket.io handshake timeout")), 5000);
      ws.addEventListener("message", (event) => {
        const text = String(event.data);
        receivedEvents.push(text);
        if (text.startsWith("0")) {
          ws.send(`40${JSON.stringify({ token: studentAuth.accessToken })}`);
        } else if (text.startsWith("40")) {
          clearTimeout(timeout);
          resolve();
        }
      });
      ws.addEventListener("error", (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    const secretText = "Confidential mentoring call at 5 PM IST!";
    const sendRes = await request(app)
      .post("/api/messages")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`)
      .send({
        recipientId: studentAuth.user.id,
        body: secretText,
      });
    assert.equal(sendRes.status, 201);
    assert.equal(sendRes.body.message.body, secretText);

    const storedDoc = await Message.findById(sendRes.body.message.id).lean();
    assert.ok(storedDoc);
    assert.notEqual(storedDoc.encryptedBody, secretText);
    assert.ok(storedDoc.iv);
    assert.ok(storedDoc.authTag);

    await new Promise((r) => setTimeout(r, 150));
    const joinedEvents = receivedEvents.join("\n");
    assert.ok(joinedEvents.includes("message:new"), "Expected Socket.io message:new event");
    ws.close();

    const historyRes = await request(app)
      .get(`/api/messages/${alumniAuth.user.id}`)
      .set("Authorization", `Bearer ${studentAuth.accessToken}`);
    assert.equal(historyRes.status, 200);
    assert.ok(
      historyRes.body.messages.some((m: { body: string }) => m.body === secretText)
    );
  });

  it("supports job approval workflow, AI job recommendations, applications, and resume upload/privacy", async () => {
    const alumniAuth = await loginAs("alumni@college.edu", "password123", "alumni");
    const studentAuth = await loginAs("student@college.edu", "password123", "student");
    const adminAuth = await loginAs("admin@college.edu", "password123", "admin");

    const postJob = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`)
      .send({
        title: "Platform Engineering Intern",
        company: "Google",
        location: "Bengaluru",
        employmentType: "internship",
        compensation: "₹60,000/mo",
        skillsRequired: ["Node.js", "TypeScript", "MongoDB", "Redis"],
        industry: "Cloud & AI",
      });
    assert.equal(postJob.status, 201);
    assert.equal(postJob.body.job.status, "pending");

    const approveRes = await request(app)
      .post(`/api/admin/approvals/job/${postJob.body.job.id}/review`)
      .set("Authorization", `Bearer ${adminAuth.accessToken}`)
      .send({ decision: "approve" });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.status, "approved");

    const aiRecs = await request(app)
      .get("/api/jobs/recommendations")
      .set("Authorization", `Bearer ${studentAuth.accessToken}`);
    assert.equal(aiRecs.status, 200);
    assert.ok(aiRecs.body.recommendations.length >= 3);
    assert.ok(aiRecs.body.recommendations[0].matchScore > 0);

    const uploadRes = await request(app)
      .post("/api/jobs/resumes/upload")
      .set("Authorization", `Bearer ${studentAuth.accessToken}`)
      .attach("file", Buffer.from("%PDF-1.4\n%Demo Resume Content\n"), "Karthik_Updated.pdf")
      .field("visibleToRecruiters", "true");
    assert.equal(uploadRes.status, 200);
    assert.equal(uploadRes.body.resume.fileName, "Karthik_Updated.pdf");

    const downloadOk = await request(app)
      .get(`/api/jobs/resumes/${studentAuth.user.id}/download`)
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(downloadOk.status, 200);

    await request(app)
      .put("/api/profile/privacy")
      .set("Authorization", `Bearer ${studentAuth.accessToken}`)
      .send({ showResumeToRecruiters: false });

    const downloadBlocked = await request(app)
      .get(`/api/jobs/resumes/${studentAuth.user.id}/download`)
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(downloadBlocked.status, 403);

    const applyRes = await request(app)
      .post(`/api/jobs/${postJob.body.job.id}/apply`)
      .set("Authorization", `Bearer ${studentAuth.accessToken}`)
      .send({ coverNote: "Excited to contribute to distributed services." });
    assert.equal(applyRes.status, 201);
  });

  it("handles events, Zoom/Meet links, RSVPs, and automated email/SMS reminders", async () => {
    const alumniAuth = await loginAs("alumni@college.edu", "password123", "alumni");
    const studentAuth = await loginAs("student@college.edu", "password123", "student");
    const adminAuth = await loginAs("admin@college.edu", "password123", "admin");

    const createEv = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`)
      .send({
        title: "Placement Mock Interview Marathon",
        category: "webinar",
        startAt: new Date(Date.now() + 86400000).toISOString(),
        isVirtual: true,
        meetingProvider: "zoom",
      });
    assert.equal(createEv.status, 201);
    assert.ok(createEv.body.event.meetingUrl.includes("zoom.us"));

    const approveEv = await request(app)
      .post(`/api/admin/approvals/event/${createEv.body.event.id}/review`)
      .set("Authorization", `Bearer ${adminAuth.accessToken}`)
      .send({ decision: "approve" });
    assert.equal(approveEv.status, 200);

    const rsvp = await request(app)
      .post(`/api/events/${createEv.body.event.id}/rsvp`)
      .set("Authorization", `Bearer ${studentAuth.accessToken}`)
      .send({ status: "going", remindEmail: true, remindSms: true });
    assert.equal(rsvp.status, 200);
    assert.equal(rsvp.body.goingCount, 1);

    const sendReminders = await request(app)
      .post(`/api/events/${createEv.body.event.id}/reminders/send`)
      .set("Authorization", `Bearer ${adminAuth.accessToken}`);
    assert.equal(sendReminders.status, 200);
    assert.equal(sendReminders.body.emailCount, 1);
    assert.equal(sendReminders.body.smsCount, 1);
  });

  it("runs AI sentiment/spam moderation on forums, polls, news, LinkedIn insights, GDPR export/erasure, and portal snapshot", async () => {
    const alumniAuth = await loginAs("alumni@college.edu", "password123", "alumni");
    const adminAuth = await loginAs("admin@college.edu", "password123", "admin");

    const groupsRes = await request(app)
      .get("/api/forums/groups")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(groupsRes.status, 200);
    const groupId = groupsRes.body.groups[0].id;

    const cleanPost = await request(app)
      .post("/api/forums/posts")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`)
      .send({
        groupId,
        type: "experience",
        title: "Helpful tips for backend system design interviews",
        content: "Great resources and awesome mentorship support from our alumni community!",
      });
    assert.equal(cleanPost.status, 201);
    assert.equal(cleanPost.body.post.moderationStatus, "approved");
    assert.equal(cleanPost.body.post.sentiment.label, "positive");

    const spamPost = await request(app)
      .post("/api/forums/posts")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`)
      .send({
        groupId,
        type: "discussion",
        title: "CRYPTO GIVEAWAY GUARANTEED INCOME",
        content:
          "BUY NOW CLICK HERE NOW https://spam1.example https://spam2.example https://spam3.example",
      });
    assert.equal(spamPost.status, 201);
    assert.equal(spamPost.body.post.moderationStatus, "flagged");
    assert.equal(spamPost.body.post.sentiment.flagged, true);

    const pollsRes = await request(app)
      .get("/api/forums/polls")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(pollsRes.status, 200);
    const poll = pollsRes.body.polls[0];

    const voteRes = await request(app)
      .post(`/api/forums/polls/${poll.id}/vote`)
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`)
      .send({ optionId: poll.options[1].id });
    assert.equal(voteRes.status, 200);

    const noticeRes = await request(app)
      .post("/api/news")
      .set("Authorization", `Bearer ${adminAuth.accessToken}`)
      .send({
        type: "notice",
        title: "Annual Alumni Meet Registration",
        content: "All students and alumni are invited on Dec 20 at 10:00 AM.",
      });
    assert.equal(noticeRes.status, 201);

    const linkedinRes = await request(app)
      .get("/api/integrations/linkedin/job-insights")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(linkedinRes.status, 200);
    assert.ok(linkedinRes.body.topSkills.length > 0);

    const analyticsRes = await request(app)
      .get("/api/admin/analytics")
      .set("Authorization", `Bearer ${adminAuth.accessToken}`);
    assert.equal(analyticsRes.status, 200);
    assert.ok(analyticsRes.body.users.total >= 10);

    const snapshotRes = await request(app)
      .get("/api/portal/snapshot")
      .set("Authorization", `Bearer ${alumniAuth.accessToken}`);
    assert.equal(snapshotRes.status, 200);
    assert.ok(snapshotRes.body.notices.some((n: { title: string }) => n.title.includes("Annual Alumni Meet")));

    const tempEmail = `gdpr.${Date.now()}@college.edu`;
    const tempReg = await request(app).post("/api/auth/register").send({
      name: "GDPR Tester",
      email: tempEmail,
      password: "password123",
      role: "student",
    });
    assert.equal(tempReg.status, 201);

    const exportRes = await request(app)
      .get("/api/profile/gdpr/export")
      .set("Authorization", `Bearer ${tempReg.body.accessToken}`);
    assert.equal(exportRes.status, 200);
    assert.equal(exportRes.body.profile.email, tempEmail);

    const eraseRes = await request(app)
      .delete("/api/profile/gdpr/erase")
      .set("Authorization", `Bearer ${tempReg.body.accessToken}`);
    assert.equal(eraseRes.status, 200);

    const postEraseMe = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${tempReg.body.accessToken}`);
    assert.equal(postEraseMe.status, 403);
  });

  it("persists uploaded resumes in MongoDB and cleans them up on replace/erasure, and serves SPA routes when enabled", async () => {
    const prevStorage = env.STORAGE_PROVIDER;
    const prevServeFrontend = env.SERVE_FRONTEND;
    const prevFrontendDist = env.frontendDistDir;
    const tempDistDir = fs.mkdtempSync(path.join(os.tmpdir(), "alumni-portal-dist-"));

    try {
      fs.writeFileSync(
        path.join(tempDistDir, "index.html"),
        "<!doctype html><html><body><div id='root'>Alumni SPA</div></body></html>"
      );

      env.STORAGE_PROVIDER = "mongodb";
      const reg = await request(app).post("/api/auth/register").send({
        name: "Mongo Resume Tester",
        email: `mongoresume.${Date.now()}@college.edu`,
        password: "password123",
        role: "student",
      });
      assert.equal(reg.status, 201);
      const token = reg.body.accessToken as string;
      const userId = reg.body.user.id as string;

      const upload1 = await request(app)
        .post("/api/jobs/resumes/upload")
        .set("Authorization", `Bearer ${token}`)
        .attach("file", Buffer.from("%PDF-1.4\n%Resume v1\n"), "resume_v1.pdf");
      assert.equal(upload1.status, 200);
      assert.equal(upload1.body.resume.storageProvider, "mongodb");
      const key1 = upload1.body.resume.storageKey as string;
      assert.ok(await StoredFile.findOne({ storageKey: key1 }));

      const download1 = await request(app)
        .get(`/api/jobs/resumes/${userId}/download`)
        .set("Authorization", `Bearer ${token}`);
      assert.equal(download1.status, 200);
      assert.ok(download1.body.toString("utf8").includes("Resume v1"));

      const upload2 = await request(app)
        .post("/api/jobs/resumes/upload")
        .set("Authorization", `Bearer ${token}`)
        .attach("file", Buffer.from("%PDF-1.4\n%Resume v2\n"), "resume_v2.pdf");
      assert.equal(upload2.status, 200);
      const key2 = upload2.body.resume.storageKey as string;
      assert.equal(await StoredFile.findOne({ storageKey: key1 }), null);
      assert.ok(await StoredFile.findOne({ storageKey: key2 }));

      await request(app)
        .delete("/api/profile/gdpr/erase")
        .set("Authorization", `Bearer ${token}`);
      assert.equal(await StoredFile.findOne({ storageKey: key2 }), null);

      env.SERVE_FRONTEND = "true";
      env.frontendDistDir = tempDistDir;
      const spaApp = createApp();

      const spaRes = await request(spaApp).get("/alumni");
      assert.equal(spaRes.status, 200);
      assert.ok(spaRes.text.includes("Alumni SPA"));

      const missingApiRes = await request(spaApp).get("/api/does-not-exist");
      assert.equal(missingApiRes.status, 404);
      assert.equal(missingApiRes.body.error, "NOT_FOUND");
    } finally {
      env.STORAGE_PROVIDER = prevStorage;
      env.SERVE_FRONTEND = prevServeFrontend;
      env.frontendDistDir = prevFrontendDist;
      fs.rmSync(tempDistDir, { recursive: true, force: true });
    }
  });
});
