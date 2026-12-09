import { env } from "../config/env.ts";

export type OAuthProvider = "google" | "linkedin";

export interface OAuthProfile {
  provider: OAuthProvider;
  providerId: string;
  email: string;
  name: string;
  headline?: string;
  avatarUrl?: string;
  mode: "live-oauth" | "local-adapter";
}

export function isOAuthConfigured(provider: OAuthProvider): boolean {
  if (provider === "google") {
    return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  }
  return Boolean(env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET);
}

export function buildOAuthAuthorizeUrl(provider: OAuthProvider, state: string): {
  url: string;
  mode: "live-oauth" | "local-adapter";
} {
  if (provider === "google" && isOAuthConfigured("google")) {
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      response_type: "code",
      scope: "openid email profile",
      state,
      access_type: "offline",
      prompt: "consent",
    });
    return {
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      mode: "live-oauth",
    };
  }

  if (provider === "linkedin" && isOAuthConfigured("linkedin")) {
    const params = new URLSearchParams({
      client_id: env.LINKEDIN_CLIENT_ID,
      redirect_uri: env.LINKEDIN_REDIRECT_URI,
      response_type: "code",
      scope: "openid profile email",
      state,
    });
    return {
      url: `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`,
      mode: "live-oauth",
    };
  }

  const localParams = new URLSearchParams({
    code: `local-${provider}-demo-code`,
    state,
  });
  return {
    url: `/api/auth/oauth/${provider}/callback?${localParams.toString()}`,
    mode: "local-adapter",
  };
}

export async function exchangeOAuthProfile(params: {
  provider: OAuthProvider;
  code: string;
  email?: string;
  name?: string;
}): Promise<OAuthProfile> {
  if (params.provider === "google" && isOAuthConfigured("google") && !params.code.startsWith("local-")) {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.GOOGLE_REDIRECT_URI,
        grant_type: "authorization_code",
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error || "Google token exchange failed");
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userJson = (await userRes.json()) as {
      sub: string;
      email: string;
      name: string;
      picture?: string;
    };

    return {
      provider: "google",
      providerId: userJson.sub,
      email: userJson.email.toLowerCase(),
      name: userJson.name,
      avatarUrl: userJson.picture,
      mode: "live-oauth",
    };
  }

  if (
    params.provider === "linkedin" &&
    isOAuthConfigured("linkedin") &&
    !params.code.startsWith("local-")
  ) {
    const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: params.code,
        client_id: env.LINKEDIN_CLIENT_ID,
        client_secret: env.LINKEDIN_CLIENT_SECRET,
        redirect_uri: env.LINKEDIN_REDIRECT_URI,
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error || "LinkedIn token exchange failed");
    }

    const userRes = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userJson = (await userRes.json()) as {
      sub: string;
      email: string;
      name: string;
      picture?: string;
    };

    return {
      provider: "linkedin",
      providerId: userJson.sub,
      email: userJson.email.toLowerCase(),
      name: userJson.name,
      avatarUrl: userJson.picture,
      mode: "live-oauth",
    };
  }

  const fallbackEmail =
    params.email?.trim().toLowerCase() ||
    (params.provider === "google" ? "alumni@college.edu" : "linkedin.alumni@college.edu");
  const fallbackName =
    params.name?.trim() ||
    (params.provider === "google" ? "Gokul Raj" : "LinkedIn Alumni Member");

  return {
    provider: params.provider,
    providerId: `local-${params.provider}-${Buffer.from(fallbackEmail).toString("hex").slice(0, 12)}`,
    email: fallbackEmail,
    name: fallbackName,
    headline:
      params.provider === "linkedin" ? "Verified via LinkedIn Adapter" : "Verified via Google Adapter",
    mode: "local-adapter",
  };
}
