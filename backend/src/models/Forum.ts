import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface SentimentAnalysisResult {
  score: number;
  label: "positive" | "neutral" | "negative";
  spamScore: number;
  flagged: boolean;
  reasons: string[];
}

export interface ForumGroupDocument extends Document {
  name: string;
  slug: string;
  description: string;
  category: "industry" | "location" | "batch" | "general";
  tag: string;
  createdBy: Types.ObjectId;
  members: Types.ObjectId[];
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ForumReplyEntry {
  _id: Types.ObjectId;
  authorId: Types.ObjectId;
  authorLabel: string;
  content: string;
  isAcceptedAnswer: boolean;
  upvotes: Types.ObjectId[];
  sentiment: SentimentAnalysisResult;
  createdAt: Date;
}

export interface ForumPostDocument extends Document {
  groupId: Types.ObjectId;
  authorId: Types.ObjectId;
  authorLabel: string;
  type: "discussion" | "question" | "experience";
  title: string;
  content: string;
  tags: string[];
  upvotes: Types.ObjectId[];
  isAnswered: boolean;
  acceptedReplyId?: Types.ObjectId;
  sentiment: SentimentAnalysisResult;
  moderationStatus: "approved" | "flagged" | "removed";
  replies: ForumReplyEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export interface PollOptionEntry {
  _id: Types.ObjectId;
  text: string;
  votes: Types.ObjectId[];
}

export interface PollDocument extends Document {
  groupId?: Types.ObjectId;
  question: string;
  options: PollOptionEntry[];
  allowMultiple: boolean;
  closesAt?: Date;
  createdBy: Types.ObjectId;
  status: "active" | "closed";
  createdAt: Date;
  updatedAt: Date;
}

const sentimentSchema = new Schema<SentimentAnalysisResult>(
  {
    score: { type: Number, default: 0 },
    label: { type: String, enum: ["positive", "neutral", "negative"], default: "neutral" },
    spamScore: { type: Number, default: 0 },
    flagged: { type: Boolean, default: false },
    reasons: { type: [String], default: [] },
  },
  { _id: false }
);

const forumGroupSchema = new Schema<ForumGroupDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "", trim: true },
    category: {
      type: String,
      enum: ["industry", "location", "batch", "general"],
      default: "general",
      index: true,
    },
    tag: { type: String, default: "", trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    members: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const forumReplySchema = new Schema<ForumReplyEntry>(
  {
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    authorLabel: { type: String, required: true },
    content: { type: String, required: true, trim: true },
    isAcceptedAnswer: { type: Boolean, default: false },
    upvotes: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    sentiment: { type: sentimentSchema, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const forumPostSchema = new Schema<ForumPostDocument>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: "ForumGroup", required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    authorLabel: { type: String, required: true },
    type: {
      type: String,
      enum: ["discussion", "question", "experience"],
      default: "discussion",
      index: true,
    },
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    tags: { type: [String], default: [] },
    upvotes: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    isAnswered: { type: Boolean, default: false },
    acceptedReplyId: { type: Schema.Types.ObjectId },
    sentiment: { type: sentimentSchema, required: true },
    moderationStatus: {
      type: String,
      enum: ["approved", "flagged", "removed"],
      default: "approved",
      index: true,
    },
    replies: { type: [forumReplySchema], default: [] },
  },
  { timestamps: true }
);

const pollOptionSchema = new Schema<PollOptionEntry>(
  {
    text: { type: String, required: true, trim: true },
    votes: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
  },
  { _id: true }
);

const pollSchema = new Schema<PollDocument>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: "ForumGroup", index: true },
    question: { type: String, required: true, trim: true },
    options: { type: [pollOptionSchema], required: true },
    allowMultiple: { type: Boolean, default: false },
    closesAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["active", "closed"], default: "active", index: true },
  },
  { timestamps: true }
);

export const ForumGroup: Model<ForumGroupDocument> =
  mongoose.models.ForumGroup || mongoose.model<ForumGroupDocument>("ForumGroup", forumGroupSchema);

export const ForumPost: Model<ForumPostDocument> =
  mongoose.models.ForumPost || mongoose.model<ForumPostDocument>("ForumPost", forumPostSchema);

export const Poll: Model<PollDocument> =
  mongoose.models.Poll || mongoose.model<PollDocument>("Poll", pollSchema);
