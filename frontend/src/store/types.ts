export type UserRole = "student" | "alumni" | "admin";

export interface SessionUser {
  id?: string;
  name: string;
  displayLabel: string;
  email: string;
  role: UserRole;
}

export interface RegisteredUser {
  name: string;
  email: string;
  role: "student" | "alumni";
  batch: string;
}

export interface AlumniMember {
  id: string;
  initials: string;
  name: string;
  batch: string;
  role: string;
  company: string;
  connected: boolean;
}

export interface ChatMessage {
  id: string;
  peerId?: string;
  initials: string;
  sender: string;
  preview: string;
  replies: string[];
}

export interface JobPosting {
  id: string;
  title: string;
  company: string;
  location: string;
  compensation: string;
  applied: boolean;
}

export interface MentorProfile {
  id: string;
  initials: string;
  name: string;
  role: string;
  requested: boolean;
}

export interface PendingApproval {
  id: string;
  approvalKind?: "job" | "event" | "forum_post";
  type: "Job post" | "Event";
  title: string;
  submittedBy: string;
  jobTitle?: string;
  company?: string;
  location?: string;
  compensation?: string;
}

export interface CampusNotice {
  id: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface ToastMessage {
  id: number;
  message: string;
  variant: "default" | "success" | "error";
}

export interface PersistedPortalData {
  session: SessionUser | null;
  registeredUsers: RegisteredUser[];
  alumniStats: {
    connections: number;
    jobsPosted: number;
    events: number;
  };
  studentStats: {
    availableJobs: number;
    myApplications: number;
    shortlisted: number;
    mentors: number;
  };
  adminStats: {
    totalUsers: number;
    alumniCount: number;
    studentCount: number;
    pendingApprovals: number;
    activeJobs: number;
  };
  directory: AlumniMember[];
  messages: ChatMessage[];
  jobs: JobPosting[];
  resume: {
    fileName: string;
  };
  mentors: MentorProfile[];
  pendingApprovals: PendingApproval[];
  notices: CampusNotice[];
}

export interface PortalState extends PersistedPortalData {
  toast: ToastMessage | null;
  authError: string | null;
}
