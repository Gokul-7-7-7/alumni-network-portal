import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.ts";

export type UserRole = "alumni" | "student" | "faculty" | "admin";

export interface JwtClaims {
  sub: string;
  email: string;
  role: UserRole;
  tokenVersion: number;
  type: "access" | "refresh";
}

export function signAccessToken(payload: Omit<JwtClaims, "type">): string {
  return jwt.sign({ ...payload, type: "access" }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });
}

export function signRefreshToken(payload: Omit<JwtClaims, "type">): string {
  return jwt.sign({ ...payload, type: "refresh" }, env.JWT_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions["expiresIn"],
  });
}

export function verifyToken(token: string, expectedType?: "access" | "refresh"): JwtClaims {
  const decoded = jwt.verify(token, env.JWT_SECRET) as JwtClaims;
  if (expectedType && decoded.type !== expectedType) {
    throw new Error(`Invalid token type: expected ${expectedType}`);
  }
  return decoded;
}
