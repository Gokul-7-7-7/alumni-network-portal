import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, "../..");

dotenv.config({ path: path.join(backendRoot, ".env") });

function parseOptionalBoolean(defaultValue: boolean) {
  return z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((value) => {
      if (value === undefined || value === "") return defaultValue;
      if (typeof value === "boolean") return value;
      return !["false", "0", "no", "off"].includes(value.trim().toLowerCase());
    });
}

const nodeEnv = z.enum(["development", "test", "production"]).default("development").parse(process.env.NODE_ENV);
const isProduction = nodeEnv === "production";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default(isProduction ? "0.0.0.0" : "127.0.0.1"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  TRUST_PROXY: parseOptionalBoolean(isProduction),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  SERVE_FRONTEND: z.enum(["auto", "true", "false"]).default("auto"),
  FRONTEND_DIST_DIR: z.string().default("../frontend/dist"),

  MONGO_URI: z.string().default(""),
  MONGODB_URI: z.string().default(""),
  MONGO_DB_NAME: z.string().default("alumni_portal"),
  MONGO_MEMORY_FALLBACK: parseOptionalBoolean(!isProduction),
  MONGOMS_DOWNLOAD_DIR: z.string().default("./.cache/mongodb-binaries"),

  REDIS_URL: z.string().default(""),
  KV_URL: z.string().default(""),
  REDIS_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  REDIS_MEMORY_FALLBACK: parseOptionalBoolean(true),

  JWT_SECRET: z.string().min(16).default("dev-jwt-secret-change-in-production-32chars"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),
  DATA_ENCRYPTION_KEY: z
    .string()
    .default("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),

  UPLOAD_DIR: z.string().default("./uploads"),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(10),
  STORAGE_PROVIDER: z.enum(["auto", "local", "mongodb", "s3"]).default("auto"),
  AWS_REGION: z.string().default("ap-south-1"),
  AWS_S3_BUCKET: z.string().default(""),
  AWS_S3_ENDPOINT: z.string().default(""),
  AWS_S3_FORCE_PATH_STYLE: parseOptionalBoolean(false),
  AWS_ACCESS_KEY_ID: z.string().default(""),
  AWS_SECRET_ACCESS_KEY: z.string().default(""),

  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  GOOGLE_REDIRECT_URI: z
    .string()
    .default("http://localhost:4000/api/auth/oauth/google/callback"),
  LINKEDIN_CLIENT_ID: z.string().default(""),
  LINKEDIN_CLIENT_SECRET: z.string().default(""),
  LINKEDIN_REDIRECT_URI: z
    .string()
    .default("http://localhost:4000/api/auth/oauth/linkedin/callback"),

  ZOOM_ACCOUNT_ID: z.string().default(""),
  ZOOM_CLIENT_ID: z.string().default(""),
  ZOOM_CLIENT_SECRET: z.string().default(""),
  GOOGLE_MEET_CREDENTIALS_JSON: z.string().default(""),

  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  SMTP_FROM: z.string().default("noreply@alumni-portal.edu"),

  TWILIO_ACCOUNT_SID: z.string().default(""),
  TWILIO_AUTH_TOKEN: z.string().default(""),
  TWILIO_PHONE_NUMBER: z.string().default(""),
});

const parsed = envSchema.parse(process.env);
const normalizedOrigins = parsed.CORS_ORIGIN.split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

const platformOrigins = [
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "",
  process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : "",
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "",
  process.env.RENDER_EXTERNAL_URL || "",
]
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

export const env = {
  ...parsed,
  MONGO_URI: parsed.MONGO_URI || parsed.MONGODB_URI,
  REDIS_URL: parsed.REDIS_URL || parsed.KV_URL,
  backendRoot,
  uploadRoot: path.resolve(backendRoot, parsed.UPLOAD_DIR),
  frontendDistDir: path.resolve(backendRoot, parsed.FRONTEND_DIST_DIR),
  mongomsDownloadDir: path.resolve(backendRoot, parsed.MONGOMS_DOWNLOAD_DIR),
  corsOrigins: normalizedOrigins.includes("*")
    ? true
    : Array.from(new Set([...normalizedOrigins, ...platformOrigins])),
};
