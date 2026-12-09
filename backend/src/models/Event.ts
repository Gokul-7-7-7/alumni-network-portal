import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface EventRsvpEntry {
  userId: Types.ObjectId;
  status: "going" | "interested" | "cancelled";
  remindEmail: boolean;
  remindSms: boolean;
  rsvpedAt: Date;
}

export interface EventDocument extends Document {
  title: string;
  description: string;
  category: "networking" | "reunion" | "webinar" | "workshop" | "career_fair";
  startAt: Date;
  endAt: Date;
  location: string;
  isVirtual: boolean;
  meetingProvider: "zoom" | "google_meet" | "none";
  meetingUrl?: string;
  meetingId?: string;
  recordingUrl?: string;
  organizerId: Types.ObjectId;
  organizerLabel: string;
  capacity?: number;
  status: "pending" | "approved" | "rejected" | "cancelled";
  moderatedBy?: Types.ObjectId;
  moderationNote?: string;
  moderatedAt?: Date;
  rsvps: EventRsvpEntry[];
  remindersSentAt: Date[];
  createdAt: Date;
  updatedAt: Date;
}

const eventRsvpSchema = new Schema<EventRsvpEntry>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["going", "interested", "cancelled"],
      default: "going",
    },
    remindEmail: { type: Boolean, default: true },
    remindSms: { type: Boolean, default: false },
    rsvpedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const eventSchema = new Schema<EventDocument>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    category: {
      type: String,
      enum: ["networking", "reunion", "webinar", "workshop", "career_fair"],
      default: "networking",
    },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    location: { type: String, default: "Main Auditorium", trim: true },
    isVirtual: { type: Boolean, default: false },
    meetingProvider: {
      type: String,
      enum: ["zoom", "google_meet", "none"],
      default: "none",
    },
    meetingUrl: { type: String, trim: true },
    meetingId: { type: String, trim: true },
    recordingUrl: { type: String, trim: true },
    organizerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    organizerLabel: { type: String, required: true, trim: true },
    capacity: { type: Number },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled"],
      default: "pending",
      index: true,
    },
    moderatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    moderationNote: { type: String, trim: true },
    moderatedAt: { type: Date },
    rsvps: { type: [eventRsvpSchema], default: [] },
    remindersSentAt: { type: [Date], default: [] },
  },
  { timestamps: true }
);

export const Event: Model<EventDocument> =
  mongoose.models.Event || mongoose.model<EventDocument>("Event", eventSchema);
