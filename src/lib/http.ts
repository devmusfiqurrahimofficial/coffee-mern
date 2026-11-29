import { NextResponse, type NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import type { z } from "zod";

/** An error that is safe to show to the client, with the HTTP status to use. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly headers?: Record<string, string>
  ) {
    super(message);
  }
}

type RouteContext<P> = { params: Promise<P> };
type Handler<P> = (request: NextRequest, context: RouteContext<P>) => Promise<Response>;

/**
 * Wraps a route handler so every failure becomes the same JSON shape:
 * `{ error: string }`. Unexpected errors are logged and hidden from the client.
 */
export function route<P = Record<string, never>>(handler: Handler<P>): Handler<P> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof ApiError) {
        return NextResponse.json(
          { error: error.message },
          { status: error.status, headers: error.headers }
        );
      }
      console.error(`${request.method} ${request.nextUrl.pathname} failed:`, error);
      return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}

/** Parses and validates a JSON body. Throws a 400 with the first issue's message. */
export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "Invalid JSON payload.");
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path.join(".");
    throw new ApiError(400, field ? `${field}: ${issue.message}` : issue?.message || "Invalid request");
  }
  return parsed.data;
}

export function toObjectId(id: string, label = "id"): ObjectId {
  if (!ObjectId.isValid(id) || String(new ObjectId(id)) !== id.toLowerCase()) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return new ObjectId(id);
}

/** Reads a positive integer query param, clamped to `max`. */
export function intParam(value: string | null, fallback: number, max: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}
