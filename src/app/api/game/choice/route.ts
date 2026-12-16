import { fail, recordChoice } from "../../../../server/game.ts";
import { getStore } from "../../../../server/store/default-store.ts";

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    const { status, body: errorBody } = fail("invalid_request", "request body must be valid JSON");
    return Response.json(errorBody, { status });
  }
  const out = await recordChoice(body, getStore());
  if (out.status === 204) return new Response(null, { status: 204 });
  return Response.json(out.body, { status: out.status });
}
