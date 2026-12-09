import { io, type Socket } from "socket.io-client";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "";
const TOKEN_STORAGE_KEY = "alumni_portal_tokens_v1";

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

export class ApiHttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredTokens(): StoredTokens | null {
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTokens>;
    if (!parsed.accessToken) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken || "",
    };
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens: StoredTokens | null): void {
  try {
    if (!tokens) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
    }
  } catch {
    // Ignore storage errors
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    isFormData?: boolean;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  const tokens = getStoredTokens();

  if (!options.skipAuth && tokens?.accessToken) {
    headers.Authorization = `Bearer ${tokens.accessToken}`;
  }

  let payload: BodyInit | undefined;
  if (options.body !== undefined) {
    if (options.isFormData && options.body instanceof FormData) {
      payload = options.body;
    } else {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(options.body);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method || "GET",
    headers,
    body: payload,
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
  } & T;

  if (!response.ok) {
    throw new ApiHttpError(
      response.status,
      data.error || "API_ERROR",
      data.message || `Request failed (${response.status})`
    );
  }

  return data as T;
}

let socketInstance: Socket | null = null;
let socketToken: string | null = null;

export function connectPortalSocket(
  accessToken: string,
  handlers: {
    onSync?: (reason: string) => void;
    onMessage?: (payload: { senderLabel?: string; body?: string }) => void;
    onNotification?: (payload: { title?: string; body?: string }) => void;
  }
): () => void {
  if (socketInstance && socketToken === accessToken) {
    return () => {};
  }

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  socketToken = accessToken;
  const socketUrl = API_BASE || window.location.origin;
  const socket = io(socketUrl, {
    auth: { token: accessToken },
    transports: ["websocket"],
  });
  socketInstance = socket;

  socket.on("portal:sync", (payload: { reason?: string }) => {
    handlers.onSync?.(payload?.reason || "sync");
  });
  socket.on("message:new", (payload: { senderLabel?: string; body?: string }) => {
    handlers.onMessage?.(payload);
  });
  socket.on("notification:new", (payload: { title?: string; body?: string }) => {
    handlers.onNotification?.(payload);
  });

  return () => {
    if (socketInstance === socket) {
      socket.disconnect();
      socketInstance = null;
      socketToken = null;
    }
  };
}

export function disconnectPortalSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    socketToken = null;
  }
}
