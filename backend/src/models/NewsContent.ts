import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface NewsContentDocument extends Document {
  type: "notice" | "success_story" | "blog" | "newsletter";
  title: string;
  summary: string;
  content: string;
  authorId: Types.ObjectId;
  authorLabel: string;
  featuredAlumniId?: Types.ObjectId;
  tags: string[];
  coverImageUrl?: string;
  status: "pending" | "published" | "rejected";
  pinned: boolean;
  likes: Types.ObjectId[];
  publishedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const newsContentSchema = new Schema<NewsContentDocument>(
  {
    type: {
      type: String,
      enum: ["notice", "success_story", "blog", "newsletter"],
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    summary: { type: String, default: "", trim: true },
    content: { type: String, required: true, trim: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    authorLabel: { type: String, required: true, trim: true },
    featuredAlumniId: { type: Schema.Types.ObjectId, ref: "User" },
    tags: { type: [String], default: [] },
    coverImageUrl: { type: String, trim: true },
    status: {
      type: String,
      enum: ["pending", "published", "rejected"],
      default: "published",
      index: true,
    },
    pinned: { type: Boolean, default: false },
    likes: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    publishedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const NewsContent: Model<NewsContentDocument> =
  mongoose.models.NewsContent ||
  mongoose.model<NewsContentDocument>("NewsContent", newsContentSchema);
