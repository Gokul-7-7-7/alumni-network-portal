import { Redis } from "ioredis";
import RedisMock from "ioredis-mock";
import { env } from "./env.ts";

export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode?: string, duration?: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  keys(pattern: string): Promise<string[]>;
  ping(): Promise<string>;
  quit(): Promise<unknown>;
}

let client: RedisLike | null = null;
let redisMode: "redis" | "ioredis-mock" | "disconnected" = "disconnected";

function createMockRedis(): RedisLike {
  const MockCtor = RedisMock as unknown as new () => RedisLike;
  redisMode = "ioredis-mock";
  return new MockCtor();
}

export async function connectRedis(overrideUrl?: string): Promise<{ mode: "redis" | "ioredis-mock" }> {
  if (client) {
    return { mode: redisMode === "redis" ? "redis" : "ioredis-mock" };
  }

  const targetUrl = (overrideUrl ?? env.REDIS_URL).trim();

  if (targetUrl) {
    try {
      const realClient = new Redis(targetUrl, {
        maxRetriesPerRequest: 1,
        connectTimeout: 5000,
        lazyConnect: true,
      });
      realClient.on("error", (err) => {
        console.warn("[redis] Client error:", err.message);
      });
      await realClient.connect();
      await realClient.ping();
      client = realClient as unknown as RedisLike;
      redisMode = "redis";
      return { mode: "redis" };
    } catch (err) {
      if (!env.REDIS_MEMORY_FALLBACK) {
        throw err;
      }
      console.warn(
        `[redis] Could not connect to REDIS_URL (${(err as Error).message}); falling back to ioredis-mock.`
      );
    }
  }

  if (!env.REDIS_MEMORY_FALLBACK) {
    throw new Error("REDIS_URL is not configured and REDIS_MEMORY_FALLBACK is disabled.");
  }

  client = createMockRedis();
  return { mode: "ioredis-mock" };
}

export function getRedisClient(): RedisLike {
  if (!client) {
    client = createMockRedis();
  }
  return client;
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await getRedisClient().get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function cacheSetJson(
  key: string,
  value: unknown,
  ttlSeconds = env.REDIS_CACHE_TTL_SECONDS
): Promise<void> {
  try {
    const serialized = JSON.stringify(value);
    await getRedisClient().set(key, serialized, "EX", ttlSeconds);
  } catch {
    // Cache writes are best-effort and never break primary requests
  }
}

export async function cacheInvalidatePrefix(prefix: string): Promise<number> {
  try {
    const redis = getRedisClient();
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length === 0) return 0;
    return await redis.del(...keys);
  } catch {
    return 0;
  }
}

export async function disconnectRedis(): Promise<void> {
  if (client) {
    try {
      await client.quit();
    } catch {
      // Ignore quit error on mock client
    }
    client = null;
  }
  redisMode = "disconnected";
}

export function getRedisStatus() {
  return {
    mode: redisMode,
    connected: redisMode !== "disconnected",
    ttlSeconds: env.REDIS_CACHE_TTL_SECONDS,
  };
}
