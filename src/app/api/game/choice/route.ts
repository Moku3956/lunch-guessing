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
  let out;
  try {
    out = await recordChoice(body, getStore());
  } catch (error) {
    console.error("failed to record Choice", error);
    return new Response(null, { status: 500 });
  }
  if (out.status === 204) return new Response(null, { status: 204 });
  return Response.json(out.body, { status: out.status });
}
