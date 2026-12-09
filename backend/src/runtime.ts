import { connectDatabase } from "./config/db.ts";
import { connectRedis } from "./config/redis.ts";
import { ensureSeedData } from "./services/seedService.ts";

let runtimeReadyPromise: Promise<{ dbMode: string; redisMode: string }> | null = null;

export function ensureRuntimeReady() {
  if (!runtimeReadyPromise) {
    runtimeReadyPromise = (async () => {
      const db = await connectDatabase();
      const redis = await connectRedis();
      await ensureSeedData();
      return { dbMode: db.mode, redisMode: redis.mode };
    })().catch((err) => {
      runtimeReadyPromise = null;
      throw err;
    });
  }
  return runtimeReadyPromise;
}
