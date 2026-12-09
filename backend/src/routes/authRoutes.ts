import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { cacheInvalidatePrefix } from "../config/redis.ts";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.ts";
import { HttpError } from "../middleware/error.ts";
import { AuditLog } from "../models/AuditLog.ts";
import { formatDisplayLabel, getInitials, User, type UserDocument } from "../models/User.ts";
import {
  buildOAuthAuthorizeUrl,
  exchangeOAuthProfile,
  type OAuthProvider,
} from "../services/oauthService.ts";
import { emitPortalSync } from "../socket/index.ts";
import { hashPassword, verifyPassword } from "../utils/crypto.ts";
import { signAccessToken, signRefreshToken, verifyToken } from "../utils/jwt.ts";

const router = Router();

function serializeAuthUser(user: UserDocument) {
  return {
    id: user._id.toString(),
    name: user.name,
    displayLabel: formatDisplayLabel(user),
    initials: getInitials(user.name),
    email: user.email,
    role: user.role,
    batch: user.batch,
    department: user.department,
    headline: user.headline,
    industry: user.industry,
    location: user.location,
    currentRole: user.currentRole,
    company: user.company,
    skills: user.skills,
    expertise: user.expertise,
    interests: user.interests,
    isMentorAvailable: user.isMentorAvailable,
    engagementScore: user.engagementScore,
    resume: user.resume?.fileName
      ? {
          fileName: user.resume.fileName,
          url: user.resume.url,
          visibleToRecruiters: user.resume.visibleToRecruiters,
          uploadedAt: user.resume.uploadedAt,
        }
      : null,
  };
}

function issueTokenPair(user: UserDocument) {
  const claims = {
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
    tokenVersion: user.tokenVersion,
  };
  return {
    accessToken: signAccessToken(claims),
    refreshToken: signRefreshToken(claims),
  };
}

const registerSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters."),
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  password: z.string().min(4, "Password must be at least 4 characters."),
  role: z.enum(["student", "alumni", "faculty"]).default("student"),
  batch: z.string().trim().optional().default(""),
  department: z.string().trim().optional().default(""),
  industry: z.string().trim().optional().default(""),
  location: z.string().trim().optional().default(""),
  currentRole: z.string().trim().optional().default(""),
  company: z.string().trim().optional().default(""),
  skills: z.array(z.string().trim()).optional().default([]),
  interests: z.array(z.string().trim()).optional().default([]),
});

router.post("/register", async (req, res) => {
  const input = registerSchema.parse(req.body);
  const existing = await User.findOne({ email: input.email });
  if (existing) {
    throw new HttpError(409, "EMAIL_EXISTS", "An account with this email already exists.");
  }

  const passwordHash = await hashPassword(input.password);
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: input.role,
    batch: input.batch,
    department: input.department,
    industry: input.industry,
    location: input.location,
    currentRole: input.currentRole,
    company: input.company,
    skills: input.skills,
    interests: input.interests,
    authProviders: { email: true },
  });

  if (input.role === "alumni") {
    await cacheInvalidatePrefix("alumni:directory:");
  }
  emitPortalSync("user:registered");

  const tokens = issueTokenPair(user);
  res.status(201).json({
    ...tokens,
    user: serializeAuthUser(user),
  });
});

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  password: z.string().min(4, "Please enter your password (at least 4 characters)."),
  role: z.enum(["student", "alumni", "faculty", "admin"]).optional(),
});

router.post("/login", async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await User.findOne({ email: input.email });
  if (!user || !user.passwordHash) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }
  if (user.status === "suspended") {
    throw new HttpError(403, "ACCOUNT_SUSPENDED", "Your account has been suspended.");
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  if (input.role && user.role !== input.role) {
    throw new HttpError(
      403,
      "ROLE_MISMATCH",
      `This account is registered as "${user.role}", not "${input.role}".`
    );
  }

  user.lastActiveAt = new Date();
  await user.save();

  const tokens = issueTokenPair(user);
  res.json({
    ...tokens,
    user: serializeAuthUser(user),
  });
});

router.post("/refresh", async (req, res) => {
  const { refreshToken } = z.object({ refreshToken: z.string().min(1) }).parse(req.body);
  try {
    const claims = verifyToken(refreshToken, "refresh");
    const user = await User.findById(claims.sub);
    if (!user || user.status !== "active" || user.tokenVersion !== claims.tokenVersion) {
      throw new HttpError(401, "TOKEN_REVOKED", "Refresh token is invalid or revoked.");
    }
    const tokens = issueTokenPair(user);
    res.json({ ...tokens, user: serializeAuthUser(user) });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(401, "INVALID_REFRESH_TOKEN", "Invalid or expired refresh token.");
  }
});

router.post("/logout", authenticate, async (req: AuthenticatedRequest, res) => {
  if (req.user) {
    req.user.tokenVersion += 1;
    await req.user.save();
  }
  res.json({ message: "Logged out successfully." });
});

router.get("/me", authenticate, (req: AuthenticatedRequest, res) => {
  res.json({ user: serializeAuthUser(req.user!) });
});

function parseOAuthProvider(raw: string): OAuthProvider {
  if (raw === "google" || raw === "linkedin") return raw;
  throw new HttpError(400, "UNSUPPORTED_PROVIDER", "Provider must be google or linkedin.");
}

router.get("/oauth/:provider", (req, res) => {
  const provider = parseOAuthProvider(req.params.provider);
  const state = (req.query.state as string) || crypto.randomBytes(12).toString("hex");
  const auth = buildOAuthAuthorizeUrl(provider, state);
  res.json({ provider, state, ...auth });
});

async function completeOAuthFlow(params: {
  provider: OAuthProvider;
  code: string;
  email?: string;
  name?: string;
  role?: "student" | "alumni" | "faculty";
}) {
  const oauthProfile = await exchangeOAuthProfile(params);

  let user = await User.findOne({
    $or: [
      { email: oauthProfile.email },
      params.provider === "google"
        ? { "authProviders.googleId": oauthProfile.providerId }
        : { "authProviders.linkedinId": oauthProfile.providerId },
    ],
  });

  if (!user) {
    user = await User.create({
      name: oauthProfile.name,
      email: oauthProfile.email,
      role: params.role || "alumni",
      headline: oauthProfile.headline || "",
      avatarUrl: oauthProfile.avatarUrl,
      authProviders: {
        email: false,
        ...(params.provider === "google"
          ? { googleId: oauthProfile.providerId }
          : { linkedinId: oauthProfile.providerId }),
      },
    });
    await cacheInvalidatePrefix("alumni:directory:");
  } else {
    if (params.provider === "google") {
      user.authProviders.googleId = oauthProfile.providerId;
    } else {
      user.authProviders.linkedinId = oauthProfile.providerId;
    }
    if (oauthProfile.avatarUrl && !user.avatarUrl) {
      user.avatarUrl = oauthProfile.avatarUrl;
    }
    user.lastActiveAt = new Date();
    await user.save();
  }

  await AuditLog.create({
    actorId: user._id,
    action: `OAUTH_LOGIN_${params.provider.toUpperCase()}`,
    targetType: "User",
    targetId: user._id.toString(),
    metadata: { mode: oauthProfile.mode },
  });

  const tokens = issueTokenPair(user);
  return {
    mode: oauthProfile.mode,
    provider: params.provider,
    ...tokens,
    user: serializeAuthUser(user),
  };
}

router.get("/oauth/:provider/callback", async (req, res) => {
  const provider = parseOAuthProvider(req.params.provider);
  const code = typeof req.query.code === "string" ? req.query.code : `local-${provider}-demo-code`;
  const email = typeof req.query.email === "string" ? req.query.email : undefined;
  const name = typeof req.query.name === "string" ? req.query.name : undefined;
  const result = await completeOAuthFlow({ provider, code, email, name });
  res.json(result);
});

router.post("/oauth/:provider/exchange", async (req, res) => {
  const provider = parseOAuthProvider(req.params.provider);
  const body = z
    .object({
      code: z.string().default(`local-${provider}-demo-code`),
      email: z.string().email().optional(),
      name: z.string().trim().optional(),
      role: z.enum(["student", "alumni", "faculty"]).optional(),
    })
    .parse(req.body);

  const result = await completeOAuthFlow({ provider, ...body });
  res.json(result);
});

export default router;
