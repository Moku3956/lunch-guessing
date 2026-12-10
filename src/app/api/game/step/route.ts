import { fail, playStep } from "../../../../server/game.ts";

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    const { status, body: errorBody } = fail("invalid_request", "request body must be valid JSON");
    return Response.json(errorBody, { status });
  }
  const { status, body: responseBody } = playStep(body);
  return Response.json(responseBody, { status });
}
