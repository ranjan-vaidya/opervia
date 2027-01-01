import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./errors.js";
import { serializeDoc } from "./serialize.js";

/**
 * Returns a standardized JSON success response with ObjectIds/Dates serialized.
 * @param {unknown} data
 * @param {number} [status=200]
 * @param {Record<string, string>} [headers]
 */
export function jsonOk(data, status = 200, headers = undefined) {
  return NextResponse.json(serializeDoc(data), { status, headers });
}

/**
 * Maps known errors to the unified API error envelope:
 * { error: { code, message, details? } }
 * @param {unknown} err
 */
export function handleApiError(err) {
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check your input and try again.",
          details: err.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 400 }
    );
  }

  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: serializeDoc(err.details) } : {}),
        },
      },
      { status: err.status }
    );
  }

  // Handle MongoDB duplicate key errors cleanly without leaking internals
  if (err && typeof err === "object" && err.code === 11000) {
    return NextResponse.json(
      {
        error: {
          code: "DUPLICATE_KEY",
          message: "A record with the same unique value already exists.",
        },
      },
      { status: 409 }
    );
  }

  console.error("[API Error]", err);

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong. Please try again.",
      },
    },
    { status: 500 }
  );
}

/**
 * Wraps a Next.js Route Handler with unified error handling.
 * @param {(req: Request, context: any) => Promise<Response>} handler
 */
export function withApiHandler(handler) {
  return async (req, context) => {
    try {
      return await handler(req, context);
    } catch (err) {
      return handleApiError(err);
    }
  };
}
