import type { z } from "zod";
import type { ErrorCode, ErrorResponse } from "../../../schemas/game.ts";

/** エラーのレスポンスを組み立てる。エラーボディの形はここだけで作る。 */
export function errorResponse(code: ErrorCode, message: string, status: 400 | 404 | 409 = 400): Response {
  const body: ErrorResponse = { error: { code, message } };
  return Response.json(body, { status });
}

function describeIssues(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
}

/**
 * リクエストボディを JSON として読み、スキーマで検証する。
 * 失敗したら invalid_request の 400 レスポンスを返す。
 */
export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, response: errorResponse("invalid_request", "request body must be valid JSON") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, response: errorResponse("invalid_request", describeIssues(parsed.error)) };
  }
  return { ok: true, data: parsed.data };
}
