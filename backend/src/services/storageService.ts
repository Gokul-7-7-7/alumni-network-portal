import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import mongoose from "mongoose";
import { env } from "../config/env.ts";
import { StoredFile } from "../models/StoredFile.ts";

export type StorageProvider = "local" | "mongodb" | "s3";

let s3Client: S3Client | null = null;

function isS3Configured(): boolean {
  return Boolean(env.AWS_S3_BUCKET && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY);
}

function resolveStorageProvider(): StorageProvider {
  if (env.STORAGE_PROVIDER === "local") return "local";
  if (env.STORAGE_PROVIDER === "mongodb") return "mongodb";
  if (env.STORAGE_PROVIDER === "s3") {
    return isS3Configured() ? "s3" : "local";
  }
  if (isS3Configured()) return "s3";
  if (env.NODE_ENV === "production" && mongoose.connection.readyState === 1) {
    return "mongodb";
  }
  return "local";
}

function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.AWS_REGION,
      ...(env.AWS_S3_ENDPOINT ? { endpoint: env.AWS_S3_ENDPOINT } : {}),
      forcePathStyle: env.AWS_S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
}

export interface StoredFileMetadata {
  fileName: string;
  originalName: string;
  storageKey: string;
  storageProvider: StorageProvider;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export async function storeUploadedFile(params: {
  folder: "resumes" | "avatars" | "recordings" | "media";
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  publicUrlBase: string;
}): Promise<StoredFileMetadata> {
  const safeBase = path
    .basename(params.originalName)
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);
  const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const storedFileName = `${uniqueSuffix}-${safeBase || "file.bin"}`;
  const storageKey = `${params.folder}/${storedFileName}`;
  const provider = resolveStorageProvider();

  if (provider === "s3") {
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        Key: storageKey,
        Body: params.buffer,
        ContentType: params.mimeType,
      })
    );
    return {
      fileName: safeBase || storedFileName,
      originalName: params.originalName,
      storageKey,
      storageProvider: "s3",
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      url: params.publicUrlBase,
    };
  }

  if (provider === "mongodb") {
    if (params.buffer.length > 15 * 1024 * 1024) {
      throw new Error("File exceeds the 15 MB MongoDB document storage limit.");
    }
    await StoredFile.create({
      storageKey,
      folder: params.folder,
      fileName: safeBase || storedFileName,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      data: params.buffer,
    });
    return {
      fileName: safeBase || storedFileName,
      originalName: params.originalName,
      storageKey,
      storageProvider: "mongodb",
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      url: params.publicUrlBase,
    };
  }

  const targetDir = path.join(env.uploadRoot, params.folder);
  fs.mkdirSync(targetDir, { recursive: true });
  const absolutePath = path.join(env.uploadRoot, storageKey);
  fs.writeFileSync(absolutePath, params.buffer);

  return {
    fileName: safeBase || storedFileName,
    originalName: params.originalName,
    storageKey,
    storageProvider: "local",
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    url: params.publicUrlBase,
  };
}

export async function readStoredFile(
  storageKey: string,
  provider: StorageProvider = "local"
): Promise<Buffer | null> {
  if (provider === "s3" && isS3Configured()) {
    const response = await getS3Client().send(
      new GetObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        Key: storageKey,
      })
    );
    if (!response.Body) return null;
    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  if (provider === "mongodb") {
    const doc = await StoredFile.findOne({ storageKey }).select("data");
    if (!doc?.data) return null;
    return Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data);
  }

  const resolvedPath = path.resolve(env.uploadRoot, storageKey);
  if (!resolvedPath.startsWith(env.uploadRoot)) {
    throw new Error("Invalid storage path");
  }
  if (!fs.existsSync(resolvedPath)) return null;
  return fs.readFileSync(resolvedPath);
}

export async function deleteStoredFile(
  storageKey?: string,
  provider: StorageProvider = "local"
): Promise<void> {
  if (!storageKey) return;
  try {
    if (provider === "s3" && isS3Configured()) {
      await getS3Client().send(
        new DeleteObjectCommand({
          Bucket: env.AWS_S3_BUCKET,
          Key: storageKey,
        })
      );
      return;
    }
    if (provider === "mongodb") {
      await StoredFile.deleteOne({ storageKey });
      return;
    }
    const resolvedPath = path.resolve(env.uploadRoot, storageKey);
    if (resolvedPath.startsWith(env.uploadRoot) && fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
    }
  } catch {
    // Best-effort cleanup; never block primary operations
  }
}

export function getStorageStatus() {
  const provider = resolveStorageProvider();
  return {
    provider,
    bucket: provider === "s3" ? env.AWS_S3_BUCKET : undefined,
    endpoint: provider === "s3" && env.AWS_S3_ENDPOINT ? env.AWS_S3_ENDPOINT : undefined,
    uploadRoot: provider === "local" ? env.uploadRoot : undefined,
  };
}
