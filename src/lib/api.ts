import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, type SessionPayload } from "@/lib/auth";

export type ErrorCode =
  | "validation_error"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "over_payment"
  | "order_locked"
  | "internal_error";

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  validation_error: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  over_payment: 422,
  order_locked: 409,
  internal_error: 500,
};

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    hint?: string;
    details?: Record<string, string[]>;
  };
}

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly hint?: string,
    readonly details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function errorResponse(err: ApiError): NextResponse<ApiErrorBody> {
  return NextResponse.json<ApiErrorBody>(
    {
      error: {
        code: err.code,
        message: err.message,
        ...(err.hint ? { hint: err.hint } : {}),
        ...(err.details ? { details: err.details } : {}),
      },
    },
    { status: STATUS_BY_CODE[err.code] },
  );
}

export function jsonOk<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError("validation_error", "Request body must be valid JSON.");
  }

  try {
    return schema.parse(raw);
  } catch (err) {
    if (err instanceof ZodError) {
      const details: Record<string, string[]> = {};
      for (const issue of err.issues) {
        const key = issue.path.join(".") || "_";
        (details[key] ??= []).push(issue.message);
      }
      throw new ApiError(
        "validation_error",
        "Some fields need attention before this can be saved.",
        "Correct the highlighted fields and submit again.",
        details,
      );
    }
    throw err;
  }
}

type Handler<C> = (ctx: { session: SessionPayload; req: Request; params: C }) => Promise<Response>;

export function withAuth<C = unknown>(handler: Handler<C>) {
  return async (req: Request, ctx: { params: Promise<C> }): Promise<Response> => {
    try {
      const session = await getSession();
      if (!session) {
        throw new ApiError(
          "unauthorized",
          "You need to be signed in to do that.",
          "Sign in and retry the request.",
        );
      }
      await connectDB();
      const params = (ctx?.params ? await ctx.params : {}) as C;
      return await handler({ session, req, params });
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

export function withPublic(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try {
      await connectDB();
      return await handler(req);
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

function toErrorResponse(err: unknown): NextResponse<ApiErrorBody> {
  if (err instanceof ApiError) return errorResponse(err);

  // Duplicate key (e.g. signing up with an email that already exists).
  if (typeof err === "object" && err !== null && (err as { code?: number }).code === 11000) {
    return errorResponse(
      new ApiError(
        "conflict",
        "That value is already taken.",
        "Try a different one, or sign in instead.",
      ),
    );
  }

  console.error("[api] unhandled error:", err);
  return errorResponse(
    new ApiError(
      "internal_error",
      "Something went wrong on our side.",
      "Retry in a moment. If it keeps happening, contact support.",
    ),
  );
}
