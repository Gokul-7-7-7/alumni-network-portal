import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface ReminderLogDocument extends Document {
  channel: "email" | "sms";
  recipientUserId?: Types.ObjectId;
  recipientAddress: string;
  eventId?: Types.ObjectId;
  subject?: string;
  body: string;
  provider: "smtp" | "twilio" | "local-outbox";
  status: "sent" | "simulated" | "failed";
  externalId?: string;
  error?: string;
  sentAt: Date;
}

const reminderLogSchema = new Schema<ReminderLogDocument>(
  {
    channel: { type: String, enum: ["email", "sms"], required: true, index: true },
    recipientUserId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    recipientAddress: { type: String, required: true, trim: true },
    eventId: { type: Schema.Types.ObjectId, ref: "Event", index: true },
    subject: { type: String, trim: true },
    body: { type: String, required: true },
    provider: {
      type: String,
      enum: ["smtp", "twilio", "local-outbox"],
      required: true,
    },
    status: {
      type: String,
      enum: ["sent", "simulated", "failed"],
      required: true,
    },
    externalId: { type: String },
    error: { type: String },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const ReminderLog: Model<ReminderLogDocument> =
  mongoose.models.ReminderLog ||
  mongoose.model<ReminderLogDocument>("ReminderLog", reminderLogSchema);
