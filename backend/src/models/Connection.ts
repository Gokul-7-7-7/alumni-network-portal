import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface ConnectionDocument extends Document {
  requesterId: Types.ObjectId;
  recipientId: Types.ObjectId;
  status: "pending" | "accepted" | "rejected";
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const connectionSchema = new Schema<ConnectionDocument>(
  {
    requesterId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected"],
      default: "pending",
      index: true,
    },
    note: { type: String, trim: true },
  },
  { timestamps: true }
);

connectionSchema.index({ requesterId: 1, recipientId: 1 }, { unique: true });

export const Connection: Model<ConnectionDocument> =
  mongoose.models.Connection || mongoose.model<ConnectionDocument>("Connection", connectionSchema);
