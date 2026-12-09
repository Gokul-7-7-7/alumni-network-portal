import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface StoredFileDocument extends Document {
  storageKey: string;
  folder: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  data: Buffer;
  createdAt: Date;
  updatedAt: Date;
}

const storedFileSchema = new Schema<StoredFileDocument>(
  {
    storageKey: { type: String, required: true, unique: true, index: true },
    folder: { type: String, required: true, index: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

export const StoredFile: Model<StoredFileDocument> =
  mongoose.models.StoredFile || mongoose.model<StoredFileDocument>("StoredFile", storedFileSchema);
