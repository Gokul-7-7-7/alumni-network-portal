import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  ApiHttpError,
  apiRequest,
  disconnectPortalSocket,
  getStoredTokens,
  setStoredTokens,
} from "../api/client";
import { createInitialPortalData, DEFAULT_PROFILES } from "./seedData";
import type { PersistedPortalData, PortalState, SessionUser, UserRole } from "./types";

let nextToastId = 1;
let nextRecordSeq = 1;

function makeId(prefix: string): string {
  nextRecordSeq += 1;
  return `${prefix}-${Date.now()}-${nextRecordSeq}`;
}

export function buildInitialState(persisted?: Partial<PersistedPortalData> | null): PortalState {
  const base = createInitialPortalData();
  const merged = persisted ? { ...base, ...persisted } : base;
  return {
    ...merged,
    toast: null,
    authError: null,
  };
}

interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    name: string;
    displayLabel: string;
    email: string;
    role: UserRole;
  };
}

export type SnapshotResponse = Omit<PersistedPortalData, "registeredUsers">;

export const syncPortalFromApi = createAsyncThunk<SnapshotResponse>(
  "portal/syncFromApi",
  async () => {
    return apiRequest<SnapshotResponse>("/api/portal/snapshot");
  }
);

export const loginWithApi = createAsyncThunk<
  { session: SessionUser; snapshot: SnapshotResponse | null },
  { email: string; password: string; role: UserRole },
  { rejectValue: string }
>("portal/loginWithApi", async (payload, { rejectWithValue }) => {
  try {
    const auth = await apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
    setStoredTokens({ accessToken: auth.accessToken, refreshToken: auth.refreshToken });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return {
      session: {
        id: auth.user.id,
        name: auth.user.name,
        displayLabel: auth.user.displayLabel,
        email: auth.user.email,
        role: auth.user.role,
      },
      snapshot,
    };
  } catch (err) {
    if (err instanceof ApiHttpError) {
      return rejectWithValue(err.message);
    }
    throw err;
  }
});

export const registerWithApi = createAsyncThunk<
  { session: SessionUser; snapshot: SnapshotResponse | null },
  { name: string; email: string; password: string; role: "student" | "alumni"; batch: string },
  { rejectValue: string }
>("portal/registerWithApi", async (payload, { rejectWithValue }) => {
  try {
    const auth = await apiRequest<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
    setStoredTokens({ accessToken: auth.accessToken, refreshToken: auth.refreshToken });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return {
      session: {
        id: auth.user.id,
        name: auth.user.name,
        displayLabel: auth.user.displayLabel,
        email: auth.user.email,
        role: auth.user.role,
      },
      snapshot,
    };
  } catch (err) {
    if (err instanceof ApiHttpError) {
      return rejectWithValue(err.message);
    }
    throw err;
  }
});

export const logoutWithApi = createAsyncThunk("portal/logoutWithApi", async () => {
  try {
    if (getStoredTokens()?.accessToken) {
      await apiRequest("/api/auth/logout", { method: "POST" });
    }
  } catch {
    // Ignore logout errors
  } finally {
    setStoredTokens(null);
    disconnectPortalSocket();
  }
});

export const ensureRoleSessionAsync = createAsyncThunk<
  SnapshotResponse | null,
  UserRole,
  { state: { portal: PortalState } }
>("portal/ensureRoleSessionAsync", async (role, { getState }) => {
  const currentSession = getState().portal.session;
  const existingTokens = getStoredTokens();

  try {
    if (currentSession?.role === role && existingTokens?.accessToken) {
      return await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    }

    const preset = DEFAULT_PROFILES[role];
    const auth = await apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: { email: preset.email, password: "password123", role },
      skipAuth: true,
    });
    setStoredTokens({ accessToken: auth.accessToken, refreshToken: auth.refreshToken });
    return await apiRequest<SnapshotResponse>("/api/portal/snapshot");
  } catch {
    return null;
  }
});

export const connectAlumniAsync = createAsyncThunk<
  { snapshot: SnapshotResponse | null; targetName: string },
  { personId: string; personName: string },
  { rejectValue: string }
>("portal/connectAlumniAsync", async ({ personId, personName }, { rejectWithValue }) => {
  try {
    await apiRequest("/api/directory/connections/request", {
      method: "POST",
      body: { recipientId: personId, autoAccept: true },
    });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return { snapshot, targetName: personName };
  } catch (err) {
    if (err instanceof ApiHttpError) return rejectWithValue(err.message);
    return { snapshot: null, targetName: personName };
  }
});

export const sendMessageReplyAsync = createAsyncThunk<
  { snapshot: SnapshotResponse | null; recipientLabel: string; messageId?: string; text: string },
  { messageId?: string; peerId?: string; recipientLabel: string; text: string },
  { rejectValue: string }
>("portal/sendMessageReplyAsync", async (payload, { rejectWithValue }) => {
  if (!payload.peerId) {
    return { snapshot: null, recipientLabel: payload.recipientLabel, messageId: payload.messageId, text: payload.text };
  }
  try {
    await apiRequest("/api/messages", {
      method: "POST",
      body: { recipientId: payload.peerId, body: payload.text },
    });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return {
      snapshot,
      recipientLabel: payload.recipientLabel,
      messageId: payload.messageId,
      text: payload.text,
    };
  } catch (err) {
    if (err instanceof ApiHttpError) return rejectWithValue(err.message);
    return {
      snapshot: null,
      recipientLabel: payload.recipientLabel,
      messageId: payload.messageId,
      text: payload.text,
    };
  }
});

export const postJobFromAlumniAsync = createAsyncThunk<
  { snapshot: SnapshotResponse | null },
  { title: string; company: string; location?: string; compensation?: string },
  { rejectValue: string }
>("portal/postJobFromAlumniAsync", async (payload, { rejectWithValue }) => {
  try {
    await apiRequest("/api/jobs", {
      method: "POST",
      body: payload,
    });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return { snapshot };
  } catch (err) {
    if (err instanceof ApiHttpError) return rejectWithValue(err.message);
    return { snapshot: null };
  }
});

export const applyToJobAsync = createAsyncThunk<
  { snapshot: SnapshotResponse | null; jobId: string; jobTitle: string },
  { jobId: string; jobTitle: string },
  { rejectValue: string }
>("portal/applyToJobAsync", async ({ jobId, jobTitle }, { rejectWithValue }) => {
  try {
    await apiRequest(`/api/jobs/${jobId}/apply`, { method: "POST", body: {} });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return { snapshot, jobId, jobTitle };
  } catch (err) {
    if (err instanceof ApiHttpError) return rejectWithValue(err.message);
    return { snapshot: null, jobId, jobTitle };
  }
});

export const updateResumeAsync = createAsyncThunk<
  { snapshot: SnapshotResponse | null; fileName: string },
  { fileName: string; file?: File | null },
  { rejectValue: string }
>("portal/updateResumeAsync", async ({ fileName, file }, { rejectWithValue }) => {
  try {
    if (file) {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("fileName", fileName);
      await apiRequest("/api/jobs/resumes/upload", {
        method: "POST",
        body: formData,
        isFormData: true,
      });
    } else {
      await apiRequest("/api/jobs/resumes/upload", {
        method: "POST",
        body: { fileName },
      });
    }
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return { snapshot, fileName };
  } catch (err) {
    if (err instanceof ApiHttpError) return rejectWithValue(err.message);
    return { snapshot: null, fileName };
  }
});

export const requestMentorAsync = createAsyncThunk<
  { snapshot: SnapshotResponse | null; mentorId: string; mentorName: string },
  { mentorId: string; mentorName: string },
  { rejectValue: string }
>("portal/requestMentorAsync", async ({ mentorId, mentorName }, { rejectWithValue }) => {
  try {
    await apiRequest("/api/mentorship/requests", {
      method: "POST",
      body: { mentorId, topic: "Career & Technical Mentorship" },
    });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return { snapshot, mentorId, mentorName };
  } catch (err) {
    if (err instanceof ApiHttpError) return rejectWithValue(err.message);
    return { snapshot: null, mentorId, mentorName };
  }
});

export const reviewApprovalAsync = createAsyncThunk<
  {
    snapshot: SnapshotResponse | null;
    approvalId: string;
    title: string;
    decision: "approve" | "reject";
  },
  {
    approvalId: string;
    approvalKind?: "job" | "event" | "forum_post";
    typeLabel: "Job post" | "Event";
    title: string;
    decision: "approve" | "reject";
  },
  { rejectValue: string }
>("portal/reviewApprovalAsync", async (payload, { rejectWithValue }) => {
  const kind = payload.approvalKind || (payload.typeLabel === "Event" ? "event" : "job");
  try {
    await apiRequest(`/api/admin/approvals/${kind}/${payload.approvalId}/review`, {
      method: "POST",
      body: { decision: payload.decision },
    });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return {
      snapshot,
      approvalId: payload.approvalId,
      title: payload.title,
      decision: payload.decision,
    };
  } catch (err) {
    if (err instanceof ApiHttpError) return rejectWithValue(err.message);
    return {
      snapshot: null,
      approvalId: payload.approvalId,
      title: payload.title,
      decision: payload.decision,
    };
  }
});

export const publishNoticeAsync = createAsyncThunk<
  { snapshot: SnapshotResponse | null; title: string; message: string; dateLabel: string },
  { title: string; message: string; dateLabel: string },
  { rejectValue: string }
>("portal/publishNoticeAsync", async (payload, { rejectWithValue }) => {
  try {
    await apiRequest("/api/news", {
      method: "POST",
      body: {
        type: "notice",
        title: payload.title,
        content: payload.message,
      },
    });
    const snapshot = await apiRequest<SnapshotResponse>("/api/portal/snapshot");
    return { snapshot, ...payload };
  } catch (err) {
    if (err instanceof ApiHttpError) return rejectWithValue(err.message);
    return { snapshot: null, ...payload };
  }
});

function applySnapshot(state: PortalState, snapshot: SnapshotResponse) {
  state.session = snapshot.session;
  state.alumniStats = snapshot.alumniStats;
  state.studentStats = snapshot.studentStats;
  state.adminStats = snapshot.adminStats;
  state.directory = snapshot.directory;
  state.messages = snapshot.messages;
  state.jobs = snapshot.jobs;
  state.resume = snapshot.resume;
  state.mentors = snapshot.mentors;
  state.pendingApprovals = snapshot.pendingApprovals;
  state.notices = snapshot.notices;
}

export const portalSlice = createSlice({
  name: "portal",
  initialState: buildInitialState(),
  reducers: {
    ensureRoleSession(state, action: PayloadAction<UserRole>) {
      const role = action.payload;
      if (!state.session || state.session.role !== role) {
        state.session = { ...DEFAULT_PROFILES[role] };
      }
    },
    clearAuthError(state) {
      state.authError = null;
    },
    setAuthError(state, action: PayloadAction<string>) {
      state.authError = action.payload;
    },
    loginUser(state, action: PayloadAction<{ email: string; role: UserRole }>) {
      const cleanEmail = action.payload.email.trim().toLowerCase();
      const role = action.payload.role;
      const matched = state.registeredUsers.find(
        (u) => u.email.toLowerCase() === cleanEmail && u.role === role
      );

      if (matched) {
        state.session = {
          name: matched.name,
          displayLabel: matched.batch ? `${matched.name} (${matched.batch})` : matched.name,
          email: matched.email,
          role: matched.role,
        };
      } else {
        const preset = DEFAULT_PROFILES[role];
        state.session = {
          ...preset,
          email: cleanEmail || preset.email,
        };
      }
      state.authError = null;
    },
    registerUser(
      state,
      action: PayloadAction<{
        name: string;
        email: string;
        role: "student" | "alumni";
        batch: string;
      }>
    ) {
      const name = action.payload.name.trim();
      const email = action.payload.email.trim().toLowerCase();
      const role = action.payload.role;
      const batch = action.payload.batch.trim();

      const exists = state.registeredUsers.some((u) => u.email.toLowerCase() === email);
      if (exists) {
        state.authError = "An account with this email already exists.";
        return;
      }

      state.registeredUsers.push({ name, email, role, batch });
      state.adminStats.totalUsers += 1;
      if (role === "alumni") {
        state.adminStats.alumniCount += 1;
      } else {
        state.adminStats.studentCount += 1;
      }

      state.session = {
        name,
        displayLabel: batch ? `${name} (${batch})` : name,
        email,
        role,
      };
      state.authError = null;
    },
    logoutUser(state) {
      state.session = null;
    },
    connectAlumni(state, action: PayloadAction<string>) {
      const target = state.directory.find((item) => item.id === action.payload);
      if (!target || target.connected) return;

      target.connected = true;
      state.alumniStats.connections += 1;

      const existsInMessages = state.messages.some((msg) =>
        msg.sender.toLowerCase().startsWith(target.name.toLowerCase())
      );
      if (!existsInMessages) {
        state.messages.push({
          id: makeId("msg"),
          peerId: target.id,
          initials: target.initials,
          sender: `${target.name} (Batch ${target.batch})`,
          preview: `Connected! Say hello to ${target.name}.`,
          replies: [],
        });
      }

      state.toast = {
        id: nextToastId++,
        message: `Connected with ${target.name}`,
        variant: "success",
      };
    },
    sendMessageReply(state, action: PayloadAction<{ messageId?: string; text: string }>) {
      const clean = action.payload.text.trim();
      if (!clean) return;

      const msg =
        state.messages.find((item) => item.id === action.payload.messageId) || state.messages[0];
      if (!msg) return;

      msg.replies.push(clean);
      msg.preview = `You: ${clean}`;

      const recipient = msg.sender.split(" (")[0];
      state.toast = {
        id: nextToastId++,
        message: `Reply sent to ${recipient}`,
        variant: "success",
      };
    },
    postJobFromAlumni(
      state,
      action: PayloadAction<{
        title: string;
        company: string;
        location?: string;
        compensation?: string;
      }>
    ) {
      const senderName = state.session?.name || "Gokul Raj";
      const title = action.payload.title.trim();
      const company = action.payload.company.trim();
      const location = action.payload.location?.trim() || "Remote";
      const compensation = action.payload.compensation?.trim() || "Competitive";

      state.alumniStats.jobsPosted += 1;
      state.adminStats.pendingApprovals += 1;
      state.pendingApprovals.unshift({
        id: makeId("pend"),
        approvalKind: "job",
        type: "Job post",
        title: `${title} @ ${company}`,
        jobTitle: title,
        company,
        location,
        compensation,
        submittedBy: `${senderName} ('19)`,
      });

      state.toast = {
        id: nextToastId++,
        message: "Job posted! Pending placement admin approval.",
        variant: "success",
      };
    },
    applyToJob(state, action: PayloadAction<string>) {
      const job = state.jobs.find((item) => item.id === action.payload);
      if (!job || job.applied) return;

      job.applied = true;
      state.studentStats.myApplications += 1;
      state.toast = {
        id: nextToastId++,
        message: `Applied to ${job.title}`,
        variant: "success",
      };
    },
    updateResume(state, action: PayloadAction<string>) {
      const fileName = action.payload.trim();
      if (!fileName) return;

      state.resume.fileName = fileName;
      state.toast = {
        id: nextToastId++,
        message: `Resume updated: ${fileName}`,
        variant: "success",
      };
    },
    requestMentor(state, action: PayloadAction<string>) {
      const mentor = state.mentors.find((item) => item.id === action.payload);
      if (!mentor || mentor.requested) return;

      mentor.requested = true;
      state.toast = {
        id: nextToastId++,
        message: `Mentorship request sent to ${mentor.name}`,
        variant: "success",
      };
    },
    reviewApproval(
      state,
      action: PayloadAction<{ approvalId: string; decision: "approve" | "reject" }>
    ) {
      const index = state.pendingApprovals.findIndex(
        (item) => item.id === action.payload.approvalId
      );
      if (index === -1) return;

      const [item] = state.pendingApprovals.splice(index, 1);
      if (state.adminStats.pendingApprovals > 0) {
        state.adminStats.pendingApprovals -= 1;
      }

      if (action.payload.decision === "approve") {
        if (item.type === "Job post") {
          state.adminStats.activeJobs += 1;
          state.studentStats.availableJobs += 1;
          const parsedParts = item.title.split(" @ ");
          state.jobs.unshift({
            id: makeId("job"),
            title: item.jobTitle || parsedParts[0] || item.title,
            company: item.company || parsedParts[1] || "Partner Company",
            location: item.location || "Bengaluru",
            compensation: item.compensation || "Competitive",
            applied: false,
          });
        } else if (item.type === "Event") {
          state.alumniStats.events += 1;
        }
        state.toast = {
          id: nextToastId++,
          message: `Approved: ${item.title}`,
          variant: "success",
        };
      } else {
        state.toast = {
          id: nextToastId++,
          message: `Rejected: ${item.title}`,
          variant: "error",
        };
      }
    },
    publishNotice(
      state,
      action: PayloadAction<{ title: string; message: string; dateLabel: string }>
    ) {
      state.notices.unshift({
        id: makeId("notice"),
        title: action.payload.title.trim(),
        message: action.payload.message.trim(),
        createdAt: action.payload.dateLabel,
      });

      state.toast = {
        id: nextToastId++,
        message: "Campus notice published!",
        variant: "success",
      };
    },
    showToast(
      state,
      action: PayloadAction<{ message: string; variant?: "default" | "success" | "error" }>
    ) {
      state.toast = {
        id: nextToastId++,
        message: action.payload.message,
        variant: action.payload.variant ?? "default",
      };
    },
    clearToast(state) {
      state.toast = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(syncPortalFromApi.fulfilled, (state, action) => {
        applySnapshot(state, action.payload);
      })
      .addCase(loginWithApi.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
        } else {
          state.session = action.payload.session;
        }
        state.authError = null;
      })
      .addCase(loginWithApi.rejected, (state, action) => {
        state.authError = action.payload || action.error.message || "Login failed.";
      })
      .addCase(registerWithApi.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
        } else {
          state.session = action.payload.session;
        }
        state.authError = null;
      })
      .addCase(registerWithApi.rejected, (state, action) => {
        state.authError = action.payload || action.error.message || "Registration failed.";
      })
      .addCase(logoutWithApi.fulfilled, (state) => {
        state.session = null;
      })
      .addCase(ensureRoleSessionAsync.fulfilled, (state, action) => {
        if (action.payload) {
          applySnapshot(state, action.payload);
        } else if (!state.session || state.session.role !== action.meta.arg) {
          state.session = { ...DEFAULT_PROFILES[action.meta.arg] };
        }
      })
      .addCase(connectAlumniAsync.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
          state.toast = {
            id: nextToastId++,
            message: `Connected with ${action.payload.targetName}`,
            variant: "success",
          };
        } else {
          portalSlice.caseReducers.connectAlumni(state, {
            type: "portal/connectAlumni",
            payload: action.meta.arg.personId,
          });
        }
      })
      .addCase(connectAlumniAsync.rejected, (state, action) => {
        state.toast = {
          id: nextToastId++,
          message: action.payload || "Could not connect with alumni.",
          variant: "error",
        };
      })
      .addCase(sendMessageReplyAsync.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
          state.toast = {
            id: nextToastId++,
            message: `Reply sent to ${action.payload.recipientLabel}`,
            variant: "success",
          };
        } else {
          portalSlice.caseReducers.sendMessageReply(state, {
            type: "portal/sendMessageReply",
            payload: { messageId: action.payload.messageId, text: action.payload.text },
          });
        }
      })
      .addCase(sendMessageReplyAsync.rejected, (state, action) => {
        state.toast = {
          id: nextToastId++,
          message: action.payload || "Failed to send message.",
          variant: "error",
        };
      })
      .addCase(postJobFromAlumniAsync.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
          state.toast = {
            id: nextToastId++,
            message: "Job posted! Pending placement admin approval.",
            variant: "success",
          };
        } else {
          portalSlice.caseReducers.postJobFromAlumni(state, {
            type: "portal/postJobFromAlumni",
            payload: action.meta.arg,
          });
        }
      })
      .addCase(postJobFromAlumniAsync.rejected, (state, action) => {
        state.toast = {
          id: nextToastId++,
          message: action.payload || "Could not post job.",
          variant: "error",
        };
      })
      .addCase(applyToJobAsync.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
          state.toast = {
            id: nextToastId++,
            message: `Applied to ${action.payload.jobTitle}`,
            variant: "success",
          };
        } else {
          portalSlice.caseReducers.applyToJob(state, {
            type: "portal/applyToJob",
            payload: action.payload.jobId,
          });
        }
      })
      .addCase(applyToJobAsync.rejected, (state, action) => {
        state.toast = {
          id: nextToastId++,
          message: action.payload || "Could not apply to job.",
          variant: "error",
        };
      })
      .addCase(updateResumeAsync.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
          state.toast = {
            id: nextToastId++,
            message: `Resume updated: ${action.payload.fileName}`,
            variant: "success",
          };
        } else {
          portalSlice.caseReducers.updateResume(state, {
            type: "portal/updateResume",
            payload: action.payload.fileName,
          });
        }
      })
      .addCase(updateResumeAsync.rejected, (state, action) => {
        state.toast = {
          id: nextToastId++,
          message: action.payload || "Failed to update resume.",
          variant: "error",
        };
      })
      .addCase(requestMentorAsync.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
          state.toast = {
            id: nextToastId++,
            message: `Mentorship request sent to ${action.payload.mentorName}`,
            variant: "success",
          };
        } else {
          portalSlice.caseReducers.requestMentor(state, {
            type: "portal/requestMentor",
            payload: action.payload.mentorId,
          });
        }
      })
      .addCase(requestMentorAsync.rejected, (state, action) => {
        state.toast = {
          id: nextToastId++,
          message: action.payload || "Failed to send mentorship request.",
          variant: "error",
        };
      })
      .addCase(reviewApprovalAsync.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
          state.toast = {
            id: nextToastId++,
            message:
              action.payload.decision === "approve"
                ? `Approved: ${action.payload.title}`
                : `Rejected: ${action.payload.title}`,
            variant: action.payload.decision === "approve" ? "success" : "error",
          };
        } else {
          portalSlice.caseReducers.reviewApproval(state, {
            type: "portal/reviewApproval",
            payload: {
              approvalId: action.payload.approvalId,
              decision: action.payload.decision,
            },
          });
        }
      })
      .addCase(reviewApprovalAsync.rejected, (state, action) => {
        state.toast = {
          id: nextToastId++,
          message: action.payload || "Failed to review pending item.",
          variant: "error",
        };
      })
      .addCase(publishNoticeAsync.fulfilled, (state, action) => {
        if (action.payload.snapshot) {
          applySnapshot(state, action.payload.snapshot);
          state.toast = {
            id: nextToastId++,
            message: "Campus notice published!",
            variant: "success",
          };
        } else {
          portalSlice.caseReducers.publishNotice(state, {
            type: "portal/publishNotice",
            payload: {
              title: action.payload.title,
              message: action.payload.message,
              dateLabel: action.payload.dateLabel,
            },
          });
        }
      })
      .addCase(publishNoticeAsync.rejected, (state, action) => {
        state.toast = {
          id: nextToastId++,
          message: action.payload || "Failed to publish notice.",
          variant: "error",
        };
      });
  },
});

export const {
  ensureRoleSession,
  clearAuthError,
  setAuthError,
  loginUser,
  registerUser,
  logoutUser,
  connectAlumni,
  sendMessageReply,
  postJobFromAlumni,
  applyToJob,
  updateResume,
  requestMentor,
  reviewApproval,
  publishNotice,
  showToast,
  clearToast,
} = portalSlice.actions;

export default portalSlice.reducer;
