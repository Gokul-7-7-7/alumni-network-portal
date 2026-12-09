import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { env } from "../config/env.ts";
import { User } from "../models/User.ts";
import { ensureRuntimeReady } from "../runtime.ts";
import { verifyToken } from "../utils/jwt.ts";

let io: SocketIOServer | null = null;

interface SocketUserData {
  userId: string;
  role: string;
  email: string;
}

export function attachSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
  });

  io.use(async (socket: Socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.query?.token as string | undefined);

    if (!token) {
      next(new Error("Authentication token required"));
      return;
    }

    try {
      if (env.NODE_ENV !== "test") {
        await ensureRuntimeReady();
      }
      const claims = verifyToken(token, "access");
      const user = await User.findById(claims.sub).select("_id role email status tokenVersion");
      if (!user || user.status !== "active" || user.tokenVersion !== claims.tokenVersion) {
        next(new Error("Unauthorized socket session"));
        return;
      }
      socket.data.user = {
        userId: user._id.toString(),
        role: user.role,
        email: user.email,
      } satisfies SocketUserData;
      next();
    } catch {
      next(new Error("Invalid authentication token"));
    }
  });

  io.on("connection", (socket) => {
    const userData = socket.data.user as SocketUserData | undefined;
    if (!userData) return;

    socket.join(`user:${userData.userId}`);
    socket.join(`role:${userData.role}`);

    socket.on("conversation:join", (conversationKey: string) => {
      if (typeof conversationKey === "string" && conversationKey.includes(userData.userId)) {
        socket.join(`conversation:${conversationKey}`);
      }
    });

    socket.on("forum:join", (groupId: string) => {
      if (typeof groupId === "string" && groupId.trim()) {
        socket.join(`forum:${groupId.trim()}`);
      }
    });

    socket.on("message:typing", (payload: { recipientId?: string }) => {
      if (payload?.recipientId) {
        io?.to(`user:${payload.recipientId}`).emit("message:typing", {
          fromUserId: userData.userId,
        });
      }
    });
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToRole(role: string, event: string, payload: unknown): void {
  io?.to(`role:${role}`).emit(event, payload);
}

export function emitPortalSync(reason: string): void {
  io?.emit("portal:sync", { reason, timestamp: new Date().toISOString() });
}
