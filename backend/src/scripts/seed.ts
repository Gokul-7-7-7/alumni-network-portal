import { connectDatabase, disconnectDatabase } from "../config/db.ts";
import { connectRedis, disconnectRedis } from "../config/redis.ts";
import { ensureSeedData } from "../services/seedService.ts";

async function run() {
  const db = await connectDatabase();
  const redis = await connectRedis();
  const seeded = await ensureSeedData();
  console.log(`[seed] DB=${db.mode}, Redis=${redis.mode}, seeded=${seeded}`);
  await disconnectRedis();
  await disconnectDatabase();
}

run().catch((err) => {
  console.error("[seed] Failed:", err);
  process.exit(1);
});
