import type { NextFunction, Request, Response } from "express";
import { User, type UserDocument } from "../models/User.ts";
import { verifyToken, type UserRole } from "../utils/jwt.ts";

export interface AuthenticatedRequest extends Request {
  user?: UserDocument;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const queryToken = req.query.token;
  if (typeof queryToken === "string" && queryToken.trim()) {
    return queryToken.trim();
  }
  return null;
}

export async function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: "UNAUTHORIZED", message: "Authentication token required." });
    return;
  }

  try {
    const claims = verifyToken(token, "access");
    const user = await User.findById(claims.sub);
    if (!user) {
      res.status(401).json({ error: "UNAUTHORIZED", message: "User account no longer exists." });
      return;
    }
    if (user.status === "suspended") {
      res.status(403).json({ error: "ACCOUNT_SUSPENDED", message: "Your account is suspended." });
      return;
    }
    if (user.tokenVersion !== claims.tokenVersion) {
      res.status(401).json({ error: "TOKEN_REVOKED", message: "Session has been invalidated." });
      return;
    }

    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({
      error: "INVALID_TOKEN",
      message: (err as Error).message || "Invalid or expired token.",
    });
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    const claims = verifyToken(token, "access");
    const user = await User.findById(claims.sub);
    if (user && user.status === "active" && user.tokenVersion === claims.tokenVersion) {
      req.user = user;
    }
  } catch {
    // Ignore invalid optional auth
  }
  next();
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "UNAUTHORIZED", message: "Authentication required." });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: "FORBIDDEN",
        message: `Requires one of roles: ${roles.join(", ")}`,
      });
      return;
    }
    next();
  };
}
