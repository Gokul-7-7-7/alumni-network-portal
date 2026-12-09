import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ZodError } from "zod";

export class HttpError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: "NOT_FOUND",
    message: `Route ${req.method} ${req.originalUrl} not found.`,
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.code,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: "VALIDATION_ERROR",
      message: err.issues[0]?.message || "Request validation failed.",
      details: err.issues,
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    res.status(400).json({
      error: "UPLOAD_ERROR",
      message: err.message,
    });
    return;
  }

  const maybeMongo = err as { code?: number; name?: string; message?: string };
  if (maybeMongo?.code === 11000) {
    res.status(409).json({
      error: "CONFLICT",
      message: "A record with this unique value already exists.",
    });
    return;
  }
  if (maybeMongo?.name === "CastError" || maybeMongo?.name === "ValidationError") {
    res.status(400).json({
      error: "BAD_REQUEST",
      message: maybeMongo.message || "Invalid request parameters.",
    });
    return;
  }

  console.error("[error]", err);
  res.status(500).json({
    error: "INTERNAL_SERVER_ERROR",
    message: err instanceof Error ? err.message : "An unexpected error occurred.",
  });
}
