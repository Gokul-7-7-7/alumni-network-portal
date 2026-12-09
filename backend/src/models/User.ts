import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { UserRole } from "../utils/jwt.ts";

export interface EducationEntry {
  institution: string;
  degree: string;
  fieldOfStudy?: string;
  startYear?: number;
  endYear?: number;
}

export interface ExperienceEntry {
  title: string;
  company: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  current: boolean;
  description?: string;
}

export interface ResumeInfo {
  fileName?: string;
  originalName?: string;
  storageKey?: string;
  storageProvider?: "local" | "mongodb" | "s3";
  mimeType?: string;
  sizeBytes?: number;
  url?: string;
  uploadedAt?: Date;
  visibleToRecruiters: boolean;
}

export interface PrivacySettings {
  profileVisibility: "public" | "alumni_only" | "connections_only";
  showEmail: boolean;
  showPhone: boolean;
  showResumeToRecruiters: boolean;
  allowMentorshipRequests: boolean;
  allowMarketingEmails: boolean;
  allowSmsReminders: boolean;
  dataProcessingConsent: boolean;
  consentUpdatedAt?: Date;
}

export interface UserDocument extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  role: UserRole;
  authProviders: {
    email: boolean;
    googleId?: string;
    linkedinId?: string;
  };
  batch: string;
  department: string;
  graduationYear?: number;
  headline: string;
  bio: string;
  industry: string;
  location: string;
  currentRole: string;
  company: string;
  skills: string[];
  expertise: string[];
  interests: string[];
  education: EducationEntry[];
  experience: ExperienceEntry[];
  phone?: string;
  linkedinUrl?: string;
  avatarUrl?: string;
  isMentorAvailable: boolean;
  mentorCapacity: number;
  mentorTopics: string[];
  resume: ResumeInfo;
  privacySettings: PrivacySettings;
  engagementScore: number;
  engagementBreakdown: {
    connections: number;
    mentorship: number;
    jobs: number;
    events: number;
    forum: number;
    content: number;
  };
  status: "active" | "pending" | "suspended";
  tokenVersion: number;
  lastActiveAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const educationSchema = new Schema<EducationEntry>(
  {
    institution: { type: String, required: true, trim: true },
    degree: { type: String, required: true, trim: true },
    fieldOfStudy: { type: String, trim: true },
    startYear: { type: Number },
    endYear: { type: Number },
  },
  { _id: false }
);

const experienceSchema = new Schema<ExperienceEntry>(
  {
    title: { type: String, required: true, trim: true },
    company: { type: String, required: true, trim: true },
    location: { type: String, trim: true },
    startDate: { type: String, trim: true },
    endDate: { type: String, trim: true },
    current: { type: Boolean, default: false },
    description: { type: String, trim: true },
  },
  { _id: false }
);

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String },
    role: {
      type: String,
      enum: ["alumni", "student", "faculty", "admin"],
      default: "student",
      index: true,
    },
    authProviders: {
      email: { type: Boolean, default: true },
      googleId: { type: String, sparse: true },
      linkedinId: { type: String, sparse: true },
    },
    batch: { type: String, default: "", trim: true, index: true },
    department: { type: String, default: "", trim: true },
    graduationYear: { type: Number, index: true },
    headline: { type: String, default: "", trim: true },
    bio: { type: String, default: "", trim: true },
    industry: { type: String, default: "", trim: true, index: true },
    location: { type: String, default: "", trim: true, index: true },
    currentRole: { type: String, default: "", trim: true },
    company: { type: String, default: "", trim: true },
    skills: { type: [String], default: [] },
    expertise: { type: [String], default: [] },
    interests: { type: [String], default: [] },
    education: { type: [educationSchema], default: [] },
    experience: { type: [experienceSchema], default: [] },
    phone: { type: String, trim: true },
    linkedinUrl: { type: String, trim: true },
    avatarUrl: { type: String, trim: true },
    isMentorAvailable: { type: Boolean, default: false, index: true },
    mentorCapacity: { type: Number, default: 5 },
    mentorTopics: { type: [String], default: [] },
    resume: {
      fileName: { type: String },
      originalName: { type: String },
      storageKey: { type: String },
      storageProvider: { type: String, enum: ["local", "mongodb", "s3"] },
      mimeType: { type: String },
      sizeBytes: { type: Number },
      url: { type: String },
      uploadedAt: { type: Date },
      visibleToRecruiters: { type: Boolean, default: true },
    },
    privacySettings: {
      profileVisibility: {
        type: String,
        enum: ["public", "alumni_only", "connections_only"],
        default: "alumni_only",
      },
      showEmail: { type: Boolean, default: false },
      showPhone: { type: Boolean, default: false },
      showResumeToRecruiters: { type: Boolean, default: true },
      allowMentorshipRequests: { type: Boolean, default: true },
      allowMarketingEmails: { type: Boolean, default: true },
      allowSmsReminders: { type: Boolean, default: true },
      dataProcessingConsent: { type: Boolean, default: true },
      consentUpdatedAt: { type: Date, default: Date.now },
    },
    engagementScore: { type: Number, default: 25, index: true },
    engagementBreakdown: {
      connections: { type: Number, default: 0 },
      mentorship: { type: Number, default: 0 },
      jobs: { type: Number, default: 0 },
      events: { type: Number, default: 0 },
      forum: { type: Number, default: 0 },
      content: { type: Number, default: 0 },
    },
    status: {
      type: String,
      enum: ["active", "pending", "suspended"],
      default: "active",
      index: true,
    },
    tokenVersion: { type: Number, default: 0 },
    lastActiveAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

userSchema.index({
  name: "text",
  headline: "text",
  company: "text",
  currentRole: "text",
  industry: "text",
  location: "text",
  skills: "text",
  expertise: "text",
});

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function formatDisplayLabel(user: Pick<UserDocument, "name" | "batch" | "role">): string {
  if (!user.batch) return user.name;
  if (user.batch.toLowerCase().includes("batch") || user.batch.includes("'")) {
    return `${user.name} (${user.batch})`;
  }
  if (user.role === "alumni") {
    return `${user.name} (Batch ${user.batch})`;
  }
  return `${user.name} (${user.batch})`;
}

export const User: Model<UserDocument> =
  mongoose.models.User || mongoose.model<UserDocument>("User", userSchema);
