import http from "node:http";
import { createApp } from "./app.ts";
import { disconnectDatabase } from "./config/db.ts";
import { env } from "./config/env.ts";
import { disconnectRedis } from "./config/redis.ts";
import { ensureRuntimeReady } from "./runtime.ts";
import { attachSocketServer } from "./socket/index.ts";

const app = createApp();
const httpServer = http.createServer(app);
attachSocketServer(httpServer);

if (!process.env.VERCEL && env.NODE_ENV !== "test") {
  ensureRuntimeReady()
    .then(({ dbMode, redisMode }) => {
      httpServer.listen(env.PORT, env.HOST, () => {
        console.log(
          `[server] Alumni Portal Backend listening on http://${env.HOST}:${env.PORT} (DB=${dbMode}, Redis=${redisMode})`
        );
      });
    })
    .catch((err) => {
      console.error("[server] Fatal startup error:", err);
      process.exit(1);
    });

  async function shutdown() {
    httpServer.close(async () => {
      await disconnectRedis();
      await disconnectDatabase();
      process.exit(0);
    });
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

export default httpServer;
