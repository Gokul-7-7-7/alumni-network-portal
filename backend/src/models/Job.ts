import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface JobDocument extends Document {
  title: string;
  company: string;
  location: string;
  employmentType: "full-time" | "internship" | "part-time" | "contract";
  compensation: string;
  description: string;
  skillsRequired: string[];
  experienceLevel: string;
  industry: string;
  remote: boolean;
  postedBy: Types.ObjectId;
  postedByLabel: string;
  status: "pending" | "approved" | "rejected" | "closed";
  moderatedBy?: Types.ObjectId;
  moderationNote?: string;
  moderatedAt?: Date;
  source: "portal" | "linkedin";
  externalUrl?: string;
  applicantsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const jobSchema = new Schema<JobDocument>(
  {
    title: { type: String, required: true, trim: true },
    company: { type: String, required: true, trim: true },
    location: { type: String, default: "Remote", trim: true },
    employmentType: {
      type: String,
      enum: ["full-time", "internship", "part-time", "contract"],
      default: "internship",
    },
    compensation: { type: String, default: "Competitive", trim: true },
    description: { type: String, default: "", trim: true },
    skillsRequired: { type: [String], default: [] },
    experienceLevel: { type: String, default: "Entry / Intern", trim: true },
    industry: { type: String, default: "Technology", trim: true },
    remote: { type: Boolean, default: false },
    postedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    postedByLabel: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "closed"],
      default: "pending",
      index: true,
    },
    moderatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    moderationNote: { type: String, trim: true },
    moderatedAt: { type: Date },
    source: { type: String, enum: ["portal", "linkedin"], default: "portal" },
    externalUrl: { type: String, trim: true },
    applicantsCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

jobSchema.index({ title: "text", company: "text", location: "text", description: "text", skillsRequired: "text" });

export const Job: Model<JobDocument> =
  mongoose.models.Job || mongoose.model<JobDocument>("Job", jobSchema);
