import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface MentorshipRequestDocument extends Document {
  studentId: Types.ObjectId;
  mentorId: Types.ObjectId;
  topic: string;
  message: string;
  goals: string[];
  status: "pending" | "accepted" | "declined" | "completed";
  mentorNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const mentorshipRequestSchema = new Schema<MentorshipRequestDocument>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    mentorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    topic: { type: String, default: "Career Guidance", trim: true },
    message: { type: String, default: "", trim: true },
    goals: { type: [String], default: [] },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined", "completed"],
      default: "pending",
      index: true,
    },
    mentorNote: { type: String, trim: true },
  },
  { timestamps: true }
);

mentorshipRequestSchema.index({ studentId: 1, mentorId: 1 });

export const MentorshipRequest: Model<MentorshipRequestDocument> =
  mongoose.models.MentorshipRequest ||
  mongoose.model<MentorshipRequestDocument>("MentorshipRequest", mentorshipRequestSchema);
