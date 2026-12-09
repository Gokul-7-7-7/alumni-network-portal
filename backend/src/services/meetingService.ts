import crypto from "node:crypto";
import { env } from "../config/env.ts";

export interface MeetingProvisionResult {
  provider: "zoom" | "google_meet";
  meetingId: string;
  meetingUrl: string;
  mode: "live-api" | "local-adapter";
}

function isZoomConfigured(): boolean {
  return Boolean(env.ZOOM_ACCOUNT_ID && env.ZOOM_CLIENT_ID && env.ZOOM_CLIENT_SECRET);
}

export async function provisionVirtualMeeting(params: {
  title: string;
  startAt: Date;
  durationMinutes?: number;
  provider: "zoom" | "google_meet";
}): Promise<MeetingProvisionResult> {
  if (params.provider === "zoom" && isZoomConfigured()) {
    try {
      const credentials = Buffer.from(`${env.ZOOM_CLIENT_ID}:${env.ZOOM_CLIENT_SECRET}`).toString(
        "base64"
      );
      const tokenRes = await fetch(
        `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(
          env.ZOOM_ACCOUNT_ID
        )}`,
        {
          method: "POST",
          headers: { Authorization: `Basic ${credentials}` },
        }
      );
      if (tokenRes.ok) {
        const tokenJson = (await tokenRes.json()) as { access_token: string };
        const meetingRes = await fetch("https://api.zoom.us/v2/users/me/meetings", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            topic: params.title,
            type: 2,
            start_time: params.startAt.toISOString(),
            duration: params.durationMinutes || 60,
          }),
        });
        if (meetingRes.ok) {
          const meetingJson = (await meetingRes.json()) as {
            id: number | string;
            join_url: string;
          };
          return {
            provider: "zoom",
            meetingId: String(meetingJson.id),
            meetingUrl: meetingJson.join_url,
            mode: "live-api",
          };
        }
      }
    } catch {
      // Fall back to local adapter
    }
  }

  if (params.provider === "zoom") {
    const meetingId = String(Math.floor(80000000000 + Math.random() * 19999999999));
    return {
      provider: "zoom",
      meetingId,
      meetingUrl: `https://zoom.us/j/${meetingId}`,
      mode: "local-adapter",
    };
  }

  const segment = () => crypto.randomBytes(2).toString("hex").slice(0, 3);
  const code = `${segment()}-${crypto.randomBytes(2).toString("hex")}-${segment()}`;
  return {
    provider: "google_meet",
    meetingId: code,
    meetingUrl: `https://meet.google.com/${code}`,
    mode: "local-adapter",
  };
}
