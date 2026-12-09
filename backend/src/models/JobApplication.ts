import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface JobApplicationDocument extends Document {
  jobId: Types.ObjectId;
  applicantId: Types.ObjectId;
  resumeFileName?: string;
  resumeUrl?: string;
  coverNote?: string;
  status: "submitted" | "shortlisted" | "interview" | "rejected" | "hired";
  createdAt: Date;
  updatedAt: Date;
}

const jobApplicationSchema = new Schema<JobApplicationDocument>(
  {
    jobId: { type: Schema.Types.ObjectId, ref: "Job", required: true, index: true },
    applicantId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    resumeFileName: { type: String, trim: true },
    resumeUrl: { type: String, trim: true },
    coverNote: { type: String, trim: true },
    status: {
      type: String,
      enum: ["submitted", "shortlisted", "interview", "rejected", "hired"],
      default: "submitted",
      index: true,
    },
  },
  { timestamps: true }
);

jobApplicationSchema.index({ jobId: 1, applicantId: 1 }, { unique: true });

export const JobApplication: Model<JobApplicationDocument> =
  mongoose.models.JobApplication ||
  mongoose.model<JobApplicationDocument>("JobApplication", jobApplicationSchema);
