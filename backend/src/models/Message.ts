import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface MessageDocument extends Document {
  conversationKey: string;
  senderId: Types.ObjectId;
  recipientId: Types.ObjectId;
  encryptedBody: string;
  iv: string;
  authTag: string;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export function buildConversationKey(userA: string, userB: string): string {
  return [userA.toString(), userB.toString()].sort().join(":");
}

const messageSchema = new Schema<MessageDocument>(
  {
    conversationKey: { type: String, required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    encryptedBody: { type: String, required: true },
    iv: { type: String, required: true },
    authTag: { type: String, required: true },
    readAt: { type: Date },
  },
  { timestamps: true }
);

export const Message: Model<MessageDocument> =
  mongoose.models.Message || mongoose.model<MessageDocument>("Message", messageSchema);
