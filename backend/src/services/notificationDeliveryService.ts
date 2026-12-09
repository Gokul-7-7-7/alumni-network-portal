import crypto from "node:crypto";
import nodemailer from "nodemailer";
import { env } from "../config/env.ts";
import { Notification, type NotificationType } from "../models/Notification.ts";
import { ReminderLog } from "../models/ReminderLog.ts";
import { emitToUser } from "../socket/index.ts";

let transporter: nodemailer.Transporter | null = null;

function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

function isTwilioConfigured(): boolean {
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_PHONE_NUMBER);
}

function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

export async function sendEmailAlert(params: {
  to: string;
  subject: string;
  body: string;
  userId?: string;
  eventId?: string;
}) {
  if (isSmtpConfigured()) {
    try {
      const info = await getTransporter().sendMail({
        from: env.SMTP_FROM,
        to: params.to,
        subject: params.subject,
        text: params.body,
      });
      return await ReminderLog.create({
        channel: "email",
        recipientUserId: params.userId,
        recipientAddress: params.to,
        eventId: params.eventId,
        subject: params.subject,
        body: params.body,
        provider: "smtp",
        status: "sent",
        externalId: info.messageId,
      });
    } catch (err) {
      return await ReminderLog.create({
        channel: "email",
        recipientUserId: params.userId,
        recipientAddress: params.to,
        eventId: params.eventId,
        subject: params.subject,
        body: params.body,
        provider: "smtp",
        status: "failed",
        error: (err as Error).message,
      });
    }
  }

  return await ReminderLog.create({
    channel: "email",
    recipientUserId: params.userId,
    recipientAddress: params.to,
    eventId: params.eventId,
    subject: params.subject,
    body: params.body,
    provider: "local-outbox",
    status: "simulated",
    externalId: `email-${crypto.randomUUID()}`,
  });
}

export async function sendSmsAlert(params: {
  to: string;
  body: string;
  userId?: string;
  eventId?: string;
}) {
  if (isTwilioConfigured()) {
    try {
      const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`;
      const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString(
        "base64"
      );
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          To: params.to,
          From: env.TWILIO_PHONE_NUMBER,
          Body: params.body,
        }),
      });
      const json = (await response.json()) as { sid?: string; message?: string };
      if (!response.ok) {
        throw new Error(json.message || "Twilio SMS request failed");
      }
      return await ReminderLog.create({
        channel: "sms",
        recipientUserId: params.userId,
        recipientAddress: params.to,
        eventId: params.eventId,
        body: params.body,
        provider: "twilio",
        status: "sent",
        externalId: json.sid,
      });
    } catch (err) {
      return await ReminderLog.create({
        channel: "sms",
        recipientUserId: params.userId,
        recipientAddress: params.to,
        eventId: params.eventId,
        body: params.body,
        provider: "twilio",
        status: "failed",
        error: (err as Error).message,
      });
    }
  }

  return await ReminderLog.create({
    channel: "sms",
    recipientUserId: params.userId,
    recipientAddress: params.to,
    eventId: params.eventId,
    body: params.body,
    provider: "local-outbox",
    status: "simulated",
    externalId: `sms-${crypto.randomUUID()}`,
  });
}

export async function createAndEmitNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  metadata?: Record<string, unknown>;
}) {
  const notification = await Notification.create(params);
  emitToUser(params.userId, "notification:new", notification);
  return notification;
}

export function getNotificationProviderStatus() {
  return {
    email: isSmtpConfigured() ? "smtp" : "local-outbox",
    sms: isTwilioConfigured() ? "twilio" : "local-outbox",
  };
}
