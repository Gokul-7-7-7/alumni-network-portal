import fs from "node:fs";
import mongoose from "mongoose";
import type { MongoMemoryServer } from "mongodb-memory-server";
import { env } from "./env.ts";

let memoryServer: MongoMemoryServer | null = null;
let databaseMode: "mongodb" | "mongodb-memory-server" | "disconnected" = "disconnected";

export interface DatabaseConnectionResult {
  mode: "mongodb" | "mongodb-memory-server";
  uri: string;
  dbName: string;
}

export async function connectDatabase(overrideUri?: string): Promise<DatabaseConnectionResult> {
  const targetUri = (overrideUri ?? env.MONGO_URI).trim();

  if (mongoose.connection.readyState === 1) {
    return {
      mode: databaseMode === "disconnected" ? "mongodb" : databaseMode,
      uri: targetUri || memoryServer?.getUri() || "",
      dbName: mongoose.connection.name,
    };
  }

  if (targetUri) {
    try {
      await mongoose.connect(targetUri, {
        dbName: env.MONGO_DB_NAME,
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 10,
      });
      databaseMode = "mongodb";
      return { mode: "mongodb", uri: targetUri, dbName: mongoose.connection.name };
    } catch (err) {
      if (!env.MONGO_MEMORY_FALLBACK) {
        throw err;
      }
      console.warn(
        `[db] Could not connect to MONGO_URI (${(err as Error).message}); falling back to mongodb-memory-server.`
      );
    }
  }

  if (!env.MONGO_MEMORY_FALLBACK) {
    throw new Error("MONGO_URI is not configured and MONGO_MEMORY_FALLBACK is disabled.");
  }

  fs.mkdirSync(env.mongomsDownloadDir, { recursive: true });
  const { MongoMemoryServer: MemoryServerCtor } = await import("mongodb-memory-server");
  memoryServer = await MemoryServerCtor.create({
    binary: {
      downloadDir: env.mongomsDownloadDir,
    },
    instance: {
      dbName: env.MONGO_DB_NAME,
    },
  });

  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri, { dbName: env.MONGO_DB_NAME });
  databaseMode = "mongodb-memory-server";

  return {
    mode: "mongodb-memory-server",
    uri: memUri,
    dbName: mongoose.connection.name,
  };
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  databaseMode = "disconnected";
}

export function getDatabaseStatus() {
  return {
    mode: databaseMode,
    connected: mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
    dbName: mongoose.connection.name || env.MONGO_DB_NAME,
  };
}
